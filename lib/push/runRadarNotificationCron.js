import { getPrimaryRadarLocation } from "@/lib/radar_v1/radarRepo";
import { ensureForecastBundle } from "@/lib/radar_v1/ensureForecastBundle";
import { getNotificationTargetDate } from "@/lib/radar_v1/notificationTargetDate";
import { nowJstParts } from "@/lib/radar_v1/timeJST";
import { buildRadarPushPayload } from "@/lib/push/notificationText";
import { sendWebPush } from "@/lib/push/webPush";
import { getRecordsAccess } from "@/lib/records/access";
import { resolveNotificationMinScore } from "@/lib/push/notificationPolicy";
import {
  deactivatePushSubscriptionByEndpoint,
  getActivePushSubscriptions,
  getNotificationLog,
  getNotificationTargetsPage,
  insertNotificationLog,
} from "@/lib/push/pushRepo";

function safeLimit(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 25;
  return Math.max(1, Math.min(100, Math.round(n)));
}

function shouldDeactivatePushSubscription(error) {
  const statusCode = Number(error?.statusCode || error?.status || 0);
  return statusCode === 404 || statusCode === 410;
}

async function runWithConcurrency(items, concurrency, worker) {
  let nextIndex = 0;
  async function run() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      await worker(items[index]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, run)
  );
}

export async function runRadarNotificationCron({
  kind,
  limit = 25,
  cursor = null,
  dryRun = false,
  userId = null,
}) {
  if (!['night', 'morning'].includes(kind)) {
    throw new Error("kind must be night or morning");
  }

  const now = new Date();
  const targetDate = getNotificationTargetDate({ kind, now });
  const summary = {
    ok: true,
    kind,
    target_date: targetDate,
    dry_run: Boolean(dryRun),
    cursor: cursor || null,
    has_more: false,
    next_cursor: null,
    target_count: 0,
    processed: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    details: [],
  };

  // 旧ワークフローや手動実行が朝のURLを呼んでも通知は送らない。
  if (kind === "morning") return { ...summary, skipped_reason: "morning_retired" };
  const { hour } = nowJstParts(now);
  if (hour < 17 || hour >= 24) return { ...summary, skipped_reason: "outside_evening_window" };

  const page = await getNotificationTargetsPage({ kind, limit: safeLimit(limit), cursor, userId });
  const targets = page.items;
  summary.has_more = page.hasMore;
  summary.next_cursor = page.nextCursor;
  summary.target_count = targets.length;
  const notificationDeadline = new Date(`${targetDate}T00:00:00+09:00`).getTime();

  await runWithConcurrency(targets, 4, async (target) => {
    const uid = target.user_id;
    const minScore = resolveNotificationMinScore(target.min_score);

    try {
      const access = await getRecordsAccess(uid);
      if (!access.notifications_enabled) {
        summary.skipped += 1;
        summary.details.push({ user_id: uid, status: "skipped_access_required" });
        return;
      }

      const existingLog = await getNotificationLog({
        userId: uid,
        targetDate,
        kind,
      });

      if (existingLog) {
        summary.skipped += 1;
        summary.details.push({ user_id: uid, status: "skipped_already_logged" });
        return;
      }

      const subscriptions = await getActivePushSubscriptions({ userId: uid });
      if (!subscriptions.length) {
        await insertNotificationLog({
          userId: uid,
          targetDate,
          kind,
          status: "skipped_no_subscription",
        });
        summary.skipped += 1;
        summary.details.push({ user_id: uid, status: "skipped_no_subscription" });
        return;
      }

      const location = await getPrimaryRadarLocation({ userId: uid });
      if (!location) {
        await insertNotificationLog({
          userId: uid,
          targetDate,
          kind,
          status: "skipped_no_location",
        });
        summary.skipped += 1;
        summary.details.push({ user_id: uid, status: "skipped_no_location" });
        return;
      }

      let bundle = await ensureForecastBundle({
        userId: uid,
        targetDate,
        location,
      });

      // 16:30の明日分スナップショットが未生成だった場合は補完する。
      if (kind === "night" && !hasEveningTomorrowSnapshot(bundle?.forecast)) {
        bundle = await ensureForecastBundle({
          userId: uid,
          targetDate,
          location,
          force: true,
          generationSlot: "notification_fallback",
        });
      }

      // AI補完は一時停止中。通知もルールベースの予報スナップショットだけで送る。

      const forecast = bundle.forecast;
      const score = Number(
        forecast?.score_display_0_10 ??
        forecast?.score_precise_0_10 ??
        forecast?.computed?.forecast_snapshot?.score_display_0_10 ??
        forecast?.score_0_10 ??
        0
      );

      if (forecast?.vendor_meta?.pressure_available === false || score < minScore) {
        await insertNotificationLog({
          userId: uid,
          forecastId: forecast?.id || null,
          targetDate,
          kind,
          score,
          status: "skipped_low_score",
          payload: { min_score: minScore },
        });
        summary.skipped += 1;
        summary.details.push({
          user_id: uid,
          status: "skipped_low_score",
          score,
          min_score: minScore,
        });
        return;
      }

      const payload = buildRadarPushPayload({ forecast, targetDate });

      if (dryRun) {
        summary.sent += 1;
        summary.details.push({
          user_id: uid,
          status: "dry_run_would_send",
          score,
          payload,
        });
        return;
      }

      let sentTo = 0;
      const errors = [];

      for (const subscription of subscriptions) {
        // 日付をまたいだ配信を避けるため、処理中の時刻と配信期限も確認する。
        const ttlSeconds = Math.floor((notificationDeadline - Date.now()) / 1000);
        if (ttlSeconds <= 0) break;
        try {
          await sendWebPush({ subscription, payload, ttlSeconds });
          sentTo += 1;
        } catch (error) {
          const message = String(error?.message || error);
          errors.push(message);

          if (shouldDeactivatePushSubscription(error)) {
            await deactivatePushSubscriptionByEndpoint({
              userId: uid,
              endpoint: subscription.endpoint,
              reason: message,
            });
          }
        }
      }

      if (sentTo > 0) {
        await insertNotificationLog({
          userId: uid,
          forecastId: forecast?.id || null,
          targetDate,
          kind,
          score,
          status: "sent",
          payload: { ...payload, sent_to: sentTo },
          errorMessage: errors.length ? errors.join(" / ").slice(0, 1000) : null,
        });
        summary.sent += 1;
        summary.details.push({ user_id: uid, status: "sent", score, sent_to: sentTo });
      } else if (errors.length) {
        await insertNotificationLog({
          userId: uid,
          forecastId: forecast?.id || null,
          targetDate,
          kind,
          score,
          status: "failed",
          payload,
          errorMessage: errors.join(" / ").slice(0, 1000),
        });
        summary.failed += 1;
        summary.details.push({ user_id: uid, status: "failed", score, errors });
      } else {
        summary.skipped += 1;
        summary.details.push({ user_id: uid, status: "skipped_outside_evening_window" });
      }
    } catch (error) {
      const message = String(error?.message || error);
      summary.failed += 1;
      summary.details.push({ user_id: uid, status: "failed", error: message });
    } finally {
      summary.processed += 1;
    }
  });

  return summary;
}

function hasEveningTomorrowSnapshot(forecast) {
  const slot = String(forecast?.vendor_meta?.snapshot_generation_slot || "");
  return slot === "evening_tomorrow" || slot === "notification_fallback";
}
