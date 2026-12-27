import { cleanDrinkSelectionBasis } from "@/lib/radar_v1/drinkSelectionSnapshot";
import { aggregateActionTiming, ACTION_SYMPTOM_TIMINGS } from "@/lib/records/analysis";
import { NextResponse } from "next/server";
import { RECORDS_EDIT_LOOKBACK_DAYS } from "@/lib/records/policy";
import { requireUser } from "@/lib/requireUser";
import { supabaseServer } from "@/lib/supabaseServer";
import { jstDateString } from "@/lib/dateJST";
import { addDaysYmd, buildActionTags } from "@/lib/records/analysis";
import { isMissingRecordsSchemaError, loadRecentCompletedCare } from "@/lib/records/server";
import {
  buildCareActionKey,
  canonicalCareActionKey,
  normalizeCareAction,
} from "@/lib/radar_v1/careActionItems";
import { getRecordsAccess } from "@/lib/records/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const DOMAIN_VALUES = new Set(["live", "eat", "loosen"]);
const SOURCE_MODE_VALUES = new Set(["today", "tomorrow"]);
const SAME_DAY_TIMING_VALUES = new Set([
  "same_day_before",
  "same_day_after",
  "same_day_mixed",
  "same_day_unknown",
]);
const RECORD_TIMING_VALUES = new Set(["before_peak", "after_symptom", "mixed", "unknown"]);
const EDIT_LOOKBACK_DAYS = RECORDS_EDIT_LOOKBACK_DAYS;
const SELECT = [
  "id",
  "user_id",
  "target_date",
  "source_date",
  "source_mode",
  "domain",
  "item_key",
  "kind",
  "label",
  "detail",
  "item_snapshot",
  "timing_relation",
  "checked_at",
  "created_at",
  "updated_at",
].join(",");
const REVIEW_SYNC_SELECT = [
  "id",
  "prevent_level",
  "care_domains",
  "care_timing",
  "manual_prevent_level",
  "manual_care_domains",
  "manual_care_timing",
  "action_tags",
  "context_factors",
  "record_version",
].join(",");

function normalizeDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
}

function compact(value, limit) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, limit);
}

function withinEditWindow(targetDate) {
  const today = jstDateString(new Date());
  const earliest = addDaysYmd(today, -(EDIT_LOOKBACK_DAYS - 1));
  return targetDate >= earliest && targetDate <= today;
}

function cleanSnapshot(value, fallback) {
  const CARE_POLICY_VALUES = new Set(["sasaeru", "meguraseru", "nagasu", "nukumeru", "uruosu", "shizumeru", "yurumeru"]);
  const PATTERNS = new Set(["qi_deficiency", "qi_stagnation", "blood_deficiency", "blood_stasis", "fluid_deficiency", "fluid_damp"]);
  const cleanPatterns = value => [...new Set((Array.isArray(value) ? value : []).filter(key => PATTERNS.has(key)))].slice(0, 6);
  const bounded = (value, max) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : null;
  function cleanCarePolicy(policy) {
    if (!policy || typeof policy !== "object" || Array.isArray(policy) || !CARE_POLICY_VALUES.has(policy.key)) return null;
    return { key: policy.key, label: compact(policy.label, 24),
      rank: [1, 2, 3].includes(policy.rank) ? policy.rank : null,
      mechanism: compact(policy.mechanism, 240), version: compact(policy.version, 80),
      ...(Array.isArray(policy.supporting_patterns) ? { supporting_patterns: cleanPatterns(policy.supporting_patterns) } : {}) };
  }
  function cleanCareMethod(method) {
    if (!method || typeof method !== "object" || Array.isArray(method)) return null;
    if (!["stroke", "knead", "hand_contact", "breath", "movement"].includes(method.kind)) return null;
    const dose = method.dose && typeof method.dose === "object" ? method.dose : {};
    const scope = ["per_side", "total", "both_sides_together", "per_side_two_hollows_total", "each_direction_per_side"].includes(dose.scope) ? dose.scope : null;
    return { version: compact(method.version, 80), action: compact(method.action, 400), kind: method.kind,
      dose: { ...(Array.isArray(dose.seconds) && dose.seconds.length === 2 && dose.seconds.every(value => bounded(value, 300) === value)
        ? { seconds: [...dose.seconds] } : {}),
        ...(bounded(dose.repetitions, 60) !== null ? { repetitions: bounded(dose.repetitions, 60) } : {}),
        ...(bounded(dose.breaths, 60) !== null ? { breaths: bounded(dose.breaths, 60) } : {}), scope },
      pressure: compact(method.pressure, 240), precaution: compact(method.precaution, 240) || null };
  }
  const input = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const meta = input.meta && typeof input.meta === "object" && !Array.isArray(input.meta)
    ? input.meta
    : {};
  return {
    version: 3,
    identity_version: 3,
    canonical_key: fallback.canonicalKey,
    label: compact(input.label || fallback.label, 160),
    detail: compact(input.detail || fallback.detail, 240),
    kind: compact(input.kind || fallback.kind, 50),
    domain: fallback.domain,
    source_mode: fallback.sourceMode,
    meta: {
      plan_title: compact(meta.plan_title, 100) || null,
      card_key: compact(meta.card_key, 40) || null,
      record_semantics: ["ingredients_or_eating_pattern","ingredient_consumed","drink_consumed"].includes(meta.record_semantics) ? meta.record_semantics : null,
      consumed_id: compact(meta.consumed_id,80)||null,
      consumed_name: compact(meta.consumed_name,60)||null,
      consumption_slot: ["today","tonight","breakfast","next_day"].includes(meta.consumption_slot)?meta.consumption_slot:null,
      suggested_ingredients: (Array.isArray(meta.suggested_ingredients) ? meta.suggested_ingredients : []).map((item) => compact(item, 60)).filter(Boolean).slice(0, 8),
      meal_example: compact(meta.meal_example, 120) || null,
      card_label: compact(meta.card_label, 120) || null,
      point_code: compact(meta.point_code, 30) || null,
      point_name: compact(meta.point_name, 80) || null,
      reading: compact(meta.reading, 50) || null,
      rule_id: compact(meta.rule_id, 80) || null,
      meridian_code: ["lung_li", "heart_si", "kidney_bl", "liver_gb", "spleen_st", "pc_sj"].includes(meta.meridian_code) ? meta.meridian_code : null,
      line_group_id: compact(meta.line_group_id, 80) || null,
      selection_source: ["check", "daily", "combined", "guided_care"].includes(meta.selection_source) ? meta.selection_source : null,
      selection_reason: compact(meta.selection_reason, 240) || null,
      care_policy: cleanCarePolicy(meta.care_policy),
      care_method: cleanCareMethod(meta.care_method),
      care_policies: (Array.isArray(meta.care_policies) ? meta.care_policies : meta.care_policy ? [meta.care_policy] : [])
        .map(cleanCarePolicy).filter(Boolean).filter((policy, index, all) => all.findIndex(item => item.key === policy.key) === index).slice(0, 3),
      selection_basis: meta.selection_basis && typeof meta.selection_basis === "object" && !Array.isArray(meta.selection_basis) ? meta.record_semantics === "drink_consumed" ? cleanDrinkSelectionBasis(meta.selection_basis) : {
        ...(["ingredient_consumed","drink_consumed"].includes(meta.record_semantics) ? {
        version:compact(meta.selection_basis.version,60)||null,
        content_version:compact(meta.selection_basis.content_version,80)||null,
        theory:compact(meta.selection_basis.theory,480)||null,
        nature:compact(meta.selection_basis.nature,10)||null,
        functions:(Array.isArray(meta.selection_basis.functions)?meta.selection_basis.functions:[]).map(x=>compact(x,20)).slice(0,8),
        matched_functions:(Array.isArray(meta.selection_basis.matched_functions)?meta.selection_basis.matched_functions:[]).map(x=>compact(x,20)).slice(0,8),
        matched_context:compact(meta.selection_basis.matched_context,60)||null,
        combination_id:compact(meta.selection_basis.combination_id,80)||null,
        evidence:(Array.isArray(meta.selection_basis.evidence)?meta.selection_basis.evidence:[])
          .filter(e=>e&&["constitution","weather","symptom","policy"].includes(e.source)).slice(0,8)
          .map(e=>({source:e.source,key:compact(e.key,40),reason:compact(e.reason,100),
            via:["care_policy","food_nature"].includes(e.via)?e.via:"ingredient",
            nature_match:["寒","涼","平","温","熱"].includes(e.nature_match)?e.nature_match:null,
            weight:Number.isFinite(Number(e.weight))?Math.min(10,Math.max(0,Number(e.weight))):0,
            score:Number.isFinite(Number(e.score))?Math.min(12,Math.max(0,Number(e.score))):0,
            matched_functions:(Array.isArray(e.matched_functions)?e.matched_functions:[]).map(f=>compact(f,20)).slice(0,8)})),
        review:compact(meta.selection_basis.review,30)||null,
        thermal:compact(meta.selection_basis.thermal,20)||null,
        served_warm:meta.selection_basis.served_warm===true,
        }:{}),
        checked_rank: [1, 2].includes(meta.selection_basis.checked_rank) ? meta.selection_basis.checked_rank : null,
        symptom: compact(meta.selection_basis.symptom, 40) || null,
        weather: compact(meta.selection_basis.weather, 40) || null,
        constitution: meta.selection_basis.constitution === true,
        policy_key: CARE_POLICY_VALUES.has(meta.selection_basis.policy_key) ? meta.selection_basis.policy_key : null,
        policy_rank: [1, 2, 3].includes(meta.selection_basis.policy_rank) ? meta.selection_basis.policy_rank : null,
        relevance_source: ["direct_concern", "constitution_path", "context", "guided_care"].includes(meta.selection_basis.relevance_source) ? meta.selection_basis.relevance_source : null,
        supporting_pattern: PATTERNS.has(meta.selection_basis.supporting_pattern) ? meta.selection_basis.supporting_pattern : null,
        ...(Array.isArray(meta.selection_basis.supporting_patterns) ? { supporting_patterns: cleanPatterns(meta.selection_basis.supporting_patterns) } : {}),
        ...(Array.isArray(meta.selection_basis.policy_evidence) ? { policy_evidence: meta.selection_basis.policy_evidence.slice(0, 3)
          .filter(row => row && CARE_POLICY_VALUES.has(row.key)).map(row => ({ key: row.key,
            rank: [1, 2, 3].includes(row.rank) ? row.rank : null, mechanism: compact(row.mechanism, 240),
            supporting_patterns: cleanPatterns(row.supporting_patterns) })) } : {}),
        ...(bounded(meta.selection_basis.selection_score, 30) !== null ? { selection_score: bounded(meta.selection_basis.selection_score, 30) } : {}),
        ...(meta.selection_basis.fit_scores && typeof meta.selection_basis.fit_scores === "object" ? {
          fit_scores: Object.fromEntries(["checked", "concern", "weather", "constitution", "policy"].map(key => [key, bounded(meta.selection_basis.fit_scores[key], 6)])),
        } : {}),
        rule_version: compact(meta.selection_basis.rule_version, 80) || null,
      } : null,
      order: Number.isFinite(Number(meta.order)) ? Number(meta.order) : null,
      items: (Array.isArray(meta.items) ? meta.items : [])
        .map((item) => compact(item, 120))
        .filter(Boolean)
        .slice(0, 8),
      forecast_id: compact(meta.forecast_id, 80) || null,
      forecast_signal: Number.isFinite(Number(meta.forecast_signal)) ? Number(meta.forecast_signal) : null,
      forecast_score: Number.isFinite(Number(meta.forecast_score)) ? Number(meta.forecast_score) : null,
      primary_trigger: compact(meta.primary_trigger, 40) || null,
      care_plan_id: compact(meta.care_plan_id, 80) || null,
      care_logic_version: compact(meta.care_logic_version, 80) || null,
      shop_item_key: compact(meta.shop_item_key, 200) || null,
      shop_item_title: compact(meta.shop_item_title, 160) || null,
      shop_item_source: compact(meta.shop_item_source, 60) || null,
      shop_item_url: compact(meta.shop_item_url, 1200) || null,
      entry_origin: compact(meta.entry_origin || fallback.entryOrigin, 40) || null,
    },
  };
}

function allowedCardTargetDate(targetDate, sourceMode) {
  const today = jstDateString(new Date());
  const tomorrow = addDaysYmd(today, 1);
  return sourceMode === "today" ? targetDate === today : targetDate === tomorrow;
}

async function loadRawActions(userId, targetDate) {
  const result = await supabaseServer
    .from("radar_care_actions")
    .select(SELECT)
    .eq("user_id", userId)
    .eq("target_date", targetDate)
    .order("source_mode", { ascending: false })
    .order("checked_at", { ascending: true });
  if (result.error) {
    if (isMissingRecordsSchemaError(result.error)) return { rows: [], schemaReady: false };
    throw result.error;
  }
  return { rows: result.data || [], schemaReady: true };
}

async function listActions(userId, targetDate) {
  const result = await loadRawActions(userId, targetDate);
  return {
    actions: result.rows.map(normalizeCareAction).filter(Boolean),
    schemaReady: result.schemaReady,
    rows: result.rows,
  };
}

function structuredTiming(actions) { return aggregateActionTiming(actions); }

function combineTiming(manualTiming, actionTiming, manualLevel) {
  const manual = manualLevel > 0 && RECORD_TIMING_VALUES.has(manualTiming) ? manualTiming : "";
  if (!manual) return actionTiming || "";
  if (!actionTiming) return manual;
  if (manual === actionTiming) return manual;
  if (manual === "no_symptoms" || actionTiming === "no_symptoms") return "unknown";
  if (manual === "unknown" || actionTiming === "unknown") return "unknown";
  if (manual === "mixed" || actionTiming === "mixed") return "mixed";
  return "mixed";
}

async function syncReviewCareAggregate(userId, targetDate, actions) {
  const reviewResult = await supabaseServer
    .from("radar_reviews")
    .select(REVIEW_SYNC_SELECT)
    .eq("user_id", userId)
    .eq("target_date", targetDate)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (reviewResult.error) {
    if (isMissingRecordsSchemaError(reviewResult.error)) return { schemaReady: false, review: null };
    throw reviewResult.error;
  }
  const review = reviewResult.data?.[0];
  if (!review) return { schemaReady: true, review: null };

  const manualLevel = Number(review.manual_prevent_level || 0);
  const manualDomains = manualLevel > 0 && Array.isArray(review.manual_care_domains)
    ? review.manual_care_domains.filter((item) => DOMAIN_VALUES.has(item))
    : [];
  const actionDomains = Array.from(new Set(actions.map((item) => item.domain).filter((item) => DOMAIN_VALUES.has(item))));
  const aggregateLevel = actions.length ? Math.max(1, manualLevel) : manualLevel;
  const aggregateDomains = aggregateLevel > 0
    ? Array.from(new Set([...manualDomains, ...actionDomains])).slice(0, 3)
    : [];
  const aggregateTiming = aggregateLevel > 0
    ? combineTiming(review.manual_care_timing, structuredTiming(actions), manualLevel)
    : "";
  const actionTags = buildActionTags({
    domains: aggregateDomains,
    timing: aggregateTiming,
    factors: Array.isArray(review.context_factors) ? review.context_factors : [],
    existing: review.action_tags,
  });
  const update = await supabaseServer
    .from("radar_reviews")
    .update({
      prevent_level: aggregateLevel,
      care_domains: aggregateDomains,
      care_timing: aggregateTiming || null,
      action_tags: actionTags,
      record_version: Math.max(4, Number(review.record_version || 1)),
    })
    .eq("id", review.id)
    .eq("user_id", userId)
    .select(REVIEW_SYNC_SELECT)
    .single();
  if (update.error) throw update.error;
  return { schemaReady: true, review: update.data };
}

async function deleteCanonicalMatches(userId, targetDate, sourceMode, canonicalKey) {
  const loaded = await loadRawActions(userId, targetDate);
  if (!loaded.schemaReady) return { schemaReady: false, deleted: 0 };
  const ids = loaded.rows
    .filter((row) => row.source_mode === sourceMode && canonicalCareActionKey(row) === canonicalKey)
    .map((row) => row.id)
    .filter(Boolean);
  if (!ids.length) return { schemaReady: true, deleted: 0 };
  const removed = await supabaseServer
    .from("radar_care_actions")
    .delete()
    .eq("user_id", userId)
    .in("id", ids);
  if (removed.error) throw removed.error;
  return { schemaReady: true, deleted: ids.length };
}

export async function GET(req) {
  try {
    const { user, error } = await requireUser(req);
    if (!user) return NextResponse.json({ error }, { status: 401 });
    const targetDate = normalizeDate(new URL(req.url).searchParams.get("date"));
    if (!targetDate) return NextResponse.json({ error: "date invalid" }, { status: 400 });
    const [result, completedCare] = await Promise.all([
      listActions(user.id, targetDate),
      new URL(req.url).searchParams.get("history") === "1" ? loadRecentCompletedCare(user.id, targetDate) : Promise.resolve([]),
    ]);
    return NextResponse.json({ data: { date: targetDate, actions: result.actions, completed_care: completedCare, schema_ready: result.schemaReady } });
  } catch (error) {
    console.error("/api/radar/care-actions GET error:", error);
    return NextResponse.json({ error: error?.message || String(error) }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { user, error } = await requireUser(req);
    if (!user) return NextResponse.json({ error }, { status: 401 });
    const access = await getRecordsAccess(user.id, { userCreatedAt: user.created_at });
    if (!access.records_write_enabled) {
      return NextResponse.json({ error: "記録機能を現在利用できません。", code: "records_write_access_required", access }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const targetDate = normalizeDate(body?.target_date);
    const sourceMode = SOURCE_MODE_VALUES.has(body?.source_mode) ? body.source_mode : "";
    const domain = DOMAIN_VALUES.has(body?.domain) ? body.domain : "";
    const kind = compact(body?.kind, 50);
    const label = compact(body?.label, 160);
    const detail = compact(body?.detail, 240);
    const checked = body?.checked !== false;
    if (checked && sourceMode === "tomorrow" && ["breakfast","next_day"].includes(body?.item_snapshot?.meta?.consumption_slot)) {
      return NextResponse.json({error:"明日の飲食は、実際に取り入れてから当日のカードで記録できます"},{status:400});
    }
    const entryOrigin = body?.entry_origin === "record_page" ? "record_page" : "daily_care_card";
    const isRecordPageEntry = entryOrigin === "record_page";

    if (!targetDate || !sourceMode || !domain || !label) {
      return NextResponse.json({ error: "care action invalid" }, { status: 400 });
    }
    if (isRecordPageEntry) {
      if (sourceMode !== "today" || !withinEditWindow(targetDate)) {
        return NextResponse.json({ error: `具体的ケアを修正できるのは直近${EDIT_LOOKBACK_DAYS}日です` }, { status: 400 });
      }
    } else if (!allowedCardTargetDate(targetDate, sourceMode)) {
      return NextResponse.json({ error: "このカードのケアは今日または明日の対象日にだけ記録できます" }, { status: 400 });
    }

    const canonicalKey = canonicalCareActionKey({
      canonical_key: body?.canonical_key,
      item_key: body?.item_key,
      domain,
      kind: kind || (isRecordPageEntry ? "manual_care" : "item"),
      label,
      detail,
      item_snapshot: body?.item_snapshot,
    }) || buildCareActionKey({
      domain,
      kind: kind || (isRecordPageEntry ? "manual_care" : "item"),
      identity: `${label}|${detail}`,
    });

    if (!checked) {
      const removed = await deleteCanonicalMatches(user.id, targetDate, sourceMode, canonicalKey);
      if (!removed.schemaReady) {
        return NextResponse.json({ error: "ケア記録用DBが未適用です", code: "care_actions_schema_required" }, { status: 503 });
      }
    } else {
      const sourceDate = isRecordPageEntry ? targetDate : jstDateString(new Date());
      const timingRelation = sourceMode === "tomorrow"
        ? "previous_night"
        : SAME_DAY_TIMING_VALUES.has(body?.timing_relation)
          ? body.timing_relation
          : "same_day_unknown";
      const snapshot = cleanSnapshot(body?.item_snapshot, {
        label,
        detail,
        kind: kind || (isRecordPageEntry ? "manual_care" : "item"),
        domain,
        sourceMode,
        canonicalKey,
        entryOrigin,
      });

      snapshot.meta.timing_source = "unanswered";
      snapshot.meta.symptom_timing = "unknown";

      // v7.71の表示順入り旧キーが残っていても、同じ意味のケアは1行へ統合する。
      const removed = await deleteCanonicalMatches(user.id, targetDate, sourceMode, canonicalKey);
      if (!removed.schemaReady) {
        return NextResponse.json({ error: "ケア記録用DBが未適用です", code: "care_actions_schema_required" }, { status: 503 });
      }
      const written = await supabaseServer
        .from("radar_care_actions")
        .upsert({
          user_id: user.id,
          target_date: targetDate,
          source_date: sourceDate,
          source_mode: sourceMode,
          domain,
          item_key: canonicalKey,
          kind: kind || (isRecordPageEntry ? "manual_care" : null),
          label,
          detail: detail || null,
          item_snapshot: snapshot,
          timing_relation: timingRelation,
          checked_at: new Date().toISOString(),
        }, { onConflict: "user_id,target_date,source_mode,item_key" });
      if (written.error) {
        if (isMissingRecordsSchemaError(written.error)) {
          return NextResponse.json({ error: "ケア記録用DBが未適用です", code: "care_actions_schema_required" }, { status: 503 });
        }
        throw written.error;
      }
    }

    const result = await listActions(user.id, targetDate);
    const sync = await syncReviewCareAggregate(user.id, targetDate, result.actions);
    return NextResponse.json({
      data: {
        date: targetDate,
        actions: result.actions,
        schema_ready: result.schemaReady,
        integrity_schema_ready: sync.schemaReady,
      },
    });
  } catch (error) {
    console.error("/api/radar/care-actions POST error:", error);
    return NextResponse.json({ error: error?.message || String(error) }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { user, error } = await requireUser(req);
    if (!user) return NextResponse.json({ error }, { status: 401 });
    const access = await getRecordsAccess(user.id, { userCreatedAt: user.created_at });
    if (!access.records_write_enabled) {
      return NextResponse.json({ error: "記録機能を現在利用できません。", code: "records_write_access_required", access }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const targetDate = normalizeDate(body?.target_date);
    const id = typeof body?.id === "string" ? body.id : "";
    if (body && Object.hasOwn(body, "felt")) return updateFeeling(user, body);
    const symptomTiming = body?.symptom_timing;
    if (!targetDate || !id || !ACTION_SYMPTOM_TIMINGS.includes(symptomTiming) || !withinEditWindow(targetDate)) {
      return NextResponse.json({ error: "timing invalid" }, { status: 400 });
    }
    const found = await supabaseServer.from("radar_care_actions").select(SELECT)
      .eq("user_id", user.id).eq("target_date", targetDate).eq("id", id).maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) return NextResponse.json({ error: "care action not found" }, { status: 404 });
    const original = found.data.item_snapshot || {};
    const updated = await supabaseServer.from("radar_care_actions").update({
      item_snapshot: { ...original, meta: { ...(original.meta || {}), symptom_timing: symptomTiming, timing_source: "individual" } },
      timing_relation: found.data.source_mode === "tomorrow" ? "previous_night"
        : { before_peak: "same_day_before", after_symptom: "same_day_after", mixed: "same_day_mixed", unknown: "same_day_unknown" }[symptomTiming],
    }).eq("user_id", user.id).eq("target_date", targetDate).eq("id", id).select("id");
    if (updated.error) throw updated.error;
    if (!updated.data?.length) return NextResponse.json({ error: "care action not found" }, { status: 404 });

    const result = await listActions(user.id, targetDate);
    const sync = await syncReviewCareAggregate(user.id, targetDate, result.actions);
    return NextResponse.json({
      data: {
        date: targetDate,
        actions: result.actions,
        schema_ready: result.schemaReady,
        integrity_schema_ready: sync.schemaReady,
      },
    });
  } catch (error) {
    console.error("/api/radar/care-actions PATCH error:", error);
    return NextResponse.json({ error: error?.message || String(error) }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const { user, error } = await requireUser(req);
    if (!user) return NextResponse.json({ error }, { status: 401 });
    const access = await getRecordsAccess(user.id, { userCreatedAt: user.created_at });
    if (!access.records_write_enabled) {
      return NextResponse.json({ error: "記録機能を現在利用できません。", code: "records_write_access_required", access }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const targetDate = normalizeDate(body?.target_date);
    const actionId = compact(body?.id, 80);
    if (!targetDate || !actionId || !withinEditWindow(targetDate)) {
      return NextResponse.json({ error: `具体的ケアを修正できるのは直近${EDIT_LOOKBACK_DAYS}日です` }, { status: 400 });
    }
    const loaded = await loadRawActions(user.id, targetDate);
    if (!loaded.schemaReady) {
      return NextResponse.json({ error: "ケア記録用DBが未適用です", code: "care_actions_schema_required" }, { status: 503 });
    }
    const selected = loaded.rows.find((row) => row.id === actionId);
    if (selected) {
      const canonicalKey = canonicalCareActionKey(selected);
      await deleteCanonicalMatches(user.id, targetDate, selected.source_mode, canonicalKey);
    } else {
      const removed = await supabaseServer
        .from("radar_care_actions")
        .delete()
        .eq("id", actionId)
        .eq("user_id", user.id)
        .eq("target_date", targetDate);
      if (removed.error) throw removed.error;
    }
    const result = await listActions(user.id, targetDate);
    const sync = await syncReviewCareAggregate(user.id, targetDate, result.actions);
    return NextResponse.json({
      data: {
        date: targetDate,
        actions: result.actions,
        schema_ready: result.schemaReady,
        integrity_schema_ready: sync.schemaReady,
      },
    });
  } catch (error) {
    console.error("/api/radar/care-actions DELETE error:", error);
    return NextResponse.json({ error: error?.message || String(error) }, { status: 500 });
  }
}

// Only annotate an existing action. Preserve the original time and review
// aggregates, including when a user corrects or clears their response.
async function updateFeeling(user, body) {
  try {
    const date = normalizeDate(body?.target_date);
    if (!date || !allowedCardTargetDate(date, "today") || ![null, "better", "same", "worse"].includes(body?.felt)
        || typeof body?.id !== "string" || !body.id) {
      return NextResponse.json({ error: "今日のケアと体感を確認してください。" }, { status: 400 });
    }
    const { rows } = await loadRawActions(user.id, date);
    const row = rows.find(r => String(r.id) === body.id && r.source_mode === "today" && r.domain === "loosen"
      && r.kind === "tsubo_line_care" && r.checked_at);
    const conflict = () => NextResponse.json({ error: "ケアの記録が変わりました。画面を更新してください。" }, { status: 409 });
    if (!row) return conflict();
    const meta = { ...row.item_snapshot?.meta };
    if (body.felt === null) delete meta.felt;
    else meta.felt = body.felt;
    const update = supabaseServer.from("radar_care_actions")
      .update({ item_snapshot: { ...row.item_snapshot, meta }, updated_at: new Date().toISOString() })
      .eq("user_id", user.id).eq("target_date", date).eq("id", row.id);
    const guarded = row.updated_at ? update.eq("updated_at", row.updated_at) : update.is("updated_at", null);
    const saved = await guarded.select(SELECT).maybeSingle();
    if (saved.error) throw saved.error;
    if (!saved.data) return conflict();
    return NextResponse.json({ data: { action: normalizeCareAction(saved.data) } });
  } catch {
    return NextResponse.json({ error: "体感を保存できませんでした。" }, { status: 500 });
  }
}
