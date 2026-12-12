import { NextResponse } from "next/server";
import { requireGuestExperience, guestConstitution, guestForecastSubject, guestAiConsentVersion } from "@/lib/guestExperienceServer";
import { requireUser } from "@/lib/requireUser";
import { FORECAST_AI_CONSENT_VERSION, RECORDS_AI_CONSENT_VERSION, loadActiveAiConsentVersion } from "@/lib/records/aiEvents";
import { getRecordsAccess } from "@/lib/records/access";
import { enforcePublicApiRateLimit } from "@/lib/publicApiRateLimit";
import { loadResultSubject, loadForecastSubject, insightError } from "@/lib/mimoru/subjects";
import { ensureInsight } from "@/lib/mimoru/insightService";
import { readWeatherAdviceToken } from "@/lib/mimoru/weatherAdviceToken";
import { withinForecastHorizon } from "@/lib/radar_v1/outlook";
import { jstDateString } from "@/lib/dateJST";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
const reply = (data, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(req) {
  try {
    const { user } = await requireUser(req);

    const raw = await req.text();
    const tooLarge = () => reply({ error: "リクエストが大きすぎます。" }, 413);
    if (raw.length > 4200) return tooLarge();
    let body;
    try { body = JSON.parse(raw); } catch { return raw.length > 2048 ? tooLarge() : reply({ error: "リクエストを確認してください。" }, 400); }
    if (raw.length > 2048 && body?.kind !== "weather_advice") return tooLarge();
    if (!["result", "forecast", "weather_advice"].includes(body?.kind)) return reply({ error: "解説の種類を確認してください。" }, 400);
    const limited = await enforcePublicApiRateLimit(req, { route: "mimoru_insights", limit: 30, windowSeconds: 60 });
    if (limited) return limited;
    const guest = user ? null : await requireGuestExperience(req, body.kind === "result" ? body.result_id : null);
    const consentRequired = () => reply({ error: "AI解説の利用確認が必要です。", code: "ai_consent_required" }, 403);
    const consentVersion = () => guest ? guestAiConsentVersion(guest) : loadActiveAiConsentVersion(user.id);
    let subject;
    let forecastOnly = false;
    if (body.kind === "result") {
      subject = guest ? await guestConstitution(req, guest) : await loadResultSubject({ req, user, eventId: body.result_id });
      if (!subject.resultExplanationRequested && await consentVersion() !== RECORDS_AI_CONSENT_VERSION) return consentRequired();
    } else {
      const version = await consentVersion();
      forecastOnly = version === FORECAST_AI_CONSENT_VERSION;
      if (!forecastOnly && version !== RECORDS_AI_CONSENT_VERSION) return consentRequired();
      if (!guest) {
        const access = await getRecordsAccess(user.id, { userCreatedAt: user.created_at });
        if (!access.personalized_forecast_enabled) return reply({ error: "予報の利用期間を確認してください。", code: "forecast_access_required" }, 403);
      }
      if (body.kind === "weather_advice") {
        const owner = guest ? `guest:${guest.id}` : `member:${user.id}`;
        const input = readWeatherAdviceToken(body.weather_advice_token, owner);
        if (!input || !withinForecastHorizon(input.target_date, jstDateString())) {
          throw insightError("予報を読み直してください。", "subject_changed", 409);
        }
        const daily = await ensureInsight({
          userId: guest?.id || user.id, guest: Boolean(guest), guestRequest: guest ? req : null,
          kind: "weather_advice", input, targetDate: input.target_date,
        });
        return reply({ data: { ...daily, forecast_only: forecastOnly } }, daily.state === "pending" ? 202 : 200);
      }
      subject = guest ? await guestForecastSubject(req, guest, body) : await loadForecastSubject({
        user, forecastId: body.forecast_id, mode: body.mode, lifestyleScene: body.lifestyle_scene || "general",
        forecastRevision: body.expected_revision || null, checkInRevision: body.check_in_revision || null,
      });
    }
    const currentFocus = body.kind === "forecast" ? subject.daily.symptom_focus : subject.profile.symptom_focus;
    if (body.symptom_focus && body.symptom_focus !== currentFocus) {
      throw insightError("不調が更新されました。画面を読み直してください。", "subject_changed", 409);
    }
    const base = await ensureInsight({ userId: guest?.id || user.id, guest: Boolean(guest), guestRequest: guest ? req : null, kind: "constitution", input: subject.base, eventId: subject.eventId });
    if (base.state !== "ready" || body.kind === "result") return reply({ data: base }, base.state === "pending" ? 202 : 200);
    const input = { ...subject.daily, constitution: subject.base.constitution, constitution_insight: base.insight };
    const daily = await ensureInsight({ userId: guest?.id || user.id, guest: Boolean(guest), guestRequest: guest ? req : null, kind: "forecast", input, forecastId: subject.forecastId, targetDate: subject.targetDate });
    return reply({ data: { ...daily, forecast_only: forecastOnly } }, daily.state === "pending" ? 202 : 200);
  } catch (error) {
    return reply({ error: error?.status ? error.message : "AI解説を読み込めませんでした。", code: error?.code || "insight_unavailable" }, error?.status || 503);
  }
}

