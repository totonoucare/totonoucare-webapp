import { createHmac, timingSafeEqual } from "node:crypto";
import { getForecastEnvironmentalCautions, getRiskContext } from "@/app/radar/utils";
import { buildEnvironmentPresentation } from "@/lib/radar_v1/environmentPresentation";
import { buildPressureForecastPresentation } from "@/lib/radar_v1/pressureForecastPresentation";
import { buildWeatherAdviceInput } from "./weatherAdviceModel";

function signature(secret, owner, encoded) {
  return createHmac("sha256", secret).update(`weather-advice\0${owner}\0${encoded}`).digest();
}

// Bind the exact forecast shown by the UI to its owner, also for unsaved outlook days.
export function createWeatherAdviceToken({ owner, forecast, targetDate, coarse }) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !forecast) return null;
  const profile = getRiskContext({ forecast })?.constitution_context;
  const { featured, additional } = buildEnvironmentPresentation(getForecastEnvironmentalCautions(forecast), profile);
  const pressure = buildPressureForecastPresentation(forecast, { coarse });
  const input = buildWeatherAdviceInput({ targetDate, pressure, cautions: [...featured, ...additional], profile });
  if (!input) return null;
  const encoded = Buffer.from(JSON.stringify(input)).toString("base64url");
  const proof = signature(secret, owner, encoded).toString("base64url");
  return `${encoded}.${proof}`;
}

export function readWeatherAdviceToken(token, owner) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || typeof token !== "string" || token.length > 4096) return null;
  const match = token.match(/^([\w-]+)\.([\w-]{43})$/);
  if (!match) return null;
  const [, encoded, proof] = match;
  if (!timingSafeEqual(signature(secret, owner, encoded), Buffer.from(proof, "base64url"))) return null;
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
