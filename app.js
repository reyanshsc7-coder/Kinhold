// Kinhold — Firebase edition
const V_SDK = '13.3.0';
const CDN = `https://www.gstatic.com/firebasejs/${V_SDK}/`;
const [{ initializeApp }, A, F, M] = await Promise.all([
  import(CDN + 'firebase-app.js'),
  import(CDN + 'firebase-auth.js'),
  import(CDN + 'firebase-firestore.js'),
  import(CDN + 'firebase-messaging.js'),
]);

/* ───────── small helpers ───────── */
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const td = () => fmt(new Date());
const okDate = s => typeof s == 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const okTime = s => typeof s == 'string' && /^\d\d:\d\d$/.test(s);
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
const diff = s => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((pd(s) - t) / 864e5) };
const nice = s => pd(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const t12 = s => { if (!/^\d\d:\d\d/.test(s || '')) return ''; let [h, m] = s.split(':').map(Number); const a = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return h + (m ? ':' + pad(m) : '') + ' ' + a };
const step = (s, r) => { const d = pd(s), day = d.getDate(); if (r == 'daily') d.setDate(day + 1); else if (r == 'weekly') d.setDate(day + 7); else { d.setDate(1); d.setMonth(d.getMonth() + (r == 'yearly' ? 12 : 1)); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)) } return fmt(d) };
const rollOn = (s, r) => { let d = step(s, r); const t = td(); let n = 0; while (d <= t && n++ < 2000) d = step(d, r); return d };
const money = v => { const n = parseFloat(String(v || '').replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0 };
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const vib = p => { try { navigator.vibrate && navigator.vibrate(p) } catch (e) { } };
const ls = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch (e) { } } };
const show = id => ['v-boot', 'v-setup', 'v-signin', 'v-app'].forEach(v => $(v).hidden = v !== id);

const KINDS = ['today', 'ration', 'repair', 'chore', 'bill'];
const LBL = { ration: 'Ration', repair: 'Repair', chore: 'Chore', bill: 'Bill' };
const REP = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };
const CATS = ['Grains & atta', 'Dals & pulses', 'Spices, salt & sugar', 'Oil & ghee', 'Dairy', 'Vegetables & fruit', 'Tea, snacks & drinks', 'Cleaning & bath', 'Other'];
const KEYS = [[7, 'soap|detergent|surf|shampoo|toothpaste|brush|dishwash|vim|phenyl|harpic|cleaner|tissue|toilet|mop|broom|jhadu|sanitizer|handwash|garbage bag|bin bag|agarbatti'], [0, 'atta|rice|chawal|poha|suji|rava|maida|besan|bread|oats|daliya|wheat|basmati|millet|ragi|jowar|bajra'], [1, 'dal|daal|rajma|chana|chole|moong|masoor|urad|toor|arhar|lobia|peas|sprouts'], [2, 'haldi|turmeric|mirch|chilli|chili|masala|jeera|cumin|dhaniya powder|coriander powder|salt|namak|hing|rai|mustard seed|ajwain|garam|pepper|elaichi|clove|laung|methi|sugar|cheeni|jaggery|gud|tamarind|imli'], [3, 'oil|ghee|butter|vanaspati'], [4, 'milk|doodh|curd|dahi|paneer|cheese|cream|egg'], [5, 'onion|pyaz|potato|aloo|tomato|tamatar|ginger|adrak|garlic|lehsun|lemon|nimbu|banana|apple|fruit|veg|sabzi|coriander|dhania|spinach|palak|carrot|cabbage|cauliflower|okra|bhindi'], [6, 'tea|chai|coffee|biscuit|namkeen|chips|juice|snack|maggi|noodle|ketchup|sauce|jam|horlicks|bournvita']];
const catOf = t => { const s = ' ' + String(t).toLowerCase() + ' '; for (const [i, k] of KEYS) if (new RegExp(k).test(s)) return CATS[i]; return 'Other' };
const STAPLES = ['Atta', 'Rice', 'Toor dal', 'Moong dal', 'Chana dal', 'Sugar', 'Salt', 'Tea', 'Cooking oil', 'Ghee', 'Milk', 'Curd', 'Onions', 'Potatoes', 'Tomatoes', 'Haldi', 'Mirchi powder', 'Jeera', 'Bathing soap', 'Detergent', 'Dishwash', 'Toothpaste'];
$('f-cat').innerHTML = CATS.map(c => `<option>${c}</option>`).join('');

/* ───────── state ───────── */
let app, auth, db, messaging = null, swReg = null, msgOK = false;
let user = null, uid = null, hid = null, home = {}, items = {}, ready = false;
let unsubHome = null, unsubItems = null, installEvt = null;
let tab = 'today', editing = null, dkind = 'chore', delArm = 0, alarmItem = null, actx = null, openId = null;
const rung = new Set((ls.get('hm-rung') || '').split('|').filter(k => k.includes(td())));
const saveRung = () => ls.set('hm-rung', [...rung].filter(k => k.includes(td())).join('|'));

$('date').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

/* invite link: ?join=<homeId>; opened from a notification: ?open=<itemId> */
{
  const q = new URLSearchParams(location.search);
  const j = q.get('join'), o = q.get('open');
  if (j && /^[A-Za-z0-9]{10,40}$/.test(j)) try { sessionStorage.setItem('hm-join', j) } catch (e) { }
  if (o && /^[\w-]{1,60}$/.test(o)) openId = o;
  if (j || o) history.replaceState(null, '', location.pathname + location.hash);
}
const pendingJoin = () => { try { return sessionStorage.getItem('hm-join') } catch (e) { return null } };
const clearJoin = () => { try { sessionStorage.removeItem('hm-join') } catch (e) { } };

/* ───────── item presentation ───────── */
let query = '', moreStaples = false, rep = 'none';
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' };
function alarmAt(it) {
  if (it.done) return null;
  if (it.snooze && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(it.snooze)) return it.snooze;
  if (okDate(it.due) && okTime(it.time)) return it.due + ' ' + it.time;
  return null;
}
const alarmMs = it => { const a = alarmAt(it); if (!a) return null; const [d, t] = a.split(' '); const x = pd(d); const [h, m] = t.split(':').map(Number); x.setHours(h, m, 0, 0); return x.getTime() };
function duePill(it) {
  if (it.done || it.kind == 'ration' || !okDate(it.due)) return '';
  const n = diff(it.due), tm = it.time ? ' ' + t12(it.time) : '';
  let t, c = '';
  if (n < 0) { t = n == -1 ? 'Yesterday' : -n + ' days late'; c = 'late' }
  else if (n == 0) { t = it.time ? t12(it.time) : 'Today'; c = 'now' }
  else if (n == 1) { t = 'Tomorrow' + tm; c = 'soon' }
  else if (n < 7) t = pd(it.due).toLocaleDateString('en-IN', { weekday: 'short' }) + tm;
  else t = nice(it.due);
  return `<span class="pill ${c}">${t}</span>`;
}
function meta(it) {
  const p = [];
  if (it.done && it.kind == 'repair' && okDate(it.fixed)) p.push('Fixed ' + nice(it.fixed));
  if (it.done && it.kind == 'bill' && okDate(it.last)) p.push('Paid ' + nice(it.last));
  if (it.kind == 'bill' && money(it.qty)) p.push('<b>' + inr(money(it.qty)) + '</b>');
  else if (it.qty) p.push(esc(it.qty));
  if (REP[it.repeat] && (it.kind == 'chore' || it.kind == 'bill')) p.push(REP[it.repeat]);
  if (it.snooze && !it.done) p.push('snoozed to ' + t12(it.snooze.slice(11)));
  if (it.note) p.push(esc(it.note));
  return p.join(' · ');
}
const ICON = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const TICK = '<span><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
function row(it, showKind) {
  const late = !it.done && okDate(it.due) && diff(it.due) < 0 && it.kind != 'ration';
  const urgent = it.priority == 'high' && !it.done && it.kind != 'ration';
  const mt = meta(it), k = showKind ? LBL[it.kind] + (mt ? ' · ' : '') : '';
  const act = it.kind == 'ration' ? (it.done ? 'Put back on shopping list' : 'Mark as bought') : it.done ? 'Mark not done' : it.kind == 'bill' ? 'Mark paid' : it.kind == 'repair' ? 'Mark fixed' : 'Mark done';
  return `<div class="row${it.done ? ' done' : ''}${late || urgent ? ' hi' : ''}" data-id="${esc(it.id)}"><button class="tick" data-act="tick" aria-label="${act}: ${esc(it.title)}">${TICK}</button><button class="txt" data-act="edit" aria-label="Edit ${esc(it.title)}"><span class="t">${urgent ? '<span class="tag">Urgent</span>' : ''}${esc(it.title)}</span>${k || mt ? `<span class="m">${k}${mt}</span>` : ''}</button>${duePill(it)}</div>`;
}
const list = (a, sk) => `<div class="list">${a.map(i => row(i, sk)).join('')}</div>`;
const section = (title, a, o = {}) => a.length ? `<h2 class="${o.cls || ''}"><span>${title}${o.sub ? `<small>${o.sub}</small>` : ''}</span>${o.btn || ''}</h2>` + list(a, o.kind) : '';
const byDue = (a, b) => (a.priority == 'high' ? 0 : 1) - (b.priority == 'high' ? 0 : 1) || (okDate(a.due) ? a.due : '9999').localeCompare(okDate(b.due) ? b.due : '9999') || String(a.time || '99').localeCompare(String(b.time || '99')) || String(a.title).localeCompare(String(b.title));
const byRecent = (a, b) => String(b.fixed || b.last || b.created || '').localeCompare(String(a.fixed || a.last || a.created || '')) || String(a.title).localeCompare(String(b.title));
const byName = (a, b) => String(a.title).localeCompare(String(b.title));
const all = () => Object.values(items);
const EMPTY_ART = { done: '<svg viewBox="0 0 24 24" class="i"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>', bag: ICON('bag'), tool: ICON('tool'), bill: ICON('bill'), search: ICON('search'), home: '<svg viewBox="0 0 80 80" class="i" style="stroke:none"><use href="#house"/></svg>' };
const empty = (art, h, t) => `<div class="empty">${EMPTY_ART[art] || ''}<b>${h}</b>${t}</div>`;
const qa = ph => `<form class="qa" id="qa"><input id="qa-in" placeholder="${ph}" aria-label="${ph}" autocomplete="off" enterkeyhint="done" maxlength="120"><button class="btn" aria-label="Add">${ICON('plus')}</button></form>`;

/* ready-made suggestions so a new home fills up in a few taps */
const TPL = {
  bill: [['Electricity bill', 'monthly'], ['Gas cylinder booking', 'monthly'], ['Mobile recharge', 'monthly'], ['Internet / Wi-Fi', 'monthly'], ['Rent', 'monthly'], ['House help salary', 'monthly'], ['Water bill', 'monthly'], ['DTH recharge', 'monthly'], ['Credit card bill', 'monthly'], ['School fees', 'monthly'], ['Car insurance', 'yearly'], ['Property tax', 'yearly']],
  chore: [['Water the plants', 'daily'], ['Take out the garbage', 'daily'], ['Change bedsheets', 'weekly'], ['Clean the fridge', 'monthly'], ['Clean ceiling fans', 'monthly'], ['Clean water tank', 'monthly'], ['Change RO filter', 'yearly'], ['Service the AC', 'yearly'], ['Pest control', 'yearly']],
  repair: [['Leaking tap'], ['Geyser not heating'], ['Tube light flickering'], ['Fan making noise'], ['Door lock stuck'], ['Wi-Fi router issue']],
};
function suggestions(kind, label) {
  const have = new Set(all().filter(i => i.kind == kind && !i.done).map(i => String(i.title).toLowerCase()));
  const s = TPL[kind].filter(([t]) => !have.has(t.toLowerCase())).slice(0, 8);
  if (!s.length) return '';
  return `<h2><span>${label}<small>tap to add</small></span></h2><div class="chips">${s.map(([t, r]) => `<button class="chip add" data-tpl="${kind}|${esc(t)}|${r || 'none'}">${esc(t)}</button>`).join('')}</div>`;
}

function renderCards() {
  const c = [];
  if (tab == 'today' && ready && !query) {
    if (msgOK && !notifOn() && ls.get('hm-hide-n') != td()) c.push(`<div class="card">${ICON('bell')}<div><b>Get reminders on this phone</b><span>Alerts for bills, chores and repairs, even when the app is closed.</span></div><button class="btn sm" data-card="notif">Turn on</button><button class="more" data-card="hide-n" aria-label="Hide for today">${ICON('x')}</button></div>`);
    if (installEvt) c.push(`<div class="card">${ICON('plus')}<div><b>Install Kinhold</b><span>Open it from your home screen like any other app.</span></div><button class="btn sm" data-card="install">Install</button></div>`);
  }
  $('cards').innerHTML = c.join('');
}

function render() {
  const L = all(), t = td();
  const open = L.filter(i => !i.done && i.kind != 'ration');
  const buyN = L.filter(i => i.kind == 'ration' && !i.done).length;
  const overN = open.filter(i => okDate(i.due) && i.due < t).length;
  document.querySelectorAll('#tabs a').forEach(a => {
    const k = a.hash.slice(1); a.toggleAttribute('aria-current', k == tab && !query);
    a.querySelector('i')?.remove();
    const n = ready ? (k == 'today' ? overN : k == 'ration' ? buyN : 0) : 0;
    if (n) { const b = document.createElement('i'); b.textContent = n > 99 ? '99+' : n; b.setAttribute('aria-label', n + (k == 'today' ? ' overdue' : ' to buy')); a.append(b) }
  });
  renderCards();
  if (!ready) { $('view').innerHTML = '<div class="list" style="margin-top:8px"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>'; return }
  let h = '';
  if (query) {
    const q = query.toLowerCase();
    const r = L.filter(i => [i.title, i.note, i.qty, i.cat].some(v => String(v || '').toLowerCase().includes(q))).sort((a, b) => (a.done - b.done) || byDue(a, b));
    h = r.length ? section('Results', r, { sub: r.length + ' found', kind: 1 }) : empty('search', 'No matches', `Nothing called “${esc(query)}” yet.`);
  } else if (tab == 'today') {
    const late = open.filter(i => okDate(i.due) && i.due < t).sort(byDue);
    const today = open.filter(i => i.due == t).sort(byDue);
    const tom = open.filter(i => okDate(i.due) && diff(i.due) == 1).sort(byDue);
    h += section('Overdue', late, { cls: 'red', kind: 1 });
    h += section('Today', today, { kind: 1 });
    h += section('Tomorrow', tom, { kind: 1 });
    if (!late.length && !today.length && !tom.length) h += empty('done', L.length ? 'All clear' : 'Welcome to your home', L.length ? 'Nothing due today or tomorrow.' : 'Tap <b>+</b> to add a bill, chore, repair or ration item. Each tab also has quick suggestions.');
    if (buyN) h += `<a class="golink" href="#ration">${buyN} ration item${buyN > 1 ? 's' : ''} to buy <span>Open ›</span></a>`;
  } else if (tab == 'ration') {
    const R = L.filter(i => i.kind == 'ration');
    const buy = R.filter(i => !i.done), have = R.filter(i => i.done).sort(byName);
    const on = new Set(buy.map(i => String(i.title).toLowerCase()));
    const st = moreStaples ? STAPLES : STAPLES.slice(0, 12);
    h += qa('Add item, e.g. Basmati rice 5 kg');
    h += `<details class="opt" id="d-st"${buy.length ? '' : ' open'}><summary>Quick add staples</summary><div class="chips">${STAPLES.map(s => `<button class="chip" data-staple="${esc(s)}" aria-pressed="${on.has(s.toLowerCase())}">${esc(s)}</button>`).join('')}</div></details>`;
    h += `<h2><span>To buy<small>${buy.length} item${buy.length == 1 ? '' : 's'}</small></span>${buy.length ? '<span style="display:flex;gap:6px"><button class="btn ghost sm" id="copy">Share</button><button class="btn sm" id="shop-done">Done shopping</button></span>' : ''}</h2>`;
    if (buy.length) for (const c of CATS) { const g = buy.filter(i => (i.cat || catOf(i.title)) == c).sort(byName); if (g.length) h += `<h3 class="cat">${c}</h3>` + list(g) }
    else h += empty('bag', 'Pantry is stocked', 'When something runs out, tap a staple above or tick it under In stock.');
    if (have.length) h += `<details id="d-have"><summary>In stock (${have.length}) · tick when it runs out</summary>${list(have)}</details>`;
  } else {
    const op = L.filter(i => i.kind == tab && !i.done).sort(byDue), dn = L.filter(i => i.kind == tab && i.done).sort(byRecent);
    h += qa({ repair: 'What’s broken? e.g. Geyser', chore: 'Add a chore, e.g. Water the plants', bill: 'Add a bill, e.g. Mobile recharge 299' }[tab]);
    if (tab == 'bill') {
      const m30 = op.filter(i => okDate(i.due) && diff(i.due) <= 30), od = op.filter(i => okDate(i.due) && diff(i.due) < 0);
      if (op.length) h += `<p class="hint">${inr(m30.reduce((s, i) => s + money(i.qty), 0))} due in the next 30 days${od.length ? ` · <span class="late-t">${od.length} overdue</span>` : ''}</p>`;
    }
    if (tab == 'repair') h += section('To fix', op, { sub: op.length + ' open' });
    else {
      h += section('Overdue', op.filter(i => okDate(i.due) && diff(i.due) < 0), { cls: 'red' });
      h += section(tab == 'bill' ? 'Due this week' : 'Today & this week', op.filter(i => okDate(i.due) && diff(i.due) >= 0 && diff(i.due) <= 7));
      h += section('Later', op.filter(i => okDate(i.due) && diff(i.due) > 7));
      h += section('No date', op.filter(i => !okDate(i.due)));
    }
    if (!op.length) h += empty({ repair: 'tool', bill: 'bill', chore: 'done' }[tab], { repair: 'Nothing broken', bill: 'No bills waiting', chore: 'All chores done' }[tab], tab == 'repair' ? 'When something breaks, add it here so it doesn’t get forgotten.' : 'Add one above or pick from the suggestions below.');
    if (!op.length) h += suggestions(tab, tab == 'repair' ? 'Common repairs' : tab == 'bill' ? 'Common bills' : 'Common chores');
    if (dn.length) h += `<details id="d-done"><summary>${tab == 'repair' ? 'Fixed' : tab == 'bill' ? 'Paid' : 'Done'} (${dn.length})</summary>${list(dn)}</details>`;
  }
  const openD = [...document.querySelectorAll('#view details[open]')].map(d => d.id);
  const focused = document.activeElement?.id == 'qa-in' ? $('qa-in').value : null;
  $('view').innerHTML = h;
  openD.forEach(id => $(id) && ($(id).open = true));
  if (focused !== null && $('qa-in')) { $('qa-in').value = focused; $('qa-in').focus() }
}

function renderHome() {
  const n = home.name || 'Kinhold';
  $('hname').textContent = n; document.title = n;
  const me = $('me');
  if (user?.photoURL) { me.innerHTML = ''; const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = user.photoURL; im.onerror = () => { me.textContent = (user.displayName || user.email || '?').trim()[0].toUpperCase() }; me.append(im) }
  else me.textContent = (user?.displayName || user?.email || '?').trim()[0].toUpperCase();
}

/* ───────── writes ───────── */
const itemsCol = () => F.collection(db, 'households', hid, 'items');
const myName = () => (user?.displayName || user?.email || '').split(/[\s@]/)[0];
function put(it) {
  const c = { ...it }; delete c.id;
  c.nextAlarm = alarmMs(c);
  c.by = uid; c.byName = myName(); c.updated = Date.now();
  const clean = JSON.parse(JSON.stringify(c));
  items[it.id] = { ...clean, id: it.id }; render();
  F.setDoc(F.doc(itemsCol(), it.id), clean).catch(e => toast(e?.code == 'permission-denied' ? 'You no longer have access to this home.' : 'Couldn’t save that. Please try again.'));
}
function drop(id) {
  delete items[id]; render();
  F.deleteDoc(F.doc(itemsCol(), id)).catch(() => toast('Couldn’t delete. Please try again.'));
}
const newId = () => F.doc(itemsCol()).id;
function make(kind, title, extra) {
  const it = { id: newId(), kind, title, qty: '', due: '', time: '', repeat: kind == 'bill' ? 'monthly' : 'none', priority: 'normal', note: '', done: false, created: td(), ...extra };
  if (kind == 'ration') it.cat = catOf(title);
  if (kind == 'chore' || kind == 'bill') it.due = it.due || td();
  return it;
}
function splitQty(s) { const m = s.match(/^(.*?)[\s,-]+(\d+(?:\.\d+)?\s*(?:kg|g|gm|l|ltr|litre|liter|ml|pc|pcs|packet|packets|pkt|dozen|bottle|bottles|x)?)$/i); return m && m[1] ? [m[1].trim(), m[2].trim()] : [s, ''] }

function tick(it) {
  const prev = items[it.id]; const c = { ...it }; delete c.snooze;
  let leaves = true;
  if (c.kind != 'ration' && !c.done && REP[c.repeat] && okDate(c.due)) {
    c.due = rollOn(c.due, c.repeat); c.last = td();
    toast(`${c.kind == 'bill' ? 'Paid' : 'Done'}. Next on ${nice(c.due)}`, () => put(prev));
  } else {
    c.done = !c.done;
    if (c.done) { c.last = td(); if (c.kind == 'repair') c.fixed = td() }
    const msg = c.kind == 'ration' ? (c.done ? `${c.title} bought` : `${c.title} back on the list`) : c.done ? (c.kind == 'repair' ? 'Marked fixed' : c.kind == 'bill' ? 'Marked paid' : 'Done') : 'Moved back';
    toast(msg, () => put(prev));
  }
  vib(12);
  const r = document.querySelector(`#view .row[data-id="${CSS.escape(it.id)}"]`);
  if (r && leaves) { if (!c.done || it.done) { r.classList.add('out'); setTimeout(() => put(c), 180) } else { r.classList.add('ticking'); setTimeout(() => r.classList.add('out'), 120); setTimeout(() => put(c), 260) } }
  else put(c);
}

let toastT, undoFn = null;
function toast(m, undo) {
  $('toast-m').textContent = m; undoFn = undo || null; $('toast-u').hidden = !undo;
  $('toast').classList.add('open'); clearTimeout(toastT); toastT = setTimeout(() => { $('toast').classList.remove('open'); undoFn = null }, undo ? 5000 : 2800);
}
$('toast-u').onclick = () => { const f = undoFn; undoFn = null; $('toast').classList.remove('open'); if (f) { f(); vib(8) } };

/* ───────── add / edit sheet ───────── */
const TL = { ration: 'e.g. Basmati rice', repair: 'e.g. Kitchen tap leaking', chore: 'e.g. Clean the water tank', bill: 'e.g. Electricity bill' };
const nextSat = () => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); return fmt(d) };
const plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d) };
const DUE_CH = () => { const w = nextSat(); return [['Today', td()], ['Tomorrow', plus(1)], ...(w > plus(1) ? [['This weekend', w]] : []), ['Next week', plus(7)], ['No date', '']] };
const TIME_CH = [['No alarm', ''], ['9 am', '09:00'], ['1 pm', '13:00'], ['6 pm', '18:00'], ['9 pm', '21:00']];
const REP_CH = [['Once', 'none'], ['Daily', 'daily'], ['Weekly', 'weekly'], ['Monthly', 'monthly'], ['Yearly', 'yearly']];
const QTY_CH = ['500 g', '1 kg', '2 kg', '5 kg', '10 kg', '1 L', '2 L', '1 pack'];
const chipRow = (id, arr, cur, attr) => { $(id).innerHTML = arr.map(([l, v]) => `<button type="button" class="chip${v === cur ? ' on' : ''}" data-${attr}="${v}">${l}</button>`).join('') };
let pickDue = false, pickTime = false;
function syncChips() {
  const dc = DUE_CH(), tc = TIME_CH, dv = $('f-due').value, tv = $('f-time').value;
  const dOther = !dc.some(([, v]) => v === dv), tOther = !tc.some(([, v]) => v === tv);
  chipRow('due-chips', [...dc, [dOther && dv ? nice(dv) : 'Pick date…', 'pick']], dOther ? 'pick' : dv, 'due');
  chipRow('time-chips', [...tc, [tOther && tv ? t12(tv) : 'Other…', 'pick']], tOther ? 'pick' : tv, 'time');
  $('f-due').hidden = !pickDue; $('f-time').hidden = !pickTime;
  chipRow('rep-chips', REP_CH, rep, 'rep');
  $('qty-chips').innerHTML = QTY_CH.map(q => `<button type="button" class="chip${$('f-qty-r').value == q ? ' on' : ''}" data-qty="${q}">${q}</button>`).join('');
}
function setKind(k, init) {
  if (!init && !editing && k != dkind) {
    rep = k == 'bill' ? 'monthly' : 'none';
    $('f-due').value = (k == 'chore' || k == 'bill') ? ($('f-due').value || td()) : k == 'repair' ? '' : $('f-due').value;
  }
  dkind = k;
  document.querySelectorAll('#kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k == k));
  document.querySelectorAll('#form [data-for]').forEach(l => l.hidden = !l.dataset.for.split(' ').includes(k));
  $('f-title').placeholder = TL[k];
  $('due-l').textContent = k == 'repair' ? 'Fix by' : k == 'bill' ? 'Due on' : 'When';
  syncChips();
}
let lastFocus = null;
const openSheet = id => { lastFocus = document.activeElement; $(id).classList.add('open'); document.body.style.overflow = 'hidden' };
const closeSheet = id => { $(id).classList.remove('open'); if (!document.querySelector('.ov.open')) document.body.style.overflow = ''; try { lastFocus && lastFocus.focus() } catch (e) { } };
function openDlg(it, pre) {
  editing = it || null; delArm = 0; $('del').textContent = 'Delete';
  const d = it || make(pre?.kind || (tab == 'today' ? defKind() : tab), pre?.title || '', pre?.repeat ? { repeat: pre.repeat } : {});
  $('dt').textContent = it ? 'Edit ' + LBL[d.kind].toLowerCase() : pre ? 'Add ' + LBL[d.kind].toLowerCase() : 'Add to your home';
  $('f-title').value = d.title;
  $('f-qty-r').value = d.kind == 'ration' ? d.qty || '' : ''; $('f-amt').value = d.kind == 'bill' ? d.qty || '' : ''; $('f-who').value = d.kind == 'repair' ? d.qty || '' : '';
  $('f-cat').value = d.cat || catOf(d.title); $('f-due').value = okDate(d.due) ? d.due : ''; $('f-time').value = d.time || '';
  rep = REP[d.repeat] ? d.repeat : 'none'; $('f-pri').checked = d.priority == 'high'; $('f-note').value = d.note || '';
  pickDue = pickTime = false;
  $('del').hidden = !it; dkind = d.kind; setKind(d.kind, 1); kindButtons();
  $('more-opt').open = !!(d.note || d.priority == 'high' || (d.kind == 'repair' && d.qty));
  $('f-title').style.borderColor = '';
  openSheet('ov');
  if (!it && !pre) setTimeout(() => $('f-title').focus(), 80); else { $('dt').setAttribute('tabindex', '-1'); $('dt').focus() }
}
function closeDlg() { closeSheet('ov'); editing = null; $('form').reset() }
$('kinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setKind(b.dataset.k) });
$('form').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  if ('due' in b.dataset) { if (b.dataset.due == 'pick') { pickDue = true; syncChips(); try { $('f-due').showPicker() } catch (x) { $('f-due').focus() } return } pickDue = false; $('f-due').value = b.dataset.due }
  if ('time' in b.dataset) { if (b.dataset.time == 'pick') { pickTime = true; if (!$('f-due').value) $('f-due').value = td(); syncChips(); try { $('f-time').showPicker() } catch (x) { $('f-time').focus() } return } pickTime = false; $('f-time').value = b.dataset.time; if (b.dataset.time && !$('f-due').value) $('f-due').value = td() }
  if ('rep' in b.dataset) { rep = b.dataset.rep; if (REP[rep] && !$('f-due').value) $('f-due').value = td() }
  if ('qty' in b.dataset) $('f-qty-r').value = b.dataset.qty;
  vib(6); syncChips();
});
['f-due', 'f-time', 'f-qty-r'].forEach(id => $(id).addEventListener('input', syncChips));
$('f-title').addEventListener('input', () => { if (dkind == 'ration' && !editing) $('f-cat').value = catOf($('f-title').value) });
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('f-title').value.trim();
  if (!title) { $('f-title').focus(); $('f-title').style.borderColor = 'var(--acc)'; return }
  $('f-title').style.borderColor = '';
  const base = editing || make(dkind, title);
  const it = { ...base, title, kind: dkind, note: $('f-note').value.trim() };
  it.qty = ({ ration: $('f-qty-r').value, bill: $('f-amt').value.replace(/[^\d.]/g, ''), repair: $('f-who').value, chore: '' })[dkind].trim();
  if (dkind == 'ration') { it.cat = $('f-cat').value; it.due = ''; it.time = ''; it.repeat = 'none'; it.priority = 'normal' }
  else {
    it.due = $('f-due').value; it.time = $('f-time').value; it.repeat = dkind == 'repair' ? 'none' : rep; it.priority = $('f-pri').checked ? 'high' : 'normal'; delete it.cat;
    if (it.time && !it.due) it.due = td();
    if (REP[it.repeat] && !it.due) it.due = td();
  }
  if (!editing || editing.due != it.due || editing.time != it.time) { delete it.snooze; delete it.alarmSent }
  if (editing && editing.kind != dkind) it.done = false;
  const was = editing;
  put(it); closeDlg(); toast(was ? 'Saved' : 'Added');
  if (!was && it.time && msgOK && !notifOn()) setTimeout(() => toast('Tip: turn on reminders to get this alarm when the app is closed'), 3000);
});
$('cancel').onclick = closeDlg;
$('ov').addEventListener('click', e => { if (e.target.id == 'ov') closeDlg() });
$('del').onclick = () => {
  if (!editing) return;
  if (!delArm) { delArm = 1; $('del').textContent = 'Tap again to delete'; return }
  const prev = editing; drop(prev.id); closeDlg(); toast('Deleted', () => put(prev));
};
$('fab').onclick = () => openDlg();

/* ───────── appearance ───────── */
let look = self.KH_LOOK.current;
const VIS = () => ['today', ...['ration', 'repair', 'chore', 'bill'].filter(k => look.tabs[k])];
const defKind = () => ['chore', 'bill', 'repair', 'ration'].find(k => look.tabs[k]) || 'chore';
function applyTabs() {
  const vis = VIS();
  document.querySelectorAll('#tabs a').forEach(a => a.hidden = !vis.includes(a.hash.slice(1)));
  $('tabs').style.gridTemplateColumns = `repeat(${vis.length},minmax(0,1fr))`;
  if (!vis.includes(tab)) location.hash = 'today';
}
function kindButtons() {
  const bs = [...document.querySelectorAll('#kinds button')];
  bs.forEach(b => b.hidden = !look.tabs[b.dataset.k] && !(editing && editing.kind == b.dataset.k) && dkind != b.dataset.k);
  $('kinds').style.gridTemplateColumns = `repeat(${bs.filter(b => !b.hidden).length},minmax(0,1fr))`;
}
let lookT;
function setLook(patch, quiet) {
  look = self.KH_LOOK.apply({ ...look, ...patch });
  applyTabs(); renderLook(); render();
  if (quiet) return;
  clearTimeout(lookT);
  lookT = setTimeout(() => { if (uid && db) F.setDoc(F.doc(db, 'users', uid), { look }, { merge: true }).catch(() => { }) }, 700);
}
function renderLook() {
  const P = self.KH_LOOK.PALETTES, FN = self.KH_LOOK.FONTS;
  for (const k of ['theme', 'size', 'corners', 'density']) document.querySelectorAll(`#lk-${k} button`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v == look[k]));
  $('lk-pal').innerHTML = Object.entries(P).map(([k, [n, b, a]]) => `<button type="button" class="swatch" data-pal="${k}" aria-pressed="${look.palette == k}" style="--sa:${a}"><i style="background:${b}"></i>${n}</button>`).join('')
    + `<button type="button" class="swatch" data-pal="custom" aria-pressed="${look.palette == 'custom'}" style="--sa:${look.accent}"><i style="background:conic-gradient(#f4b41a,#e0532f,#c2185b,#6a3fc9,#0b6fa8,#1f7a55,#f4b41a)"></i>Your own</button>`;
  $('lk-cust').hidden = look.palette != 'custom';
  $('lk-band').value = look.band; $('lk-acc').value = look.accent;
  $('lk-font').innerHTML = Object.entries(FN).map(([k, [n]]) => `<button type="button" class="chip${look.font == k ? ' on' : ''}" data-font="${k}" aria-pressed="${look.font == k}">${n}</button>`).join('');
  document.querySelectorAll('#look-ov [data-tab]').forEach(c => c.checked = look.tabs[c.dataset.tab]);
  $('lk-labels').checked = look.labels; $('lk-details').checked = look.details;
  const names = { today: 'Today', ration: 'Ration', repair: 'Repairs', chore: 'Chores', bill: 'Bills' };
  $('lk-start').innerHTML = VIS().map(k => `<button type="button" class="chip" data-start="${k}" aria-pressed="${look.start == k}">${names[k]}</button>`).join('');
}
$('open-look').onclick = () => { closeSheet('set-ov'); renderLook(); openSheet('look-ov') };
$('lk-x').onclick = () => closeSheet('look-ov');
$('look-ov').addEventListener('click', e => {
  if (e.target.id == 'look-ov') { closeSheet('look-ov'); return }
  const b = e.target.closest('button'); if (!b) return;
  const seg = b.closest('.seg');
  if (seg && b.dataset.v) setLook({ [seg.id.slice(3)]: b.dataset.v });
  else if (b.dataset.pal) { const p = self.KH_LOOK.PALETTES[b.dataset.pal]; setLook(p ? { palette: b.dataset.pal } : { palette: 'custom', band: look.band, accent: look.accent }) }
  else if (b.dataset.font) setLook({ font: b.dataset.font });
  else if (b.dataset.start) setLook({ start: b.dataset.start });
  else if (b.id == 'lk-reset') { setLook(self.KH_LOOK.DEF); toast('Appearance reset') }
  else return;
  vib(6);
});
$('look-ov').addEventListener('change', e => {
  const c = e.target;
  if (c.dataset.tab) {
    const tabs = { ...look.tabs, [c.dataset.tab]: c.checked };
    setLook({ tabs, start: !c.checked && look.start == c.dataset.tab ? 'today' : look.start });
  }
  if (c.id == 'lk-labels') setLook({ labels: c.checked });
  if (c.id == 'lk-details') setLook({ details: c.checked });
});
for (const id of ['lk-band', 'lk-acc']) $(id).addEventListener('input', () => setLook({ palette: 'custom', band: $('lk-band').value, accent: $('lk-acc').value }));
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (look.theme == 'system') self.KH_LOOK.apply(look) });

/* ───────── search ───────── */
function openSearch() { $('search-bar').hidden = false; $('q').focus(); scrollTo({ top: $('search-bar').offsetTop - 12, behavior: 'smooth' }) }
function closeSearch() { query = ''; $('q').value = ''; $('search-bar').hidden = true; render() }
$('find').onclick = () => $('search-bar').hidden ? openSearch() : closeSearch();
$('q').addEventListener('input', () => { query = $('q').value.trim(); render() });
$('q-x').onclick = closeSearch;

/* ───────── list interactions ───────── */
$('view').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.staple) {
    const s = b.dataset.staple, ex = all().find(i => i.kind == 'ration' && String(i.title).toLowerCase() == s.toLowerCase());
    vib(8);
    if (!ex) put(make('ration', s)); else put({ ...ex, done: !ex.done });
    return;
  }
  if (b.dataset.tpl) { const [k, t, r] = b.dataset.tpl.split('|'); openDlg(null, { kind: k, title: t, repeat: r }); return }
  if (b.id == 'more-st') { moreStaples = !moreStaples; render(); return }
  if (b.id == 'shop-done') {
    const buy = all().filter(i => i.kind == 'ration' && !i.done); if (!buy.length) return;
    const prev = buy.map(i => ({ ...i }));
    buy.forEach(i => put({ ...i, done: true, last: td() }));
    vib([10, 40, 10]); toast(`${buy.length} item${buy.length > 1 ? 's' : ''} marked bought`, () => prev.forEach(put));
    return;
  }
  if (b.id == 'copy') {
    const buy = all().filter(i => i.kind == 'ration' && !i.done);
    let txt = 'Ration list (' + new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ')';
    for (const c of CATS) { const g = buy.filter(i => (i.cat || catOf(i.title)) == c).sort(byName); if (g.length) txt += '\n\n' + c + '\n' + g.map(i => '• ' + i.title + (i.qty ? ' — ' + i.qty : '')).join('\n') }
    if (navigator.share) { try { await navigator.share({ text: txt }); return } catch (x) { if (x?.name == 'AbortError') return } }
    try { await navigator.clipboard.writeText(txt); toast('Copied. Paste it in WhatsApp or SMS') } catch (x) { toast('This device blocked copying') }
    return;
  }
  const r = b.closest('.row'); if (!r) return; const it = items[r.dataset.id]; if (!it) return;
  if (b.dataset.act == 'tick') tick(it);
  if (b.dataset.act == 'edit') openDlg(it);
});
$('view').addEventListener('submit', e => {
  if (e.target.id != 'qa') return; e.preventDefault();
  const v = $('qa-in').value.trim(); if (!v) return;
  if (tab == 'ration') {
    const [t, q] = splitQty(v); const ex = all().find(i => i.kind == 'ration' && String(i.title).toLowerCase() == t.toLowerCase());
    if (ex) put({ ...ex, done: false, qty: q || ex.qty }); else put(make('ration', t, { qty: q }));
  } else if (tab == 'bill') { const m = v.match(/^(.*?)\s*₹?\s*(\d[\d,]*(?:\.\d+)?)$/); put(m && m[1] ? make('bill', m[1], { qty: m[2].replace(/,/g, '') }) : make('bill', v)) }
  else put(make(tab, v));
  $('qa-in').value = ''; $('qa-in').focus(); vib(8);
});
$('cards').addEventListener('click', e => {
  const b = e.target.closest('[data-card]'); if (!b) return;
  if (b.dataset.card == 'notif') enableNotifs();
  if (b.dataset.card == 'hide-n') { ls.set('hm-hide-n', td()); renderCards() }
  if (b.dataset.card == 'install') doInstall();
});
let firstRoute = true;
function route() { const h = location.hash.slice(1); const vis = VIS(); tab = vis.includes(h) ? h : firstRoute && !h && vis.includes(look.start) ? look.start : 'today'; firstRoute = false; if (query) { query = ''; $('q').value = ''; $('search-bar').hidden = true } render() }
addEventListener('hashchange', () => { route(); scrollTo({ top: 0 }) });
document.addEventListener('keydown', e => {
  if (e.key != 'Escape') return;
  if ($('ov').classList.contains('open')) closeDlg();
  else if ($('set-ov').classList.contains('open')) closeSheet('set-ov');
  else if (alarmItem) closeAlarm();
  else if (!$('search-bar').hidden) closeSearch();
});

/* ───────── in-app alarms ───────── */
function beep() {
  try { if (!actx) return; if (actx.state == 'suspended') actx.resume(); const t = actx.currentTime;[0, .3, .6, 1.2, 1.5, 1.8].forEach(o => { const g = actx.createGain(), s = actx.createOscillator(); s.type = 'triangle'; s.frequency.value = o < 1 ? 880 : 988; s.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(.0001, t + o); g.gain.exponentialRampToValueAtTime(.35, t + o + .02); g.gain.exponentialRampToValueAtTime(.0001, t + o + .25); s.start(t + o); s.stop(t + o + .27) }) } catch (e) { }
}
addEventListener('pointerdown', () => { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state == 'suspended') actx.resume() } catch (e) { } }, { passive: true });
function ring(it, a) {
  rung.add(it.id + '@' + a); saveRung(); alarmItem = it;
  $('al-k').textContent = LBL[it.kind] + ' · ' + t12(a.slice(11));
  $('al-t').textContent = it.title;
  $('al-m').textContent = [it.kind == 'bill' && money(it.qty) ? inr(money(it.qty)) : it.qty, it.note].filter(Boolean).join(' · ');
  $('al-done').textContent = it.kind == 'bill' ? 'Mark paid' : it.kind == 'repair' ? 'Mark fixed' : 'Mark done';
  $('alarm').classList.add('open'); beep(); vib([300, 150, 300, 150, 300]);
}
function checkAlarms() {
  if (alarmItem || !ready || document.hidden) return;
  const now = td() + ' ' + hm(new Date()), t = td();
  const due = all().map(i => [i, alarmAt(i)]).filter(([i, a]) => a && a.slice(0, 10) == t && a <= now && !rung.has(i.id + '@' + a)).sort((x, y) => x[1].localeCompare(y[1]))[0];
  if (due) ring(due[0], due[1]);
}
function closeAlarm() { $('alarm').classList.remove('open'); alarmItem = null; setTimeout(checkAlarms, 600) }
$('al-x').onclick = closeAlarm;
$('al-done').onclick = () => { const it = alarmItem && items[alarmItem.id]; if (it) tick(it); closeAlarm() };
$('al-snz').onclick = () => { const it = alarmItem && items[alarmItem.id]; if (it) { const d = new Date(Date.now() + 6e5); const c = { ...it, snooze: fmt(d) + ' ' + hm(d) }; delete c.alarmSent; put(c); toast('Snoozed until ' + t12(hm(d))) } closeAlarm() };
setInterval(checkAlarms, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); checkAlarms() } });
let day = td(); setInterval(() => { if (td() != day) { day = td(); $('date').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }); render() } }, 60000);
function flashOpen() {
  if (!openId || !ready) return;
  const it = items[openId]; openId = null; if (!it) return;
  location.hash = it.kind; route();
  setTimeout(() => { const r = document.querySelector(`.row[data-id="${CSS.escape(it.id)}"]`); if (r) { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); r.classList.add('flash') } }, 100);
}

/* ───────── push notifications ───────── */
const vapidSet = () => self.VAPID_KEY && !/^PASTE/.test(self.VAPID_KEY);
const notifOn = () => typeof Notification != 'undefined' && Notification.permission == 'granted' && !!ls.get('hm-token:' + uid);
async function setupMessaging() {
  if (!('serviceWorker' in navigator)) return;
  try { swReg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready } catch (e) { console.warn('SW', e); return }
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.open) { openId = e.data.open; flashOpen(); checkAlarms() } });
  try { msgOK = await M.isSupported() } catch (e) { msgOK = false }
  if (!msgOK) { renderSettings(); return }
  messaging = M.getMessaging(app);
  M.onMessage(messaging, p => { const d = p.data || {}; const it = items[d.id]; const a = it && alarmAt(it); if (it && a && !rung.has(it.id + '@' + a) && !alarmItem) ring(it, a); else if (d.title && !it) toast(d.title) });
  if (Notification.permission == 'granted') refreshToken().catch(e => console.warn('token', e));
  renderSettings(); renderCards();
}
async function refreshToken() {
  if (!messaging || !vapidSet()) return null;
  const t = await M.getToken(messaging, { vapidKey: self.VAPID_KEY, serviceWorkerRegistration: swReg });
  if (!t) return null;
  const key = 'hm-token:' + uid, old = ls.get(key);
  const uref = F.doc(db, 'users', uid);
  await F.setDoc(uref, { tokens: F.arrayUnion(t) }, { merge: true });
  if (old && old != t) F.updateDoc(uref, { tokens: F.arrayRemove(old) }).catch(() => { });
  ls.set(key, t);
  return t;
}
async function enableNotifs() {
  if (!msgOK) { toast('This browser can’t show reminders. Use Chrome, or install the app first on iPhone.'); return }
  if (!vapidSet()) { toast('Add the Web Push key in firebase-config.js first (setup step 6).'); return }
  let p = Notification.permission;
  if (p == 'default') p = await Notification.requestPermission();
  if (p != 'granted') { toast('Notifications are blocked. Allow them for this site in Chrome settings.'); renderSettings(); return }
  $('n-on').disabled = true;
  try { await refreshToken(); toast('Reminders are on for this phone'); vib(20) }
  catch (e) { console.warn(e); toast('Couldn’t turn on reminders. Check your internet and try again.') }
  $('n-on').disabled = false; renderSettings(); renderCards();
}
$('n-on').onclick = enableNotifs;
$('n-test').onclick = async () => {
  if (Notification.permission != 'granted' || !swReg) { toast('Turn on reminders first'); return }
  await swReg.showNotification('Kinhold', { body: 'Reminders work on this phone.', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'test', vibrate: [200, 100, 200] });
};

/* ───────── install ───────── */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; renderCards(); renderSettings() });
addEventListener('appinstalled', () => { installEvt = null; renderCards(); renderSettings(); toast('Installed. Find Kinhold on your home screen.') });
async function doInstall() {
  if (!installEvt) return;
  installEvt.prompt();
  try { await installEvt.userChoice } catch (e) { }
  installEvt = null; renderCards(); renderSettings();
}
$('inst').onclick = doInstall;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform == 'MacIntel' && navigator.maxTouchPoints > 1);

/* ───────── settings sheet ───────── */
function renderSettings() {
  if (!uid) return;
  $('name-in').value = home.name || '';
  const names = Object.entries(home.memberNames || {}).filter(([k]) => k != uid && (home.members || []).includes(k)).map(([, v]) => String(v));
  const others = Math.max(0, (home.members || []).length - 1);
  $('members').textContent = !others ? 'Only you so far. Invite your family so everyone sees the same lists.' : `You and ${names.length == others ? names.join(', ') : others + ' other' + (others > 1 ? 's' : '')} share this home.`;
  $('leave').hidden = !others;
  let st, sub, btn = true;
  if (!('serviceWorker' in navigator) || !msgOK) { st = 'Not available in this browser'; sub = isIOS ? 'On iPhone, install the app first (Share → Add to Home Screen), then open it from the home screen.' : 'Open this page in Chrome to get reminders.'; btn = false }
  else if (!vapidSet()) { st = 'Not set up yet'; sub = 'Add the Web Push key in firebase-config.js (setup step 6).'; btn = false }
  else if (Notification.permission == 'denied') { st = 'Blocked'; sub = 'Allow notifications for this site in your browser’s settings, then reopen the app.'; btn = false }
  else if (notifOn()) { st = 'On'; sub = 'This phone gets an alert for every reminder time, and a morning summary at 8 am.'; btn = false }
  else { st = 'Off'; sub = 'Turn on to get alerts even when the app is closed.' }
  $('n-state').textContent = st; $('n-sub').textContent = sub;
  $('n-on').hidden = !btn; $('n-test').hidden = !(typeof Notification != 'undefined' && Notification.permission == 'granted');
  const showInst = !standalone() && (installEvt || isIOS);
  $('inst-box').hidden = !showInst;
  $('inst').hidden = !installEvt;
  $('inst-p').textContent = installEvt ? 'Add Kinhold to your home screen.' : 'Tap the Share button, then “Add to Home Screen”.';
  $('acct').textContent = 'Signed in as ' + (user.email || user.displayName || 'you');
}
$('me').onclick = () => { renderSettings(); openSheet('set-ov') };
$('set-x').onclick = () => closeSheet('set-ov');
$('set-ov').addEventListener('click', e => { if (e.target.id == 'set-ov') closeSheet('set-ov') });
$('name-f').addEventListener('submit', async e => {
  e.preventDefault(); const n = $('name-in').value.trim().slice(0, 40); if (!n) return;
  try { await F.updateDoc(F.doc(db, 'households', hid), { name: n }); toast('Name saved') } catch (x) { toast('Couldn’t save the name') }
});
$('invite').onclick = async () => {
  const url = location.origin + location.pathname + '?join=' + hid;
  const text = `Join our home on Kinhold to share the ration list, bills and chores: ${url}`;
  if (navigator.share) { try { await navigator.share({ title: 'Kinhold', text }); return } catch (x) { if (x?.name == 'AbortError') return } }
  try { await navigator.clipboard.writeText(text); toast('Invite link copied. Send it on WhatsApp.') } catch (x) { prompt('Copy this invite link', url) }
};
let leaveArm = 0;
$('leave').onclick = async () => {
  if (!leaveArm) { leaveArm = 1; $('leave').textContent = 'Tap again to leave'; setTimeout(() => { leaveArm = 0; $('leave').textContent = 'Leave this home' }, 4000); return }
  try {
    await F.updateDoc(F.doc(db, 'households', hid), { members: F.arrayRemove(uid), ['memberNames.' + uid]: F.deleteField() });
    await F.setDoc(F.doc(db, 'users', uid), { household: null }, { merge: true });
    closeSheet('set-ov'); detach(); show('v-boot'); await enterHome(); toast('You left that home. This is your own home now.');
  } catch (e) { toast('Couldn’t leave. Please try again.') }
};
$('signout').onclick = async () => {
  const key = 'hm-token:' + uid, t = ls.get(key);
  try { if (t) await F.updateDoc(F.doc(db, 'users', uid), { tokens: F.arrayRemove(t) }) } catch (e) { }
  try { if (t && messaging) await M.deleteToken(messaging) } catch (e) { }
  ls.set(key, null);
  closeSheet('set-ov'); detach(); await A.signOut(auth);
};

/* ───────── home membership ───────── */
function askJoin() {
  return new Promise(res => {
    openSheet('join-ov');
    $('join-yes').onclick = () => { closeSheet('join-ov'); res(true) };
    $('join-no').onclick = () => { closeSheet('join-ov'); res(false) };
  });
}
async function tryJoin(h) {
  const ref = F.doc(db, 'households', h);
  try { const s = await F.getDoc(ref); if (s.exists() && (s.data().members || []).includes(uid)) return true } catch (e) { /* not a member yet */ }
  try { await F.updateDoc(ref, { members: F.arrayUnion(uid), ['memberNames.' + uid]: myName() || 'Someone' }); return true }
  catch (e) { console.warn('join', e); return false }
}
async function createHome() {
  const ref = F.doc(F.collection(db, 'households'));
  const first = myName();
  await F.setDoc(ref, { name: first ? `${first}’s home` : 'Our home', owner: uid, members: [uid], memberNames: { [uid]: first || 'Me' }, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata', created: F.serverTimestamp() });
  return ref.id;
}
function detach() { unsubHome && unsubHome(); unsubItems && unsubItems(); unsubHome = unsubItems = null; items = {}; home = {}; ready = false; hid = null }
async function enterHome() {
  const uref = F.doc(db, 'users', uid);
  let data = {};
  const us = await F.getDoc(uref);   // if this fails (e.g. first open while offline) we stop, rather than create a duplicate home
  data = us.exists() ? us.data() : {};
  hid = data.household || null;
  if (data.look) { look = self.KH_LOOK.apply(data.look); applyTabs() }
  else if (ls.get('kh-look')) F.setDoc(uref, { look }, { merge: true }).catch(() => { });
  const j = pendingJoin();
  if (j && j != hid) {
    const yes = hid ? await askJoin() : true;
    clearJoin();
    if (yes) { if (await tryJoin(j)) { hid = j; setTimeout(() => toast('You joined the home. Welcome!'), 400) } else setTimeout(() => toast('That invite link didn’t work. Ask for a new one.'), 400) }
  } else if (j) clearJoin();
  if (!hid) hid = await createHome();
  await F.setDoc(uref, { name: user.displayName || '', email: user.email || '', household: hid, seen: F.serverTimestamp() }, { merge: true });
  attach();
}
function attach() {
  applyTabs();
  const myHid = hid;
  unsubHome = F.onSnapshot(F.doc(db, 'households', hid), s => {
    if (!s.exists()) return;
    home = s.data(); renderHome(); renderSettings();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && !home.tz) F.updateDoc(s.ref, { tz }).catch(() => { });
    if (home.memberNames && !home.memberNames[uid] && myName()) F.updateDoc(s.ref, { ['memberNames.' + uid]: myName() }).catch(() => { });
  }, async e => {
    if (e.code == 'permission-denied' && hid == myHid) {   // removed from this home
      detach(); await F.setDoc(F.doc(db, 'users', uid), { household: null }, { merge: true }).catch(() => { });
      show('v-boot'); enterHome().catch(fatal);
    }
  });
  const timer = setTimeout(() => { if (!ready) { $('status').hidden = false; $('status').textContent = 'Still loading… check your internet connection.' } }, 10000);
  unsubItems = F.onSnapshot(itemsCol(), { includeMetadataChanges: true }, s => {
    const m = {};
    s.docs.forEach(x => { const v = x.data(); if (v && typeof v == 'object' && v.title && LBL[v.kind]) m[x.id] = { ...v, id: x.id } });
    items = m;
    if (!s.metadata.fromCache || s.docs.length) { ready = true; clearTimeout(timer) }
    const off = s.metadata.fromCache && !navigator.onLine;
    $('status').hidden = !off && ready; if (off) $('status').textContent = 'You’re offline. Changes are saved on this phone and will sync when you’re back online.';
    else if (ready) $('status').hidden = true;
    render(); checkAlarms(); flashOpen();
  }, e => { clearTimeout(timer); console.warn(e) });
  show('v-app'); route();
}
function fatal(e) {
  console.error(e);
  show('v-signin'); $('si-err').hidden = false;
  $('si-err').textContent = e?.code == 'permission-denied' ? 'Your Firebase security rules are blocking the app. Publish the rules from firestore.rules (setup step 5).' : e?.code == 'failed-precondition' || /database/i.test(e?.message || '') ? 'Firestore isn’t set up yet. Create the database in Firebase (setup step 5).' : 'Something went wrong while loading. Check your internet and reload.';
}

/* ───────── sign-in ───────── */
function signErr(e) {
  const m = {
    'auth/unauthorized-domain': `This web address isn’t allowed yet. In Firebase → Authentication → Settings → Authorized domains, add ${location.hostname} (setup step 4).`,
    'auth/operation-not-allowed': 'Google sign-in is switched off. Turn it on in Firebase → Authentication → Sign-in method (setup step 4).',
    'auth/configuration-not-found': 'Google sign-in is switched off. Turn it on in Firebase → Authentication → Sign-in method (setup step 4).',
    'auth/network-request-failed': 'No internet connection. Connect and try again.',
    'auth/invalid-api-key': 'The apiKey in firebase-config.js is wrong. Copy it again from Firebase (setup step 3).',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'The apiKey in firebase-config.js is wrong. Copy it again from Firebase (setup step 3).',
  }[e?.code];
  if (e?.code == 'auth/popup-closed-by-user' || e?.code == 'auth/cancelled-popup-request') return;
  $('si-err').hidden = false; $('si-err').textContent = m || 'Couldn’t sign in. Please try again.';
}
$('google').onclick = async () => {
  $('si-err').hidden = true;
  const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await A.signInWithPopup(auth, p) }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-environment', 'auth/web-storage-unsupported'].includes(e?.code)) { try { await A.signInWithRedirect(auth, p) } catch (x) { signErr(x) } }
    else signErr(e);
  }
};

/* ───────── start ───────── */
const cfg = self.FIREBASE_CONFIG;
if (!cfg || !cfg.apiKey || /^PASTE/.test(cfg.apiKey)) show('v-setup');
else {
  app = initializeApp(cfg);
  auth = A.getAuth(app);
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }) }
  catch (e) { db = F.getFirestore(app) }
  if (location.hostname == 'localhost' && new URLSearchParams(location.search).has('emu') || self.HM_EMULATOR) {
    A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  A.getRedirectResult(auth).catch(signErr);
  A.onAuthStateChanged(auth, async u => {
    if (!u) {
      detach(); user = uid = null;
      if (pendingJoin()) $('si-sub').textContent = 'You’ve been invited to share a home. Sign in to join.';
      show('v-signin'); return;
    }
    if (u.uid == uid && hid) return;
    user = u; uid = u.uid; show('v-boot');
    try { await enterHome(); setupMessaging() } catch (e) { fatal(e) }
  });
}
