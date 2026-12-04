import { requireUser } from "@/lib/requireUser";
import { requireGuestExperience } from "@/lib/guestExperienceServer";
import { guestDailyCheckIn, loadDailyCheckInForm, writeDailyCheckIn } from "@/lib/condition/checkInRepo";
import { normalizeCheckIn } from "@/lib/condition/symptoms";
import { jstDateString } from "@/lib/dateJST";
import { addDaysYmd } from "@/lib/records/analysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (payload, status = 200) => Response.json(payload, { status, headers: { "Cache-Control": "private, no-store" } });

async function resolveOwner(req) {
  const { user } = await requireUser(req);
  if (user) return { userId: user.id };
  if (req.headers.has("authorization")) throw Object.assign(new Error("ログインし直してからお試しください。"), { status: 401 });
  return { guest: await requireGuestExperience(req) };
}

function replyError(error) {
  return reply({ error: error.status ? error.message : "体調の記録を読み込み・保存できませんでした。" }, error.status || 503);
}

export async function GET(req) {
  try {
    const { userId, guest } = await resolveOwner(req);
    const today = jstDateString();
    const data = guest
      ? {
          check_in: guestDailyCheckIn(guest, today),
          yesterday_check_in: guestDailyCheckIn(guest, addDaysYmd(today, -1)),
          recent_symptoms: [],
        }
      : await loadDailyCheckInForm(userId, today);
    return reply({ data });
  } catch (error) {
    return replyError(error);
  }
}

export async function POST(req) {
  try {
    const { userId, guest } = await resolveOwner(req);
    const raw = await req.text();
    if (raw.length > 2048) return reply({ error: "記録データが大きすぎます。" }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return reply({ error: "記録内容を確認してください。" }, 400); }
    const input = normalizeCheckIn(body);
    if (!input) return reply({ error: "不調と気分の選択を確認してください。" }, 400);

    const now = new Date();
    const recordedOn = jstDateString(now);
    if (body.recorded_on !== recordedOn) return reply({ error: "日付が変わりました。画面を読み直してください。" }, 409);
    const checkIn = await writeDailyCheckIn({ userId, guest, input, recordedOn, now });
    return reply({ data: { check_in: checkIn } });
  } catch (error) {
    return replyError(error);
  }
}
