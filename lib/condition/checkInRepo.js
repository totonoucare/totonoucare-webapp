import { supabaseServer } from "@/lib/supabaseServer";
import { addDaysYmd } from "@/lib/records/analysis";
import { CHECK_IN_LOOKBACK_DAYS, learnCheckInWeatherFeedback, sampleCheckInWeather } from "./forecastFeedback";
import { normalizeCheckIn } from "./symptoms";

const TABLE = "radar_daily_check_ins";
const FIELDS = "recorded_on,recorded_at,symptoms,moods,severity";

function isMissingTable(error) {
  return ["42P01", "PGRST205"].includes(error?.code);
}

export function guestDailyCheckIn(guest, recordedOn) {
  const data = guest?.state?.daily_check_in;
  return data?.recorded_on === recordedOn && normalizeCheckIn(data) ? data : null;
}

export async function loadDailyCheckIn(userId, recordedOn) {
  const { data, error } = await supabaseServer.from(TABLE).select(FIELDS)
    .eq("user_id", userId).eq("recorded_on", recordedOn).maybeSingle();
  if (error && !isMissingTable(error)) throw error;
  return data || null;
}

export async function loadDailyCheckInsRange(userId, start, end) {
  const { data, error } = await supabaseServer.from(TABLE).select(FIELDS).eq("user_id", userId)
    .gte("recorded_on", start).lte("recorded_on", end);
  if (error && !isMissingTable(error)) throw error;
  return data || [];
}

export async function loadDailyCheckInForm(userId, recordedOn) {
  const { data, error } = await supabaseServer.from(TABLE).select(FIELDS).eq("user_id", userId)
    .lte("recorded_on", recordedOn)
    .order("recorded_on", { ascending: false })
    .limit(8);
  if (error) throw error;
  const rows = data || [];
  const yesterday = addDaysYmd(recordedOn, -1);
  return {
    check_in: rows.find(row => row.recorded_on === recordedOn) || null,
    yesterday_check_in: rows.find(row => row.recorded_on === yesterday) || null,
    recent_symptoms: [...new Set(rows.flatMap(row => row.symptoms).filter(value => value !== "none"))].slice(0, 5),
  };
}

export async function writeDailyCheckIn({ userId, guest, input, recordedOn, now }) {
  const row = { ...input, recorded_on: recordedOn, recorded_at: now.toISOString() };
  if (guest) {
    const { data, error } = await supabaseServer.from("guest_experiences_v126").update({ daily_check_in: row })
      .eq("result_id", guest.id).is("claimed_by", null).gt("expires_at", row.recorded_at)
      .select("daily_check_in").maybeSingle();
    if (error) throw error;
    if (!data) throw Object.assign(new Error("体質チェックから、もう一度お試しください。"), { status: 401 });
    return data.daily_check_in;
  }

  const { data: forecast, error: forecastError } = await supabaseServer.from("radar_forecasts")
    .select("vendor_meta").eq("user_id", userId).eq("target_date", recordedOn).maybeSingle();
  if (forecastError) throw forecastError;
  const weatherSample = sampleCheckInWeather(forecast?.vendor_meta?.check_in_weather_timeline, now);
  const { data, error } = await supabaseServer.from(TABLE)
    .upsert({ ...row, severity: input.severity ?? null, user_id: userId, weather_sample: weatherSample }, { onConflict: "user_id,recorded_on" })
    .select(FIELDS).single();
  if (error) throw error;
  return data;
}

export async function loadCheckInFeedback(userId, beforeDate) {
  const { data, error } = await supabaseServer.from(TABLE).select("recorded_on,symptoms,weather_sample")
    .eq("user_id", userId).gte("recorded_on", addDaysYmd(beforeDate, -CHECK_IN_LOOKBACK_DAYS))
    .lt("recorded_on", beforeDate).not("weather_sample", "is", null);
  if (error && !isMissingTable(error)) throw error;
  return learnCheckInWeatherFeedback(data || [], beforeDate);
}
