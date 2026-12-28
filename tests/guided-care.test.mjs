import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dailyCareInputs } from "../lib/condition/dailyCareInputs.js";
import { applyGuidedCare } from "../lib/radar_v1/careRules/guidedCare.js";
import { buildDisplayedCareItems, normalizeCareAction } from "../lib/radar_v1/careActionItems.js";

const date = "2026-12-28";
const plan = {
  care_theme: { target_date: date, symptom_focus: "digestion", reserve_small: true, sub_labels: ["qi_deficiency"] },
  night_tsubo_set: { points: [{code:"ST36"}, {code:"PC6"}], line_care: {id: "existing"} },
};
const today = { symptoms: ["digestion_postmeal"], moods: ["steady"], severity: "mild" };
const select = (theme = {}, checkIn = {}, history = []) => applyGuidedCare({
  ...plan, care_theme: { ...plan.care_theme, ...theme },
}, { ...today, ...checkIn }, history).night_tsubo_set;
const entry = (felt, code = "ST36", day = "2026-12-27") => ({
  target_date: day, domain: "loosen", kind: "tsubo_line_care", checked_at: day + "T01:00Z", source_mode: "today",
  item_snapshot: { meta: { rule_id: "guided-" + code, selection_basis: { symptom: "digestion" }, felt } },
});

test("one guided action with a distinct record key and no duplicate standalone point", () => {
  const set = select();
  assert.deepEqual(set.points, [{code:"PC6"}]);
  const practice = set.line_care.practice;
  assert.equal(practice.point, "ST36");
  assert.equal(practice.steps.length, 3);
  assert.equal(practice.pace, "左右それぞれ3回");
  assert.equal(select({reserve_small:false}).line_care.practice.pace, "左右それぞれ5回");
  assert.equal(select({reserve_small:false,signal:2}).line_care.practice.pace, "左右それぞれ3回");
  const item = buildDisplayedCareItems({tsuboSet:set,tsuboPoints:set.points,sourceMode:"today"}).find(i=>i.kind==="tsubo_line_care");
  assert.equal(item.meta.rule_id,"guided-ST36");
  assert.equal(item.meta.selection_basis.symptom,"digestion");
  assert.equal(normalizeCareAction({...item, item_snapshot:item}).canonical_key,item.item_key);
});

test("sleep, tension, fatigue and fallback checks use today's actual answers", () => {
  assert.equal(select({symptom_focus:"sleep"},{symptoms:["sleep_light"]}).line_care.practice.point,"HT7");
  assert.equal(select({symptom_focus:"mood"},{symptoms:["none"],moods:["anxious"]}).line_care.practice.point,"PC6");
  assert.equal(select({symptom_focus:"fatigue"},{symptoms:["fatigue_after_rest"]}).line_care.practice.point,"ST36");
  assert.equal(applyGuidedCare(plan,null),plan);
  assert.equal(select({mode:"tomorrow"}),plan.night_tsubo_set);
  assert.equal(select({}, {symptoms:["none"]}), plan.night_tsubo_set);
  assert.equal(select({}, {symptoms:["headache_heavy"]}).line_care.practice.point, "TE5");
});

function selectToday(symptoms, { moods = ["steady"], severity = "mild", history = [], sub_labels = [] } = {}) {
  const checkIn = { symptoms, moods, severity };
  return select({ symptom_focus: dailyCareInputs(checkIn).movement, sub_labels }, checkIn, history);
}

test("tight headache matches LI4 with a light touch, hand movement and a distinct feedback key", () => {
  const set = selectToday(["headache_tight"]);
  const line = set.line_care;
  assert.equal(line.practice.point, "LI4");
  assert.equal(line.selection_basis.symptom, "headache");
  assert.equal(line.care_method.kind, "movement");
  assert.match(line.care_method.action, /人さし指/);
  assert.match(line.care_method.precaution, /妊娠中/);
  assert.equal(line.care_method.pressure, "指を置く程度");
  const item = buildDisplayedCareItems({tsuboSet:set,tsuboPoints:set.points,sourceMode:"today"}).find(i=>i.kind==="tsubo_line_care");
  assert.equal(item.meta.rule_id, "guided-LI4");
  assert.equal(item.meta.selection_basis.symptom, "headache");
  assert.notEqual(item.item_key, buildDisplayedCareItems({tsuboSet:select(),sourceMode:"today"}).find(i=>i.kind==="tsubo_line_care").item_key);
});

test("all recorded concerns contribute even if the main concern has no guided exercise", () => {
  for (const key of ["headache_pulsing", "dizziness_spinning", "swelling_evening",
    "neck_stabbing", "back_stabbing", "digestion_pain", "swelling_morning"]) {
    for (const severity of ["mild", "moderate", "strong"]) {
      const sleep = selectToday([key, "sleep_unrefreshed"], {severity}).line_care;
      assert.equal(sleep.practice.point, "HT7", key);
      assert.equal(sleep.selection_basis.symptom, "sleep");
      const digestion = selectToday(["digestion_postmeal", key], {severity}).line_care;
      assert.equal(digestion.practice.point, "ST36", key);
      assert.equal(digestion.selection_basis.symptom, "digestion");
      assert.match(digestion.practice.intro, /胃経/);
    }
  }
  const tense = selectToday(["headache_pulsing"], {moods:["anxious"]}).line_care;
  assert.equal(tense.practice.point, "PC6");
  assert.equal(tense.selection_basis.symptom, "mood");
});

test("headache and unrefreshing sleep can each win, with matching feedback and no duplicate", () => {
  const symptoms = ["headache_tight", "sleep_unrefreshed"];
  const profile = {sub_labels: ["qi_deficiency", "fluid_damp"]};
  assert.equal(selectToday(symptoms, profile).line_care.id, "guided-LI4");
  assert.deepEqual(selectToday(symptoms, profile), selectToday([...symptoms].reverse(), profile));
  const bad = entry("worse","LI4");
  const good = entry("better","HT7");
  good.item_snapshot.meta.selection_basis.symptom = "sleep";
  const alt = selectToday(symptoms,{history:[bad]}).line_care;
  assert.equal(alt.id, "guided-HT7");
  assert.equal(alt.selection_basis.symptom, "sleep");
  assert.equal(selectToday(symptoms,{history:[good]}).line_care.practice.betterDays,1);
  assert.equal(selectToday(symptoms,{history:[bad,entry("worse","HT7"),entry("worse","TE5"),entry("worse","PC7")]}).line_care.id,"existing");
  const point = entry("worse","LI4");
  point.item_snapshot.meta = {point_code:"LI4", felt:"worse"};
  assert.equal(selectToday(symptoms,{history:[point]}).line_care.id, "guided-HT7");
});

test("previous seven days only, distinct positive dates, matching complaint, negative takes precedence", () => {
  const bad = entry("worse");
  const good = entry("better");
  for(const row of [entry("worse","ST36","2026-12-20"), entry("worse","ST36",date), {...bad, checked_at:null}, {...bad, source_mode:"tomorrow"}]){
    assert.equal(select({}, {}, [row]).line_care.practice.point,"ST36");
  }
  const result = select({}, {}, [good,good,entry("better","ST36","2026-12-21")]);
  assert.equal(result.line_care.practice.betterDays,2);
  const excluded = select({}, {}, [good,bad]);
  assert.equal(excluded.line_care.id,"guided-SP3");
  assert.equal(select({}, {}, [bad,entry("worse","SP3")]).line_care.id,"existing");
  assert.deepEqual(excluded.points,[{code:"PC6"}]);
  const alt = entry("better","PC6");
  alt.item_snapshot.meta.selection_basis.symptom = "mood";
  assert.equal(select({}, {moods:["anxious"]}, [alt]).line_care.practice.point,"PC6");
  alt.item_snapshot.meta.selection_basis.symptom = "sleep";
  assert.equal(select({}, {moods:["anxious"]}, [alt]).line_care.practice.point,"ST36");
});

test("each illustrated practice is reachable, recordable and carries its own rationale", async () => {
  const view = await readFile(new URL("../app/radar/GuidedPractice.jsx",import.meta.url),"utf8");
  const cases = {
    LI4:"headache_tight", TE5:"headache_heavy", LI10:"neck_tight", SI3:"back_tight",
    BL57:"back_heavy", LR3:"mood_irritation", SP3:"digestion_bloating", ST36:"digestion_postmeal",
    PC6:"mood_anxiety", PC7:"sleep_onset", PC8:"mood_restless", HT7:"sleep_light",
  };
  const keys = new Set();
  for (const [code, symptom] of Object.entries(cases)) {
    const set = selectToday([symptom]);
    const line = set.line_care;
    assert.equal(line.id, "guided-" + code);
    assert.equal(line.selection_basis.symptom, dailyCareInputs({symptoms:[symptom], moods:[]}).movement);
    assert.ok(view.includes(code + ":"));
    assert.equal(line.practice.steps.length, 3);
    for (const part of [line.practice.before, ...line.practice.steps]) assert.ok(line.action.includes(part));
    assert.ok(line.practice.check && line.practice.locate && line.reason.includes(line.practice.name));
    assert.equal(set.points.some(point => point.code === code), false);
    const item = buildDisplayedCareItems({tsuboSet:set,tsuboPoints:set.points,sourceMode:"today"}).find(i=>i.kind==="tsubo_line_care");
    assert.equal(item.meta.rule_id, line.id);
    keys.add(normalizeCareAction({...item, item_snapshot:item}).canonical_key);
  }
  assert.equal(keys.size, Object.keys(cases).length);
});

test("previous attempts rotate in order, never randomize on refresh and keep helpful practices", () => {
  const pick = history => selectToday(["neck_tight"], {history}).line_care.id;
  const first = entry("same","LI10","2026-12-25");
  const second = entry(undefined,"SI3","2026-12-26");
  const third = entry("same","TE5","2026-12-27");
  assert.equal(pick([entry("same","LI10",date)]), "guided-LI10");
  assert.equal(pick([first]), "guided-SI3");
  assert.equal(pick([first,second]), "guided-TE5");
  assert.equal(pick([third,first,second]), "guided-LI10");
  assert.equal(pick([second,first,third]), "guided-LI10");
  third.item_snapshot.meta.felt = "better";
  third.item_snapshot.meta.selection_basis.symptom = "neck_shoulder";
  assert.equal(pick([third]), "guided-TE5");
  assert.equal(pick([third,entry("worse","TE5")]), "guided-LI10");
  assert.equal(selectToday(["none"],{moods:["irritated"]}).line_care.id,"guided-LR3");
  assert.equal(selectToday(["none"],{moods:["restless"]}).line_care.id,"guided-PC8");
  assert.equal(selectToday(["fatigue_eases_with_movement"]).line_care.id,"guided-BL57");
  assert.equal(selectToday(["back_heavy","swelling_evening"]).line_care.id,"guided-SI3");
  assert.equal(selectToday(["fatigue_with_activity"],{history:[entry("same")]}).line_care.id,"guided-BL57");
  assert.equal(selectToday(["digestion_loose_stool"]).line_care.id,"guided-SP3");
});

test("feeling PATCH requires own completed action, preserves timing, supports reset and conflicts", async () => {
  const source = await readFile(new URL("../app/api/radar/care-actions/route.js",import.meta.url),"utf8");
  const row = {...entry("same","ST36",date),id:"abc",updated_at:"version",label:"足三里",item_key:"st36"};
  row.item_snapshot.meta.symptom_timing="after_symptom";
  let conflict=false, write=true, signedIn=true;
  const filters = {};
  const deps = {
    NextResponse:{json:(body,opts)=>({body,status:opts?.status||200})},
    requireUser:async()=>({user:signedIn?{id:"u"}:null}),
    getRecordsAccess:async()=>({records_write_enabled:write}),
    normalizeDate:d=>d, allowedCardTargetDate:d=>d===date, SELECT:"*",normalizeCareAction,
    loadRawActions:async(uid,d)=>({rows:uid==="u"&&d===date?[row]:[]}),
    supabaseServer:{from:()=>({update:patch=>({
      eq(k,v){filters[k]=v;return this;}, select(){return this;},
      async maybeSingle(){return {data:conflict?null:{...row,...patch}};}
    })})},
  };
  const patch = Function(...Object.keys(deps),source.slice(source.indexOf("export async function PATCH")).replaceAll("export async","async")+"\nreturn PATCH;")(...Object.values(deps));
  const submit = (args={})=>patch({json:async()=>({target_date:date,id:"abc",felt:"better",...args})});
  const action=(await submit()).body.data.action;
  assert.equal(action.item_snapshot.meta.felt,"better");
  assert.equal(action.item_snapshot.meta.symptom_timing,"after_symptom");
  assert.equal(action.checked_at,row.checked_at);
  assert.deepEqual(filters,{user_id:"u",target_date:date,id:"abc",updated_at:"version"});
  assert.equal((await submit({felt:null})).body.data.action.item_snapshot.meta.felt,undefined);
  assert.equal((await submit({felt:"invalid"})).status,400);
  assert.equal((await submit({target_date:"2026-12-26"})).status,400);
  assert.equal((await submit({id:"other"})).status,409);
  conflict=true; assert.equal((await submit()).status,409);
  write=false; assert.equal((await submit()).status,403);
  signedIn=false; assert.equal((await submit()).status,401);
});
