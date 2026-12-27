import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  for(const patch of [{severity:"strong"}, ...["fatigue_with_activity","digestion_pain","headache_heavy","swelling_morning","dizziness_spinning","neck_stabbing"].map(k=>({symptoms:[...today.symptoms,k]}))]){
    assert.equal(select({},patch),plan.night_tsubo_set);
  }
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
  assert.equal(excluded.line_care.id,"existing");
  assert.deepEqual(excluded.points,[{code:"PC6"}]);
  const alt = entry("better","PC6");
  assert.equal(select({}, {moods:["anxious"]}, [alt]).line_care.practice.point,"PC6");
  alt.item_snapshot.meta.selection_basis.symptom = "sleep";
  assert.equal(select({}, {moods:["anxious"]}, [alt]).line_care.practice.point,"ST36");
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
