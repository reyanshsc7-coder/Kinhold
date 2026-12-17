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
function alarmAt(it) {
  if (it.done) return null;
  if (it.snooze && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(it.snooze)) return it.snooze;
  if (okDate(it.due) && okTime(it.time)) return it.due + ' ' + it.time;
  return null;
}
const alarmMs = it => { const a = alarmAt(it); if (!a) return null; const [d, t] = a.split(' '); const x = pd(d); const [h, m] = t.split(':').map(Number); x.setHours(h, m, 0, 0); return x.getTime() };
function when(it) {
  if (!okDate(it.due)) return '';
  const n = diff(it.due);
  let s = n < 0 ? `<span class="late">${n == -1 ? 'Yesterday' : -n + ' days overdue'}</span>` : n == 0 ? '<span class="soon">Today</span>' : n == 1 ? 'Tomorrow' : n < 7 ? pd(it.due).toLocaleDateString('en-IN', { weekday: 'long' }) : nice(it.due);
  if (it.time) s += ' ' + t12(it.time);
  if (it.snooze && !it.done) s += ' · snoozed to ' + t12(it.snooze.slice(11));
  return s;
}
function meta(it) {
  const p = [];
  if (it.done && it.kind == 'repair' && okDate(it.fixed)) p.push('Fixed ' + nice(it.fixed));
  if (it.done && it.kind == 'bill' && okDate(it.last)) p.push('Paid ' + nice(it.last));
  if (it.kind == 'bill' && money(it.qty)) p.push('<b>' + inr(money(it.qty)) + '</b>');
  else if (it.qty) p.push(esc(it.qty));
  if (!it.done) { const w = when(it); if (w) p.push(w) }
  if (REP[it.repeat] && (it.kind == 'chore' || it.kind == 'bill')) p.push(REP[it.repeat]);
  if (!it.done && okDate(it.last) && REP[it.repeat] && it.kind != 'ration') p.push('last done ' + nice(it.last) + (it.byName ? ' by ' + esc(it.byName) : ''));
  if (it.note) p.push(esc(it.note));
  return p.join(' · ');
}
const TICK = '<span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
const PEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
function row(it, showKind) {
  const late = !it.done && okDate(it.due) && diff(it.due) < 0 && it.kind != 'ration';
  const tag = it.priority == 'high' && !it.done && it.kind != 'ration' ? '<span class="tag">Urgent</span>' : '';
  const mt = meta(it), k = showKind ? LBL[it.kind] + (mt ? ' · ' : '') : '';
  const act = it.kind == 'ration' ? (it.done ? 'Move back to shopping list' : 'Mark as bought') : it.done ? 'Mark not done' : 'Mark done';
  return `<div class="row${it.done ? ' done' : ''}${late || tag ? ' hi' : ''}" data-id="${esc(it.id)}"><button class="tick" data-act="tick" aria-label="${act}: ${esc(it.title)}">${TICK}</button><div class="txt"><span class="t">${tag}${esc(it.title)}</span><span class="m">${k}${mt}</span></div><button class="ed" data-act="edit" aria-label="Edit ${esc(it.title)}">${PEN}</button></div>`;
}
const byDue = (a, b) => (a.priority == 'high' ? 0 : 1) - (b.priority == 'high' ? 0 : 1) || (okDate(a.due) ? a.due : '9999').localeCompare(okDate(b.due) ? b.due : '9999') || String(a.time || '99').localeCompare(String(b.time || '99')) || String(a.title).localeCompare(String(b.title));
const byRecent = (a, b) => String(b.fixed || b.last || b.created || '').localeCompare(String(a.fixed || a.last || a.created || '')) || String(a.title).localeCompare(String(b.title));
const byName = (a, b) => String(a.title).localeCompare(String(b.title));
const all = () => Object.values(items);
const empty = (h, t) => `<div class="empty"><b>${h}</b>${t}</div>`;
const qa = ph => `<form class="qa" id="qa"><input id="qa-in" placeholder="${ph}" aria-label="${ph}" autocomplete="off" enterkeyhint="done" maxlength="120"><button class="btn">Add</button></form>`;

function renderCards() {
  const c = [];
  if (tab == 'today' && ready) {
    if (msgOK && !notifOn() && ls.get('hm-hide-n') != td()) c.push(`<div class="card"><div><b>Get reminders on this phone</b><span>Alarms for bills, chores and repairs, even when the app is closed.</span></div><button class="btn sm" data-card="notif">Turn on</button><button class="ed" data-card="hide-n" aria-label="Hide for today">✕</button></div>`);
    if (installEvt) c.push(`<div class="card"><div><b>Install the app</b><span>Opens from your home screen like any other app.</span></div><button class="btn sm" data-card="install">Install</button></div>`);
  }
  $('cards').innerHTML = c.join('');
}

function render() {
  const L = all(), t = td();
  const open = L.filter(i => !i.done && i.kind != 'ration');
  if (ready) {
    $('s-over').textContent = open.filter(i => okDate(i.due) && i.due < t).length;
    $('s-today').textContent = open.filter(i => i.due == t).length;
    $('s-buy').textContent = L.filter(i => i.kind == 'ration' && !i.done).length;
    $('s-fix').textContent = L.filter(i => i.kind == 'repair' && !i.done).length;
  }
  document.querySelectorAll('#tabs a').forEach(a => a.toggleAttribute('aria-current', a.hash.slice(1) == tab));
  renderCards();
  if (!ready) { $('view').innerHTML = '<div class="spin" style="margin:40px auto"></div>'; return }
  let h = '';
  if (tab == 'today') {
    const soon = open.filter(i => okDate(i.due) && diff(i.due) <= 1).sort(byDue);
    const later = open.filter(i => okDate(i.due) && diff(i.due) > 1 && diff(i.due) <= 7).sort(byDue);
    const fix = open.filter(i => i.kind == 'repair' && !okDate(i.due)).sort(byDue);
    const buy = L.filter(i => i.kind == 'ration' && !i.done);
    h += `<h2><span>Needs attention<small>overdue, today, tomorrow</small></span></h2>` + (soon.length ? soon.map(i => row(i, 1)).join('') : empty('All clear for now', 'Nothing is overdue or due today.'));
    if (buy.length) h += `<h2>Ration to buy</h2><a class="row" href="#ration"><div class="txt" style="padding:6px"><span class="t">${buy.length} item${buy.length > 1 ? 's' : ''} on the list</span><span class="m">${buy.slice(0, 8).map(i => esc(i.title)).join(', ')}${buy.length > 8 ? '…' : ''}</span></div><span class="ed" aria-hidden="true">›</span></a>`;
    if (later.length) h += `<h2>Later this week</h2>` + later.map(i => row(i, 1)).join('');
    if (fix.length) h += `<h2><span>Still to fix<small>no date set</small></span></h2>` + fix.map(i => row(i, 1)).join('');
    if (!L.length) h = empty('Your home, organised', 'Tap <b>Add</b> to put in your first chore, bill, repair or ration item. Open the Ration tab for one-tap staples.');
  } else if (tab == 'ration') {
    const R = L.filter(i => i.kind == 'ration');
    const buy = R.filter(i => !i.done), have = R.filter(i => i.done).sort(byName);
    const on = new Set(buy.map(i => String(i.title).toLowerCase()));
    h += qa('e.g. Basmati rice 5 kg');
    h += `<p class="hint">Tap a staple to put it on the list</p><div class="chips">${STAPLES.map(s => `<button class="chip" data-staple="${esc(s)}" aria-pressed="${on.has(s.toLowerCase())}">${esc(s)}</button>`).join('')}</div>`;
    h += `<h2><span>To buy<small>${buy.length} item${buy.length == 1 ? '' : 's'}</small></span>${buy.length ? '<button class="btn ghost sm" id="copy">Share list</button>' : ''}</h2>`;
    if (buy.length) for (const c of CATS) { const g = buy.filter(i => (i.cat || catOf(i.title)) == c).sort(byName); if (g.length) h += `<h3 class="cat">${c}</h3>` + g.map(i => row(i)).join('') }
    else h += empty('Pantry is stocked', 'When something runs out, tap a staple above or tick it under In stock.');
    if (have.length) h += `<details id="d-have"><summary>In stock (${have.length}) — tick when it runs out</summary>${have.map(i => row(i)).join('')}</details>`;
  } else {
    const ph = { repair: 'What’s broken? e.g. Geyser', chore: 'e.g. Water the plants', bill: 'e.g. Mobile recharge 299' }[tab];
    const op = L.filter(i => i.kind == tab && !i.done).sort(byDue), dn = L.filter(i => i.kind == tab && i.done).sort(byRecent);
    h += qa(ph);
    if (tab == 'bill') {
      const m30 = op.filter(i => okDate(i.due) && diff(i.due) <= 30), od = op.filter(i => okDate(i.due) && diff(i.due) < 0);
      h += `<div class="sum"><div><b>${inr(m30.reduce((s, i) => s + money(i.qty), 0))}</b><span>due in 30 days</span></div><div><b${od.length ? ' class="late"' : ''}>${od.length}</b><span>overdue bill${od.length == 1 ? '' : 's'}</span></div></div>`;
    }
    h += `<h2><span>${{ repair: 'To fix', bill: 'To pay', chore: 'To do' }[tab]}<small>${op.length} open</small></span></h2>`;
    h += op.length ? op.map(i => row(i)).join('') : empty({ repair: 'Nothing broken', bill: 'No bills waiting', chore: 'All chores done' }[tab], 'Use the box above to add one.');
    if (dn.length) h += `<details id="d-done"><summary>${tab == 'repair' ? 'Fixed' : tab == 'bill' ? 'Paid' : 'Done'} (${dn.length})</summary>${dn.map(i => row(i)).join('')}</details>`;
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
  if (c.kind != 'ration' && !c.done && REP[c.repeat] && okDate(c.due)) {
    c.due = rollOn(c.due, c.repeat); c.last = td();
    toast(`${c.kind == 'bill' ? 'Paid' : 'Done'}. Next on ${nice(c.due)}`, () => put(prev));
  } else {
    c.done = !c.done;
    if (c.done) { c.last = td(); if (c.kind == 'repair') c.fixed = td() }
    const msg = c.kind == 'ration' ? (c.done ? `${c.title} bought` : `${c.title} added to list`) : c.done ? (c.kind == 'repair' ? 'Marked fixed' : c.kind == 'bill' ? 'Marked paid' : 'Done') : 'Moved back';
    toast(msg, () => put(prev));
  }
  vib(12);
  const r = document.querySelector(`.row[data-id="${CSS.escape(it.id)}"]`);
  if (r) { r.classList.add('pop'); setTimeout(() => put(c), 160) } else put(c);
}

let toastT, undoFn = null;
function toast(m, undo) {
  $('toast-m').textContent = m; undoFn = undo || null; $('toast-u').hidden = !undo;
  $('toast').classList.add('open'); clearTimeout(toastT); toastT = setTimeout(() => { $('toast').classList.remove('open'); undoFn = null }, undo ? 5000 : 2800);
}
$('toast-u').onclick = () => { const f = undoFn; undoFn = null; $('toast').classList.remove('open'); if (f) { f(); vib(8) } };

/* ───────── add / edit sheet ───────── */
const QL = { ration: ['Quantity', 'e.g. 5 kg'], repair: ['Who to call', 'e.g. Plumber Raju 98xxxxxx'], bill: ['Amount (₹)', 'e.g. 1450'], chore: ['', ''] };
const TL = { ration: 'e.g. Basmati rice', repair: 'e.g. Kitchen tap leaking', chore: 'e.g. Clean the water tank', bill: 'e.g. Electricity bill' };
function setKind(k, init) {
  if (!init && !editing && k != dkind) { $('f-rep').value = k == 'bill' ? 'monthly' : 'none'; $('f-due').value = (k == 'chore' || k == 'bill') ? ($('f-due').value || td()) : k == 'repair' ? '' : $('f-due').value }
  dkind = k;
  document.querySelectorAll('#kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k == k));
  document.querySelectorAll('.f [data-for]').forEach(l => l.hidden = !l.dataset.for.split(' ').includes(k));
  $('qty-l').textContent = QL[k][0]; $('f-qty').placeholder = QL[k][1]; $('f-title').placeholder = TL[k];
  $('due-l').textContent = k == 'repair' ? 'Fix by' : k == 'bill' ? 'Due date' : 'Next due';
  $('f-qty').inputMode = k == 'bill' ? 'decimal' : 'text';
}
let lastFocus = null;
const openSheet = id => { lastFocus = document.activeElement; $(id).classList.add('open'); document.body.style.overflow = 'hidden' };
const closeSheet = id => { $(id).classList.remove('open'); if (!document.querySelector('.ov.open')) document.body.style.overflow = ''; try { lastFocus && lastFocus.focus() } catch (e) { } };
function openDlg(it) {
  editing = it || null; delArm = 0; $('del').textContent = 'Delete';
  const d = it || make(tab == 'today' ? 'chore' : tab, '');
  $('dt').textContent = it ? 'Edit ' + LBL[d.kind].toLowerCase() : 'Add to your home';
  $('f-title').value = d.title; $('f-qty').value = d.qty || ''; $('f-cat').value = d.cat || catOf(d.title); $('f-due').value = okDate(d.due) ? d.due : ''; $('f-time').value = d.time || ''; $('f-rep').value = REP[d.repeat] ? d.repeat : 'none'; $('f-pri').value = d.priority == 'high' ? 'high' : 'normal'; $('f-note').value = d.note || '';
  $('del').hidden = !it; dkind = d.kind; setKind(d.kind, 1);
  $('f-title').style.borderColor = '';
  openSheet('ov');
  if (!it) setTimeout(() => $('f-title').focus(), 60); else { $('dt').setAttribute('tabindex', '-1'); $('dt').focus() }
}
function closeDlg() { closeSheet('ov'); editing = null; $('form').reset() }
$('kinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setKind(b.dataset.k) });
$('f-title').addEventListener('input', () => { if (dkind == 'ration' && !editing) $('f-cat').value = catOf($('f-title').value) });
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const title = $('f-title').value.trim();
  if (!title) { $('f-title').focus(); $('f-title').style.borderColor = 'var(--acc)'; return }
  const base = editing || make(dkind, title);
  const it = { ...base, title, kind: dkind, qty: $('f-qty').value.trim(), note: $('f-note').value.trim() };
  if (dkind == 'ration') { it.cat = $('f-cat').value; it.due = ''; it.time = ''; it.repeat = 'none' }
  else {
    it.due = $('f-due').value; it.time = $('f-time').value; it.repeat = dkind == 'repair' ? 'none' : $('f-rep').value; it.priority = $('f-pri').value; delete it.cat;
    if (it.time && !it.due) it.due = td();
    if (REP[it.repeat] && !it.due) it.due = td();
  }
  if (dkind == 'chore') it.qty = '';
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

/* ───────── list interactions ───────── */
$('view').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.staple) {
    const s = b.dataset.staple, ex = all().find(i => i.kind == 'ration' && String(i.title).toLowerCase() == s.toLowerCase());
    vib(8);
    if (!ex) put(make('ration', s)); else put({ ...ex, done: !ex.done });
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
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { location.hash = b.dataset.go });
function route() { const h = location.hash.slice(1); tab = KINDS.includes(h) ? h : 'today'; render() }
addEventListener('hashchange', () => { route(); scrollTo({ top: 0 }) });
document.addEventListener('keydown', e => {
  if (e.key != 'Escape') return;
  if ($('ov').classList.contains('open')) closeDlg();
  else if ($('set-ov').classList.contains('open')) closeSheet('set-ov');
  else if (alarmItem) closeAlarm();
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
