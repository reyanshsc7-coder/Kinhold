// Sends Kinhold reminders to family phones.
// Runs every few minutes from GitHub Actions (.github/workflows/reminders.yml).
// Needs the secret FIREBASE_SERVICE_ACCOUNT (the JSON key from Firebase → Service accounts).
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

const STALE_MS = 3 * 60 * 60 * 1000;   // don't send reminders more than 3 hours late
const DIGEST_HOUR = 8;                 // morning summary at 8 am local time
const LBL = { ration: 'Ration', repair: 'Repair', chore: 'Chore', bill: 'Bill' };

function credentials() {
  if (process.env.FIRESTORE_EMULATOR_HOST) return { projectId: process.env.GCLOUD_PROJECT || 'demo-home' };
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('Missing FIREBASE_SERVICE_ACCOUNT secret. See setup step 9.');
  let sa;
  try { sa = JSON.parse(raw) } catch (e) { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole downloaded key file, including { and }.') }
  return { credential: cert(sa), projectId: sa.project_id };
}
const app = initializeApp(credentials());
const db = getFirestore(app);
const fcm = getMessaging(app);

const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const money = v => { const n = parseFloat(String(v || '').replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0 };
function localParts(tz, ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(ms).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}
function reminderText(it) {
  const amt = it.kind == 'bill' && money(it.qty) ? inr(money(it.qty)) + ' · ' : '';
  const body = { bill: `${amt}Bill due now`, repair: `Repair${it.qty ? ' · ' + it.qty : ''}`, chore: 'Chore due now', ration: 'Ration' }[it.kind] || '';
  return { title: (it.priority == 'high' ? '⚠ ' : '⏰ ') + it.title, body: [body, it.note].filter(Boolean).join(' · ').slice(0, 180) };
}

async function tokensFor(home) {
  const ids = (home.members || []).slice(0, 20);
  if (!ids.length) return [];
  const snaps = await db.getAll(...ids.map(u => db.doc('users/' + u)));
  const out = [];
  for (const s of snaps) if (s.exists) for (const t of (s.get('tokens') || [])) if (typeof t == 'string') out.push({ uid: s.id, t });
  return out;
}
async function send(tokens, data) {
  if (!tokens.length) return 0;
  const res = await fcm.sendEachForMulticast({
    tokens: tokens.map(x => x.t),
    data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')])),
    webpush: { headers: { Urgency: 'high', TTL: '10800' } },
    android: { priority: 'high' },
  });
  // forget phones that uninstalled or turned notifications off
  const dead = [];
  res.responses.forEach((r, i) => {
    const c = r.error?.code;
    if (c == 'messaging/registration-token-not-registered' || c == 'messaging/invalid-registration-token' || c == 'messaging/invalid-argument') dead.push(tokens[i]);
  });
  for (const d of dead) await db.doc('users/' + d.uid).update({ tokens: FieldValue.arrayRemove(d.t) }).catch(() => { });
  return res.successCount;
}

async function run() {
  const now = Date.now();
  let sent = 0, homesN = 0;
  const homes = await db.collection('households').get();
  for (const h of homes.docs) {
    homesN++;
    const home = h.data();
    const tz = home.tz || 'Asia/Kolkata';
    let tokens = null;
    const getTokens = async () => tokens ??= await tokensFor(home);

    // 1. reminders whose time has come
    const due = await h.ref.collection('items').where('nextAlarm', '<=', now).get();
    for (const d of due.docs) {
      const it = d.data();
      if (it.done || !it.nextAlarm || it.alarmSent === it.nextAlarm) continue;
      if (now - it.nextAlarm > STALE_MS) { await d.ref.update({ alarmSent: it.nextAlarm }); continue }
      const { title, body } = reminderText(it);
      sent += await send(await getTokens(), { title, body, id: d.id, kind: it.kind, tag: d.id, at: it.nextAlarm });
      await d.ref.update({ alarmSent: it.nextAlarm });
    }

    // 2. one morning summary per day
    const L = localParts(tz, now);
    if (L.hour >= DIGEST_HOUR && L.hour < 12 && home.lastDigest !== L.date) {
      const all = (await h.ref.collection('items').get()).docs.map(x => x.data());
      const open = all.filter(i => !i.done && i.kind != 'ration' && typeof i.due == 'string' && i.due);
      const over = open.filter(i => i.due < L.date).length, today = open.filter(i => i.due == L.date);
      const buy = all.filter(i => i.kind == 'ration' && !i.done).length;
      const bills = today.filter(i => i.kind == 'bill').reduce((s, i) => s + money(i.qty), 0);
      const parts = [];
      if (today.length) parts.push(`${today.length} due today` + (today.length <= 3 ? ': ' + today.map(i => i.title).join(', ') : ''));
      if (over) parts.push(`${over} overdue`);
      if (bills) parts.push(`${inr(bills)} in bills today`);
      if (buy) parts.push(`${buy} ration item${buy > 1 ? 's' : ''} to buy`);
      if (today.length || over) sent += await send(await getTokens(), { title: `Good morning — ${home.name || 'your home'}`, body: parts.join(' · ').slice(0, 200), id: '', kind: 'digest', tag: 'digest', at: now });
      await h.ref.update({ lastDigest: L.date });
    }
  }
  console.log(`Checked ${homesN} home(s), delivered ${sent} notification(s).`);
}

module.exports = { run, localParts, reminderText };
if (require.main === module) run().then(() => process.exit(0)).catch(e => { console.error(e.message || e); process.exit(1) });
