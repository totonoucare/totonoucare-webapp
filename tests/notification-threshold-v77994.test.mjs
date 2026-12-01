import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const policy = await import('data:text/javascript;base64,' + Buffer.from(
  readFileSync(new URL('../lib/push/notificationPolicy.js', import.meta.url),'utf8')
).toString('base64'));
const moduleUrl = (source) => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const timeUrl = moduleUrl(readFileSync(new URL('../lib/radar_v1/timeJST.js', import.meta.url), 'utf8'));
const { nowJstParts } = await import(timeUrl);
const { getNotificationTargetDate } = await import(moduleUrl(
  readFileSync(new URL('../lib/radar_v1/notificationTargetDate.js', import.meta.url), 'utf8')
    .replace('@/lib/radar_v1/timeJST', timeUrl)
));
const { buildRadarPushPayload } = await import(moduleUrl(
  readFileSync(new URL('../lib/push/notificationText.js', import.meta.url), 'utf8')
));
const cronSource = readFileSync(new URL('../lib/push/runRadarNotificationCron.js', import.meta.url),'utf8')
  .replace(/^import[\s\S]*?;\r?\n/gm,'').replace('export async function','async function');
function harness({
  score = 4,
  minScore = 4,
  access = true,
  existingLog = null,
  now = '2026-10-07T08:00:00Z',
  forecastReadyAt = now,
} = {}) {
  const logs=[],sends=[],generationCalls=[];
  let currentTime = Date.parse(now);
  let targetReads = 0;
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [currentTime]));
    }
    static now() {
      return currentTime;
    }
  }
  const ctx=vm.createContext({
    Date: Clock,
    resolveNotificationMinScore:policy.resolveNotificationMinScore,
    nowJstParts,
    getNotificationTargetDate,
    getNotificationTargetsPage: async () => {
      targetReads += 1;
      return { items: [{user_id:'u', min_score:minScore}], hasMore:false, nextCursor:null };
    },
    getRecordsAccess:async()=>({notifications_enabled:access}),
    getNotificationLog:async()=>existingLog,
    getActivePushSubscriptions:async()=>[{endpoint:'test-endpoint'}],
    getPrimaryRadarLocation:async()=>({id:'location'}),
    ensureForecastBundle: async (args) => {
      generationCalls.push(args);
      currentTime = Date.parse(forecastReadyAt);
      return {forecast:{id:'f',score_display_0_10:score,score_0_10:Math.round(score),vendor_meta:{snapshot_generation_slot:'evening_tomorrow'}}};
    },
    buildRadarPushPayload,
    sendWebPush:async args=>{sends.push(args);},
    insertNotificationLog:async args=>{logs.push(args);},
    deactivatePushSubscriptionByEndpoint:async()=>{throw new Error('unexpected deactivation');},
  });
  vm.runInContext(cronSource+'\nglobalThis.run=runRadarNotificationCron;',ctx);
  return {run:ctx.run,logs,sends,generationCalls, get targetReads() { return targetReads; }};
}
test('absent/invalid thresholds use 4; valid explicit settings remain supported',()=>{
 for(const value of [undefined,null,'',NaN,'broken',-1,11]) assert.equal(policy.resolveNotificationMinScore(value),4);
 assert.equal(policy.DEFAULT_NOTIFICATION_MIN_SCORE,4);
 for(const value of [0,4,6,7,'4']) assert.equal(policy.resolveNotificationMinScore(value),Number(value));
});
for(const score of [3.9,4,4.1,6,7]) test(`night: displayed score ${score} uses inclusive 4-point boundary`,async()=>{
  const h=harness({score}),r=await h.run({kind:'night'});
  assert.equal(r.failed,0);
  if(score<4) {
   assert.equal(r.skipped,1);assert.equal(h.sends.length,0);
   assert.equal(h.logs[0].status,'skipped_low_score');assert.equal(h.logs[0].payload.min_score,4);
  } else {
   assert.equal(r.sent,1);assert.equal(h.sends.length,1);assert.equal(h.logs[0].status,'sent');
  }
});
test('null or missing saved threshold also uses 4',async()=>{
 for(const minScore of [null,undefined,'']) {
  const h=harness({minScore,score:3.9}),r=await h.run({kind:'night'});
  assert.equal(r.skipped,1);assert.equal(h.sends.length,0);
 }
});
test('duplicate daily log suppresses a second notification',async()=>{
 const h=harness({existingLog:{status:'sent'}}),r=await h.run({kind:'night'});
 assert.equal(r.skipped,1);assert.equal(h.sends.length,0);assert.equal(h.generationCalls.length,0);
});
test('access requirement still applies',async()=>{
 const h=harness({access:false}),r=await h.run({kind:'night'});
 assert.equal(r.skipped,1);assert.equal(h.sends.length,0);
});
test('dry run does not send or write a sent log',async()=>{
 const h=harness(),r=await h.run({kind:'night',dryRun:true});
 assert.equal(r.sent,1);assert.equal(h.sends.length,0);assert.equal(h.logs.length,0);
});

test('the retired morning route skips before checking subscribers', async () => {
  const h = harness({ score: 9 });
  const result = await h.run({ kind: 'morning' });
  assert.equal(result.skipped_reason, 'morning_retired');
  assert.equal(h.targetReads, 0);
  assert.equal(h.sends.length, 0);
  assert.equal(h.logs.length, 0);
});

test('early or delayed runs outside the JST evening window do not send', async () => {
  for (const now of ['2026-10-07T07:59:59Z', '2026-10-07T15:00:00Z', '2026-11-30T21:06:43Z']) {
    const h = harness({ now, score: 9 });
    const result = await h.run({ kind: 'night' });
    assert.equal(result.skipped_reason, 'outside_evening_window');
    assert.equal(h.targetReads, 0);
    assert.equal(h.sends.length, 0);
    assert.equal(h.logs.length, 0);
  }
});

test('an evening run sends tomorrow’s forecast with a delivery deadline at JST midnight', async () => {
  const h = harness({ now: '2026-10-07T14:59:30Z', score: 9 });
  const result = await h.run({ kind: 'night' });
  assert.equal(result.target_date, '2026-10-08');
  assert.equal(h.sends[0].payload.title, '明日は天気の影響が強めの日です');
  assert.equal(h.sends[0].payload.url, '/radar?date=2026-10-08');
  assert.equal(h.sends[0].ttlSeconds, 30);
});

test('a forecast that finishes after midnight is not delivered', async () => {
  const h = harness({ now: '2026-10-07T14:59:30Z', forecastReadyAt: '2026-10-07T15:00:05Z', score: 9 });
  const result = await h.run({ kind: 'night' });
  assert.equal(result.details[0].status, 'skipped_outside_evening_window');
  assert.equal(h.sends.length, 0);
  assert.equal(h.logs.length, 0);
});

// Exercise the actual subscription registration function and its settings write.
const repoSource=readFileSync(new URL('../lib/push/pushRepo.js', import.meta.url),'utf8')
 .replace(/^import[\s\S]*?;\r?\n/gm,'').replace(/^export /gm,'');
test('new push registration initializes evening settings and resync preserves a saved opt-out', async () => {
  let settings;
  const ctx = vm.createContext({
    DEFAULT_NOTIFICATION_MIN_SCORE: 4,
    createAdminClient: () => ({
      from: (table) => ({
        upsert: (row, options) => {
          if (table === 'push_subscriptions') {
            return { select: () => ({ single: async () => ({ data: row, error: null }) }) };
          }
          assert.equal(table, 'notification_settings');
          assert.equal(options.onConflict, 'user_id');
          if (!settings || !options.ignoreDuplicates) settings = JSON.parse(JSON.stringify(row));
          return Promise.resolve({ error: null });
        },
      }),
    }),
  });
  vm.runInContext(repoSource+'\nglobalThis.register=upsertPushSubscription;',ctx);
  const request = { userId: 'u', subscription: { endpoint: 'test', keys: { p256dh: 'key', auth: 'auth' } } };

  await ctx.register(request);
  assert.deepEqual(settings, { user_id: 'u', enabled: true, night_enabled: true, morning_enabled: false, min_score: 4 });

  const saved = { ...settings, enabled: false, night_enabled: false, min_score: 6 };
  settings = saved;
  await ctx.register(request);
  assert.deepEqual(settings, saved);
});

const apiSource=readFileSync(new URL('../app/api/push/settings/route.js',import.meta.url),'utf8')
 .replace(/^import[\s\S]*?;\r?\n/gm,'').replace(/^export /gm,'');
test('settings GET returns the 4-point default when no row exists',async()=>{
 const ctx=vm.createContext({Response,DEFAULT_NOTIFICATION_MIN_SCORE:4,requireUser:async()=>({user:{id:'u'}}),getNotificationSettings:async()=>null});
 vm.runInContext(apiSource+'\nglobalThis.get=GET;',ctx);
 const result=await (await ctx.get({})).json();
 assert.equal(result.settings.min_score,4);assert.equal(result.settings.enabled,false);
 assert.equal(result.settings.morning_enabled,false);
});
