{
'use strict';
const S = window.Salt;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const nice = iso => { const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); };
const niceLong = iso => { const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
const timeNow = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/* ---------- storage (falls back to memory if the browser blocks it) ---------- */
const mem = {};
const store = {
  get(k, d) { if (k in mem) return clone(mem[k]); try { const v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch {} return d; },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); delete mem[k]; } catch { mem[k] = clone(v); } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch {} },
};
const K = { users: 'sb2.users', session: 'sb2.session' };
async function hash(s) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('saltbill:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'x' + h; }
}
const users = () => store.get(K.users, {});
let me = null;   // the signed-in user object
function save() { if (!me) return; const u = users(); u[me.email] = me; store.set(K.users, u); }

/* ---------- farm defaults and sample history ---------- */
const LOCATIONS = ['Liwa', 'Madinat Zayed', 'Ghayathi', 'Mirfa', 'Ruwais', 'Sila', 'Other'];
function newFarm() {
  return { name: '', location: 'Liwa', palms: 300, cropNeedL: S.DEFAULTS.cropNeedL, targetYield: S.DEFAULTS.targetYield, method: S.DEFAULTS.method,
    maxMinutesPerWell: S.DEFAULTS.maxMinutesPerWell, eveningStart: S.DEFAULTS.eveningStart,
    wells: [{ id: 'A', label: '1', name: 'Well A', ec: 6.5, flowLpm: 120 }] };
}
const rid = () => Math.random().toString(36).slice(2, 9);
function sampleDays(farm) {
  const start = S.addDays(todayISO(), -14);
  return S.simulate(farm, { start, seed: 7 }).map(d => ({ date: d.date, runs: d.runs.map(r => ({ well: r.well, minutes: r.minutes, ec: r.ec, start: r.start })), mode: 'minutes', billed: d.billed, sample: true }));
}
function dayList() { return (me.days || []).slice().sort((a, b) => a.date < b.date ? -1 : 1); }
function assessAll() { return dayList().map(d => Object.assign(S.assessDay(me.farm, d), { billed: d.billed, sample: d.sample })); }
const findDay = date => (me.days || []).find(d => d.date === date);

/* ---------- toast ---------- */
let tt;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 3400); }

/* ---------- routing ---------- */
const VIEWS = ['auth', 'setup', 'app'];
function show(v) { VIEWS.forEach(x => { $('v-' + x).hidden = x !== v; }); $('fab').hidden = v !== 'app'; if (v !== 'app') closeDrawer(); }
function go(h) { if (location.hash === '#' + h) route(); else location.hash = '#' + h; }
function route() {
  const [page, arg] = (location.hash.slice(1) || '').split('/');
  if (!me) { show('auth'); renderAuth(page === 'signup' ? 'signup' : 'login'); return; }
  if (!me.setupDone) { show('setup'); renderSetup(+arg || 1); return; }
  if (['login', 'signup', 'setup', ''].includes(page)) { go(me.days && me.days.length ? 'bill' : 'today'); return; }
  show('app'); renderShell(page);
  const fn = { today: renderToday, bill: renderBill, stats: renderStats, history: renderHistory, settings: renderSettings }[page];
  if (!fn) { go('bill'); return; }
  fn(arg); updateBadge(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* ================= AUTH ================= */
let authMode = 'login';
function renderAuth(mode) {
  authMode = mode;
  const up = mode === 'signup';
  $('authTitle').innerHTML = up ? 'Start your<br>salt bill' : 'Welcome<br>back';
  $('authSub').textContent = up ? 'Create an account for your farm. It takes two minutes.' : "Sign in to see tonight's salt bill.";
  $('nameRow').hidden = !up;
  $('aPass').autocomplete = up ? 'new-password' : 'current-password';
  $('authBtn').textContent = up ? 'Create account' : 'Sign in';
  $('authSwitch').innerHTML = up ? 'Already have an account? <button type="button" data-m="login">Sign in</button>' : 'New here? <button type="button" data-m="signup">Create an account</button>';
  $('authErr').textContent = '';
}
$('authSwitch').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) go(b.dataset.m); });
$('authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('aEmail').value.trim().toLowerCase(), pass = $('aPass').value, name = $('aName').value.trim(), err = $('authErr');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Enter a valid email address.'; $('aEmail').focus(); return; }
  if (pass.length < 6) { err.textContent = 'The password needs at least 6 characters.'; $('aPass').focus(); return; }
  if (authMode === 'login' && email === 'demo@saltbill.farm' && pass === 'demo1234') { await openDemo(); return; }
  const all = users(), h = await hash(pass);
  if (authMode === 'signup') {
    if (!name) { err.textContent = 'Enter your name.'; $('aName').focus(); return; }
    if (all[email]) { err.textContent = 'There is already an account with this email. Sign in instead.'; return; }
    me = { name, email, pass: h, created: new Date().toISOString(), setupDone: false, farm: newFarm(), days: [], sent: {},
      recipients: [{ id: rid(), name, role: 'owner', phone: '', lang: 'en' }, { id: rid(), name: '', role: 'worker', phone: '', lang: 'ur' }] };
    save(); store.set(K.session, email); go('setup/1');
  } else {
    const u = all[email];
    if (!u || u.pass !== h) { err.textContent = 'That email and password do not match an account on this device.'; return; }
    me = u; store.set(K.session, email); toast('Welcome back, ' + me.name.split(' ')[0]); go('');
  }
});
$('demoBtn').addEventListener('click', () => openDemo());
async function openDemo() {
  const email = 'demo@saltbill.farm', all = users();
  if (!all[email]) {
    const farm = Object.assign(clone(S.DEMO_FARM), { name: 'Demo farm, Liwa', location: 'Liwa' });
    all[email] = { name: 'Hamad', email, pass: await hash('demo1234'), created: new Date().toISOString(), setupDone: true, farm, sent: {},
      days: sampleDays(farm),
      recipients: [{ id: rid(), name: 'Hamad (owner)', role: 'owner', phone: '', lang: 'ar' }, { id: rid(), name: 'Imran', role: 'worker', phone: '', lang: 'ur' }, { id: rid(), name: 'Suresh', role: 'worker', phone: '', lang: 'ml' }] };
    store.set(K.users, all);
  }
  me = users()[email]; store.set(K.session, email); toast('Signed in to the demo farm'); go('bill');
}

/* ================= SETUP ================= */
function renderSetup(step) {
  document.querySelectorAll('#stepList li').forEach(li => { const s = +li.dataset.s; li.className = s === step ? 'on' : s < step ? 'done' : ''; });
  const f = me.farm, m = $('setupMain');
  let h = '';
  if (step === 1) {
    h = `<h2 class="x">The farm</h2><p class="fine" style="font-size:16px">The basics the bill is built on.</p>
      <div class="g2"><div><label for="sName">Farm name</label><input id="sName" data-f="name" value="${esc(f.name)}" placeholder="e.g. Al Hamra farm"></div>
      <div><label for="sLoc">Area</label><select id="sLoc" data-f="location">${LOCATIONS.map(l => `<option ${l === f.location ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div><label for="sPalms">Number of date palms</label><input id="sPalms" data-f="palms" type="number" min="1" inputmode="numeric" value="${f.palms}"></div>
      <div><label for="sMethod">Irrigation</label><select id="sMethod" data-f="method"><option value="bubbler" ${f.method === 'bubbler' ? 'selected' : ''}>Bubbler or basin</option><option value="drip" ${f.method === 'drip' ? 'selected' : ''}>Drip</option></select></div>
      <div><label for="sNeed">Water one palm uses a day (litres)</label><input id="sNeed" data-f="cropNeedL" type="number" min="1" value="${f.cropNeedL}"></div>
      <div><label for="sYield">Yield you aim for</label><select id="sYield" data-f="targetYield">${[100, 90, 75].map(v => `<option value="${v}" ${v === f.targetYield ? 'selected' : ''}>${v}%${v === 100 ? ' (strictest)' : ''}</option>`).join('')}</select></div></div>
      <p class="hint">Not sure how much water a palm uses? Keep 120 litres for now and ask your farm adviser. It changes with the season.</p>
      <p class="err" id="sErr"></p>
      <div class="nav-btns"><span></span><button class="btn" data-go="2" type="button">Next: the wells →</button></div>`;
  } else if (step === 2) {
    h = `<h2 class="x">The wells</h2><p class="fine" style="font-size:16px">Each well with its own pump. Salinity comes from a handheld EC meter or the probe.</p>
      <div id="wellsEd">${wellsEditor(f.wells)}</div>
      ${f.wells.length < 4 ? '<button class="btn ghost sm" style="margin-top:12px" data-act="addWell" type="button">+ Add another well</button>' : ''}
      <p class="hint">Pump flow: time how long the pump takes to fill a container of known size. 100 litres in 50 seconds is 120 litres a minute.</p>
      <p class="err" id="sErr"></p>
      <div class="nav-btns"><button class="btn ghost" data-go="1" type="button">← Back</button><button class="btn" data-go="3" type="button">Next: messages →</button></div>`;
  } else {
    h = `<h2 class="x">Who gets<br>the messages</h2><p class="fine" style="font-size:16px">The owner gets the salt bill. Each worker gets tomorrow's instruction in his own language.</p>
      <div id="recEd">${recEditor(me.recipients)}</div>
      <button class="btn ghost sm" style="margin-top:12px" data-act="addRec" type="button">+ Add a worker</button>
      <p class="hint">Phone numbers are optional. With a number, WhatsApp opens that chat directly. Use the full number with country code, e.g. 971 50 123 4567.</p>
      <p class="err" id="sErr"></p>
      <div class="nav-btns"><button class="btn ghost" data-go="2" type="button">← Back</button><button class="btn sun" data-act="finish" type="button">Finish and open my farm</button></div>`;
  }
  m.innerHTML = '<div class="fade">' + h + '</div>';
}
function wellsEditor(wells) {
  return wells.map((w, i) => `<div class="wellcard" data-i="${i}">${wells.length > 1 ? `<button class="rm" data-act="rmWell" data-i="${i}" type="button">Remove</button>` : ''}
    <div class="g3"><div><label>Well name</label><input data-w="name" value="${esc(w.name)}"></div>
    <div><label>Salinity, EC (dS/m)</label><input data-w="ec" type="number" step="0.1" min="0" value="${w.ec}"></div>
    <div><label>Pump flow (L/min)</label><input data-w="flowLpm" type="number" min="1" value="${w.flowLpm}"></div></div>
    <p class="fine" style="margin:8px 0 0" data-gl="${i}">${S.gPerL(w.ec).toFixed(1)} g of salt in every litre of this well</p></div>`).join('');
}
function langOpts(role, cur) {
  const list = role === 'owner' ? [['en', 'English'], ['ar', 'العربية']] : Object.entries(S.WORKER).map(([k, v]) => [k, v.name]);
  return list.map(([k, n]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${n}</option>`).join('');
}
function recEditor(recs) {
  return recs.map((r, i) => `<div class="reccard" data-i="${i}">${recs.length > 1 ? `<button class="rm" data-act="rmRec" data-i="${i}" type="button">Remove</button>` : ''}
    <div class="g2"><div><label>Name</label><input data-r="name" value="${esc(r.name)}" placeholder="${r.role === 'owner' ? 'Owner' : 'Worker name'}"></div>
    <div><label>Role</label><select data-r="role"><option value="owner" ${r.role === 'owner' ? 'selected' : ''}>Owner: gets the bill</option><option value="worker" ${r.role === 'worker' ? 'selected' : ''}>Worker: gets the instruction</option></select></div>
    <div><label>WhatsApp number</label><input data-r="phone" inputmode="tel" value="${esc(r.phone)}" placeholder="971501234567"></div>
    <div><label>Language</label><select data-r="lang">${langOpts(r.role, r.lang)}</select></div></div></div>`).join('');
}
function readWells(root) {
  root.querySelectorAll('.wellcard').forEach(c => { const w = me.farm.wells[+c.dataset.i]; c.querySelectorAll('[data-w]').forEach(inp => { const k = inp.dataset.w; w[k] = k === 'name' ? inp.value.trim() || 'Well ' + w.id : Math.max(0, +inp.value || 0); }); });
}
function readRecs(root) {
  root.querySelectorAll('.reccard').forEach(c => { const r = me.recipients[+c.dataset.i]; c.querySelectorAll('[data-r]').forEach(inp => { r[inp.dataset.r] = inp.value.trim(); }); });
}
function readFarmFields(root) {
  root.querySelectorAll('[data-f]').forEach(inp => { const k = inp.dataset.f; me.farm[k] = ['name', 'location', 'method', 'eveningStart'].includes(k) ? inp.value.trim() : Math.max(k === 'maxMinutesPerWell' ? 10 : 1, +inp.value || 0); });
}
function addWell() { const ids = 'ABCD'; const id = ids[me.farm.wells.length]; me.farm.wells.push({ id, label: String(me.farm.wells.length + 1), name: 'Well ' + id, ec: 8, flowLpm: 120 }); }
const relabel = () => me.farm.wells.forEach((w, i) => { w.label = String(i + 1); });
$('setupMain').addEventListener('input', e => {
  const m = $('setupMain');
  if (e.target.dataset.w) { readWells(m); const c = e.target.closest('.wellcard'); m.querySelector(`[data-gl="${c.dataset.i}"]`).textContent = S.gPerL(me.farm.wells[+c.dataset.i].ec).toFixed(1) + ' g of salt in every litre of this well'; }
  if (e.target.dataset.r) readRecs(m);
  if (e.target.dataset.f) readFarmFields(m);
  save();
});
$('setupMain').addEventListener('change', e => {
  if (e.target.dataset.r === 'role') { readRecs($('setupMain')); const r = me.recipients[+e.target.closest('.reccard').dataset.i]; r.lang = r.role === 'owner' ? 'en' : 'ur'; save(); $('recEd').innerHTML = recEditor(me.recipients); }
  else if (e.target.dataset.f) { readFarmFields($('setupMain')); save(); }
});
$('setupMain').addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-act]'); if (!b) return;
  const m = $('setupMain'), err = () => m.querySelector('#sErr');
  if (m.querySelector('[data-f]')) readFarmFields(m);
  if (m.querySelector('.wellcard')) readWells(m);
  if (m.querySelector('.reccard')) readRecs(m);
  if (b.dataset.go) {
    const to = +b.dataset.go, cur = m.querySelector('[data-f]') ? 1 : m.querySelector('.wellcard') ? 2 : 3;
    if (to > cur && cur === 1 && !me.farm.name) { err().textContent = 'Give your farm a name.'; m.querySelector('#sName').focus(); return; }
    if (to > cur && cur === 2 && me.farm.wells.some(w => !w.flowLpm)) { err().textContent = 'Every well needs a pump flow above 0.'; return; }
    save(); go('setup/' + to); return;
  }
  const a = b.dataset.act;
  if (a === 'addWell') { addWell(); save(); renderSetup(2); }
  if (a === 'rmWell') { me.farm.wells.splice(+b.dataset.i, 1); relabel(); save(); renderSetup(2); }
  if (a === 'addRec') { me.recipients.push({ id: rid(), name: '', role: 'worker', phone: '', lang: 'ur' }); save(); renderSetup(3); }
  if (a === 'rmRec') { me.recipients.splice(+b.dataset.i, 1); save(); renderSetup(3); }
  if (a === 'finish') {
    if (!me.recipients.some(r => r.role === 'owner')) { err().textContent = 'Add at least one owner to receive the bill.'; return; }
    me.recipients.forEach((r, i) => { if (!r.name) r.name = r.role === 'owner' ? me.name : 'Worker ' + i; });
    me.setupDone = true; me.days = sampleDays(me.farm); save();
    toast('Your farm is ready. We added two weeks of sample history to start.'); go('today');
  }
});

/* ================= SHELL ================= */
const ICON = {
  today: '<path d="M4 7h16M4 7v12h16V7M4 7l2-3h12l2 3M9 12h6M12 9v6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  bill: '<path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21z M9 8h6M9 12h6M9 16h3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  settings: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.1V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" stroke="currentColor" stroke-width="1.5" fill="none"/>'
};
const NAV = [['today', 'Today'], ['bill', 'Bill'], ['stats', 'Stats'], ['history', 'History'], ['settings', 'Settings']];
function renderShell(page) {
  const link = ([k, l]) => `<a href="#${k}" class="${k === page ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${l}</a>`;
  $('snav').innerHTML = NAV.map(link).join(''); $('tabbar').innerHTML = NAV.map(link).join('');
  $('sbFarm').textContent = me.farm.name; $('sbPalms').textContent = `${me.farm.palms} palms · ${me.farm.location || ''}`;
  $('sbName').textContent = me.name; $('sbAva').textContent = $('tbAva').textContent = (me.name || '?').charAt(0).toUpperCase();
}
$('signOut').addEventListener('click', signOut);
$('tbAva').addEventListener('click', () => go('settings'));
function signOut() { me = null; store.del(K.session); toast('Signed out'); go('login'); }

/* ================= TODAY ================= */
let draft = null;
function draftFor(date) {
  const d = findDay(date);
  if (d) return { date, mode: d.mode || (d.runs.some(r => r.litres != null) ? 'litres' : 'minutes'), runs: clone(d.runs), existed: true };
  return { date, mode: 'minutes', runs: me.farm.wells.map(w => ({ well: w.id, minutes: '', litres: '', ec: w.ec, start: '18:30' })), existed: false };
}
function renderToday(arg) {
  const date = arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : todayISO();
  if (!draft || draft.date !== date) draft = draftFor(date);
  const c = $('content');
  c.innerHTML = `<div class="fade">
    <div class="pagehead"><div><h1 class="x">${date === todayISO() ? 'Today' : 'Log a day'}</h1><p>${niceLong(date)} · enter how much each pump ran${draft.existed ? ' · <b>editing a saved day</b>' : ''}</p></div>
      <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap"><div><label for="tDate" style="margin-top:0">Date</label><input id="tDate" type="date" max="${todayISO()}" value="${date}" style="width:auto"></div>
      <div><label style="margin-top:0">Enter as</label><div class="seg" role="group" aria-label="Enter as"><button type="button" data-mode="minutes" aria-pressed="${draft.mode === 'minutes'}">Pump minutes</button><button type="button" data-mode="litres" aria-pressed="${draft.mode === 'litres'}">Litres</button></div></div></div></div>
    <div class="today"><div class="card"><h3>Pump runs</h3><p class="fine">${draft.mode === 'minutes' ? 'How many minutes each pump ran, and when it started. Litres are worked out from the pump flow.' : 'Litres from the flow meter for each run.'} Salinity is filled from the well; change it if you measured today.</p>
      ${me.farm.wells.map(w => entryHTML(w)).join('')}</div>
      <div class="preview" id="tPrev"></div></div></div>`;
  paintPreview();
}
function entryHTML(w) {
  const runs = draft.runs.map((r, i) => [r, i]).filter(([r]) => r.well === w.id);
  const unit = draft.mode === 'minutes' ? 'Minutes' : 'Litres';
  return `<div class="entry"><div class="wh"><b>${esc(w.name)} · pump ${esc(w.label)}</b><span class="fine">${w.ec} dS/m · ${w.flowLpm} L/min</span></div>
    ${runs.map(([r, i]) => `<div class="run" data-i="${i}"><div><label>${unit}</label><input data-k="${draft.mode}" type="number" min="0" inputmode="decimal" value="${r[draft.mode] ?? ''}" placeholder="0"></div>
      <div><label>Started at</label><input data-k="start" type="time" value="${esc(r.start || '18:30')}"></div>
      <div><label>EC today</label><input data-k="ec" type="number" step="0.1" min="0" value="${r.ec ?? w.ec}"></div>
      <button class="del" type="button" data-act="delRun" data-i="${i}" aria-label="Remove this run">×</button></div>`).join('') || '<p class="fine">No runs. The pump did not run.</p>'}
    <button class="addrun" type="button" data-act="addRun" data-w="${w.id}">+ Add another run</button></div>`;
}
function draftDay() {
  return { date: draft.date, runs: draft.runs.filter(r => +r[draft.mode] > 0).map(r => ({ well: r.well, [draft.mode]: +r[draft.mode], ec: r.ec === '' ? undefined : +r.ec, start: r.start })) };
}
function paintPreview() {
  const d = draftDay(), el = $('tPrev');
  if (!d.runs.length) { el.innerHTML = `<h3 class="x" style="font-size:24px">Tonight's bill</h3><p style="color:#dbeaf8">Enter how long at least one pump ran and the bill builds here as you type.</p><button class="btn sun wide" disabled type="button">Calculate tonight's bill</button>`; return; }
  const a = S.assessDay(me.farm, d);
  el.innerHTML = `<p style="margin:0;color:#dbeaf8">Salt onto the farm</p><div class="big">${fmt(a.kg)}<span style="font-size:22px"> kg</span></div>
    <p style="color:#dbeaf8;margin:6px 0 14px">${(a.kg / S.SACK_KG).toFixed(1)} sacks of 50 kg</p>
    <div class="row"><span>Water pumped</span><b>${fmt(a.litres)} L</b></div>
    <div class="row"><span>Needed, with flushing</span><b>${fmt(a.needLitres)} L</b></div>
    <div class="row"><span>More than needed</span><b>${a.overPct > 0 ? a.overPct + '%' : 'none'}</b></div>
    <div class="row"><span>Avoidable salt</span><b>${fmt(a.avoidableKg)} kg</b></div>
    <button class="btn sun wide" type="button" data-act="calc">${draft.existed ? 'Update the bill' : "Calculate tonight's bill"} →</button>`;
}
$('content').addEventListener('input', e => {
  const run = e.target.closest('.run');
  if (run && draft) { draft.runs[+run.dataset.i][e.target.dataset.k] = e.target.value; paintPreview(); }
});
$('content').addEventListener('change', e => {
  if (e.target.id === 'tDate' && e.target.value) { draft = null; go('today/' + e.target.value); }
});

/* ================= BILL ================= */
const SACK = (c, i) => `<svg class="sack" style="animation-delay:${i * 18}ms" viewBox="0 0 34 42" aria-hidden="true"><path d="M9 7c2-3 14-3 16 0l-2 3c6 4 9 11 9 18 0 9-7 12-15 12S2 37 2 28c0-7 3-14 9-18z" fill="${c}" stroke="rgba(0,0,0,.25)"/><path d="M11 10h12" stroke="rgba(0,0,0,.35)" stroke-width="1.6" stroke-linecap="round"/></svg>`;
let billDate = null;
function statusPill(day) {
  if (!day.billed) return '<span class="status base">Before bills started</span>';
  if (day.sample) return '<span class="status">Bill sent at 8 pm</span>';
  const s = (me.sent || {})[day.date] || {}, n = me.recipients.filter(r => s[r.id]).length, m = me.recipients.length;
  if (!n) return '<span class="status todo">Ready to send: tap the green WhatsApp button</span>';
  return `<span class="status">Sent to ${n} of ${m} recipient${m === 1 ? '' : 's'}</span>`;
}
function renderBill(arg) {
  const days = dayList(), c = $('content');
  if (!days.length) { c.innerHTML = `<div class="card empty fade"><h2 class="x" style="font-size:40px">No bills yet</h2><p class="fine" style="font-size:16px">Log today's pump runs and your first salt bill appears here.</p><a class="btn" href="#today">Log today</a></div>`; return; }
  billDate = arg && findDay(arg) ? arg : days[days.length - 1].date;
  const idx = days.findIndex(d => d.date === billDate), day = days[idx], f = me.farm;
  const a = S.assessDay(f, day), plan = S.planTomorrow(f, a);
  const need = Math.round(Math.min(a.kg, a.needKg) / S.SACK_KG), extra = Math.round(a.avoidableKg / S.SACK_KG), total = need + extra, showN = Math.min(60, total);
  const size = showN <= 6 ? 96 : showN <= 12 ? 72 : showN <= 24 ? 54 : showN <= 40 ? 42 : 34;
  const steps = plan.steps.map(s => s.type === 'run' ? `Run pump ${esc(s.label)} for <b>${s.minutes} minutes</b>` : s.type === 'evening' ? `After sunset only, from ${esc(s.at)}` : s.type === 'order' ? `Use pump ${esc(s.first)} first, then pump ${esc(s.then)}` : 'Skip the afternoon cycle');
  const warns = [];
  if (a.tooSalty) warns.push('This water is very salty for the yield chosen: more than half of it must go to flushing salt. Ask a farm adviser about a fresher well, blending, or a lower yield target.');
  if (plan.short) warns.push(`The pumps cannot supply the full need within ${f.maxMinutesPerWell} minutes each, so tomorrow's plan uses the most they can give.`);
  c.innerHTML = `<div class="fade">
    <div class="pagehead"><div><h1 class="x">${billDate === todayISO() ? "Tonight's bill" : 'Salt bill'}</h1><p>${niceLong(billDate)}${day.sample ? ' <span class="sample">Sample</span>' : ''}</p></div>
      <div class="billbar"><button class="iconbtn" data-act="prevBill" ${idx === 0 ? 'disabled' : ''} aria-label="Previous day">←</button>
      <select id="billPick" aria-label="Choose a day">${days.slice().reverse().map(d => `<option value="${d.date}" ${d.date === billDate ? 'selected' : ''}>${nice(d.date)}</option>`).join('')}</select>
      <button class="iconbtn" data-act="nextBill" ${idx === days.length - 1 ? 'disabled' : ''} aria-label="Next day">→</button>
      <a class="btn ghost sm" href="#today/${billDate}">Edit this day</a></div></div>
    <div class="billgrid">
      <article class="receipt"><div class="hd"><b>Salt bill</b><span>${esc(f.name)}<br>${esc(billDate)} · ${f.palms} palms</span></div>
        <div class="amount"><span class="n">${fmt(a.kg)}</span><span class="u">kg of salt</span></div>
        ${statusPill(day)}
        <div class="fine">from ${fmt(a.litres)} L of well water, at ${S.gPerL(a.ec).toFixed(1)} g of salt in every litre</div>
        <table class="lines"><tbody>
          <tr><td>Water pumped</td><td>${fmt(a.litres)} L</td></tr>
          <tr><td>Water the palms needed, with flushing</td><td>${fmt(a.needLitres)} L</td></tr>
          <tr><td>More than needed</td><td>${a.overPct > 0 ? a.overPct + '%' : 'none'}</td></tr>
          <tr><td>Avoidable salt</td><td>${fmt(a.avoidableKg)} kg</td></tr>
          <tr class="tot"><td>Tomorrow, if the instruction is followed</td><td>${fmt(plan.kg)} kg</td></tr></tbody></table>
        ${warns.map(w => `<div class="warn">${esc(w)}</div>`).join('')}</article>
      <div class="pile"><h3>${(a.kg / S.SACK_KG).toFixed(1)} sacks</h3>
        <p>${extra > 0 ? `About ${extra} sack${extra === 1 ? '' : 's'} more than the palms needed. At this rate that is ${fmt(a.avoidableKg * 7)} kg of avoidable salt a week.` : 'Within what the palms needed, with flushing water. Well done.'}</p>
        <div class="sacks" style="--s:${size}px" aria-hidden="true">${Array.from({ length: showN }, (_, i) => SACK(i < Math.min(need, showN) ? '#ffffff' : '#f3c42f', i)).join('')}${total > 60 ? `<span style="align-self:center;font-weight:600">+${total - 60}</span>` : ''}</div>
        <div class="pkey"><span><i></i>Needed, with flushing water</span><span><i class="y"></i>Avoidable</span><span>Each sack is 50 kg</span></div></div>
    </div>
    <div class="plan"><div><h3>Tomorrow's instruction</h3><ul>${steps.map(s => `<li>${s}</li>`).join('')}</ul></div>
      <button class="btn" data-act="openWA" type="button">Send tonight's messages</button></div></div>`;
}
$('content').addEventListener('change', e => { if (e.target.id === 'billPick') go('bill/' + e.target.value); });

/* ================= STATS ================= */
function scoreOf(list) {
  const base = list.filter(d => !d.billed), after = list.filter(d => d.billed);
  return { w: S.weekScore(base.concat(after), base.length), base, after };
}
function renderStats() {
  const list = assessAll(), c = $('content');
  if (!list.length) { c.innerHTML = `<div class="card empty fade"><h2 class="x" style="font-size:40px">No data yet</h2><p class="fine">Log a few days and your results appear here.</p><a class="btn" href="#today">Log today</a></div>`; return; }
  const { w, base, after } = scoreOf(list);
  const has = base.length && after.length;
  const avg = (arr, k) => arr.length ? arr.reduce((s, d) => s + d[k], 0) / arr.length : 0;
  const total = list.reduce((s, d) => s + d.kg, 0), best = after.length ? after.reduce((m, d) => d.kg < m.kg ? d : m) : null;
  c.innerHTML = `<div class="fade">
    <div class="pagehead"><div><h1 class="x">Stats</h1><p>${list.length} days logged · ${base.length} before bills, ${after.length} with bills</p></div></div>
    <div class="statsband"><h2 class="x">${has && w.savedPct > 0 ? `Bills cut the<br>salt by ${w.savedPct}%` : 'Your salt,<br>day by day'}</h2>
      <div class="score">
        <div><b>${fmt(w.baselineKgDay)} kg</b><span>Before bills, salt per day</span></div>
        <div><b>${has ? fmt(w.currentKgDay) + ' kg' : '—'}</b><span>With bills, salt per day</span></div>
        <div class="good"><b>${has ? w.savedPct + '%' : '—'}</b><span>Salt saved</span></div>
        <div class="good"><b>${has ? fmt(w.weekSavedKg) + ' kg' : '—'}</b><span>Kept off the soil each week</span></div></div>
      <div class="fig"><svg id="chart" role="img" aria-label="Kilograms of salt per day"></svg></div>
      <p class="fine" style="color:#c9dcf0;margin-top:8px">White: salt the palms needed, with flushing water. Yellow: avoidable salt. Tap a bar to open that day's bill.</p></div>
    <div class="insights">
      <div class="card"><span class="fine">Overwatering, before bills → with bills</span><b>${Math.round(avg(base, 'overPct'))}% → ${after.length ? Math.round(avg(after, 'overPct')) + '%' : '—'}</b><span class="fine">More water than the palms needed, on average</span></div>
      <div class="card"><span class="fine">Salt logged in total</span><b>${fmt(total)} kg</b><span class="fine">${(total / 1000).toFixed(1)} tonnes, about ${fmt(total / S.SACK_KG)} sacks</span></div>
      <div class="card"><span class="fine">Best day with bills</span><b>${best ? fmt(best.kg) + ' kg' : '—'}</b><span class="fine">${best ? nice(best.date) + ', ' + (best.overPct > 0 ? best.overPct + '% over' : 'within the need') : 'No bill days yet'}</span></div></div></div>`;
  drawChart(list.slice(-30));
}
let chartData = [];
function drawChart(list) {
  if (list) chartData = list;
  const svg = $('chart'); if (!svg) return;
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !chartData.length) return;
  const small = W < 520, L = small ? 40 : 56, R = 8, T = 22, B = 30, n = chartData.length;
  const max = Math.max(...chartData.map(d => d.kg)) * 1.12 || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(max))), step = mag * (max / mag > 5 ? 2 : max / mag > 2 ? 1 : 0.5);
  const y = v => T + (H - T - B) * (1 - v / max), bw = (W - L - R) / n;
  let s = '';
  for (let v = 0; v <= max; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.16)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="#c9dcf0">${fmt(v)}</text>`;
  const fb = chartData.findIndex(d => d.billed);
  if (fb > 0) s += `<line x1="${L + bw * fb}" x2="${L + bw * fb}" y1="${T - 10}" y2="${H - B}" stroke="#f3c42f" stroke-dasharray="4 4"/><text x="${L + bw * fb + 8}" y="${T}" font-size="12" font-weight="600" fill="#f3c42f">bills start</text>`;
  chartData.forEach((d, i) => {
    const x = L + i * bw + bw * 0.16, w = bw * 0.68, need = Math.min(d.kg, d.needKg);
    s += `<g data-date="${d.date}" style="cursor:pointer"><rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/><rect x="${x}" y="${y(need)}" width="${w}" height="${Math.max(0, y(0) - y(need))}" fill="#fff" opacity=".88"/>`;
    if (d.kg > need) s += `<rect x="${x}" y="${y(d.kg)}" width="${w}" height="${y(need) - y(d.kg)}" fill="#f3c42f"/>`;
    s += '</g>';
    if (!small || i % 2 === 0) { const dt = new Date(d.date + 'T12:00:00'); s += `<text x="${x + w / 2}" y="${H - B + 18}" text-anchor="middle" font-size="11" fill="#c9dcf0">${dt.getDate()}</text>`; }
  });
  svg.innerHTML = s;
}
new ResizeObserver(() => drawChart()).observe(document.body);
$('content').addEventListener('click', e => { const g = e.target.closest('g[data-date]'); if (g) go('bill/' + g.dataset.date); });

/* ================= HISTORY ================= */
let armDel = null;
function renderHistory() {
  const list = assessAll().reverse(), c = $('content');
  c.innerHTML = `<div class="fade">
    <div class="pagehead"><div><h1 class="x">History</h1><p>Every day you have logged. Open a bill, edit a day or remove it.</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" data-act="csv" type="button">Download as CSV</button><button class="btn ghost sm" data-act="importToggle" type="button">Import a probe log</button><a class="btn sm" href="#today">+ Log a day</a></div></div>
    <div class="card" id="importBox" hidden style="margin-bottom:18px"><h3>Import a probe log</h3><p class="fine">One row per pump run: <code>date,well,minutes,litres,ec,start</code>. Use minutes or litres. Well is ${me.farm.wells.map(w => esc(w.id)).join(', ')}. Imported days replace days with the same date.</p>
      <textarea id="csvIn" rows="5" style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px" placeholder="date,well,minutes,litres,ec,start"></textarea>
      <p class="err" id="csvErr"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="import" type="button">Import</button><button class="btn ghost sm" data-act="csvExample" type="button">Fill an example</button></div></div>
    ${list.length ? `<div class="tablewrap"><table class="hist"><thead><tr><th>Day</th><th>Status</th><th class="n">Water</th><th class="n">Salt</th><th class="n">Over the need</th><th class="n">Avoidable</th><th class="n"></th></tr></thead><tbody>
      ${list.map(d => `<tr><td><b>${nice(d.date)}</b>${d.sample ? ' <span class="sample">Sample</span>' : ''}</td><td><span class="dot ${d.billed ? 'b' : ''}"></span>${!d.billed ? 'Before bills' : d.sample ? 'Bill sent' : ((me.sent || {})[d.date] && Object.keys(me.sent[d.date]).length ? 'Sent' : 'Ready to send')}</td>
        <td class="n">${fmt(d.litres)} L</td><td class="n"><b>${fmt(d.kg)} kg</b></td><td class="n">${d.overPct > 0 ? d.overPct + '%' : 'none'}</td><td class="n">${fmt(d.avoidableKg)} kg</td>
        <td class="n"><div class="act"><a class="btn ghost sm" href="#bill/${d.date}">Bill</a><a class="btn ghost sm" href="#today/${d.date}">Edit</a><button class="btn ghost sm" data-act="delDay" data-date="${d.date}" type="button">${armDel === d.date ? 'Confirm' : 'Remove'}</button></div></td></tr>`).join('')}
      </tbody></table></div>` : `<div class="card empty"><h2 class="x" style="font-size:36px">Nothing logged</h2><p class="fine">Log today's pump runs to start.</p></div>`}</div>`;
}

/* ================= SETTINGS ================= */
function renderSettings() {
  const f = me.farm, c = $('content');
  c.innerHTML = `<div class="fade">
    <div class="pagehead"><div><h1 class="x">Settings</h1><p>Changes save as you type and update every bill.</p></div></div>
    <div class="settings">
      <div class="card" id="setFarm"><h3>Farm</h3>
        <div class="g2"><div><label>Farm name</label><input data-f="name" value="${esc(f.name)}"></div>
        <div><label>Area</label><select data-f="location">${LOCATIONS.map(l => `<option ${l === f.location ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div><label>Date palms</label><input data-f="palms" type="number" min="1" value="${f.palms}"></div>
        <div><label>Irrigation</label><select data-f="method"><option value="bubbler" ${f.method === 'bubbler' ? 'selected' : ''}>Bubbler or basin</option><option value="drip" ${f.method === 'drip' ? 'selected' : ''}>Drip</option></select></div>
        <div><label>Water one palm uses a day (L)</label><input data-f="cropNeedL" type="number" min="1" value="${f.cropNeedL}"></div>
        <div><label>Yield you aim for</label><select data-f="targetYield">${[100, 90, 75].map(v => `<option value="${v}" ${v === f.targetYield ? 'selected' : ''}>${v}%</option>`).join('')}</select></div>
        <div><label>Most minutes a pump may run</label><input data-f="maxMinutesPerWell" type="number" min="10" step="10" value="${f.maxMinutesPerWell}"></div>
        <div><label>Evening start</label><input data-f="eveningStart" type="time" value="${esc(f.eveningStart)}"></div></div></div>
      <div class="card" id="setWells"><h3>Wells</h3><div>${wellsEditor(f.wells)}</div>${f.wells.length < 4 ? '<button class="btn ghost sm" style="margin-top:12px" data-act="addWell" type="button">+ Add a well</button>' : ''}</div>
      <div class="card" id="setRecs"><h3>Message recipients</h3><div>${recEditor(me.recipients)}</div><button class="btn ghost sm" style="margin-top:12px" data-act="addRec" type="button">+ Add a recipient</button></div>
      <div class="card"><h3>Account</h3><p><b>${esc(me.name)}</b><br><span class="fine">${esc(me.email)}</span></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn ghost sm" data-act="resample" type="button">Reload the sample history</button><button class="btn ghost sm" data-act="clearDays" type="button">Clear all logged days</button><button class="btn sm" data-act="signOut" type="button">Sign out</button></div>
        <p class="fine" style="margin-top:14px">Your account and farm data are saved in this browser.</p></div>
    </div></div>`;
}
$('content').addEventListener('input', e => {
  const sf = e.target.closest('#setFarm,#setWells,#setRecs'); if (!sf) return;
  if (sf.id === 'setFarm') readFarmFields(sf);
  if (sf.id === 'setWells') { readWells(sf); const card = e.target.closest('.wellcard'); if (card) sf.querySelector(`[data-gl="${card.dataset.i}"]`).textContent = S.gPerL(me.farm.wells[+card.dataset.i].ec).toFixed(1) + ' g of salt in every litre of this well'; }
  if (sf.id === 'setRecs') readRecs(sf);
  save(); renderShell('settings');
});
$('content').addEventListener('change', e => {
  if (e.target.closest('#setRecs') && e.target.dataset.r === 'role') { readRecs($('setRecs')); const r = me.recipients[+e.target.closest('.reccard').dataset.i]; r.lang = r.role === 'owner' ? 'en' : 'ur'; save(); renderSettings(); }
  else if (e.target.closest('#setFarm')) { readFarmFields($('setFarm')); save(); }
});

/* ---------- one click handler for the app pages ---------- */
let armClear = false;
$('content').addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-mode]'); if (!b) return;
  if (b.dataset.mode) { const m = b.dataset.mode; if (m !== draft.mode) { draft.runs.forEach(r => { const w = me.farm.wells.find(x => x.id === r.well); if (m === 'litres' && r.minutes) r.litres = Math.round(r.minutes * w.flowLpm); if (m === 'minutes' && r.litres) r.minutes = Math.round(r.litres / w.flowLpm); }); draft.mode = m; } renderToday(draft.date); return; }
  const a = b.dataset.act;
  if (a === 'addRun') { const w = me.farm.wells.find(x => x.id === b.dataset.w); draft.runs.push({ well: w.id, minutes: '', litres: '', ec: w.ec, start: '18:30' }); renderToday(draft.date); }
  if (a === 'delRun') { draft.runs.splice(+b.dataset.i, 1); renderToday(draft.date); }
  if (a === 'calc') {
    const d = draftDay(); if (!d.runs.length) return;
    me.days = (me.days || []).filter(x => x.date !== d.date);
    me.days.push({ date: d.date, runs: d.runs, mode: draft.mode, billed: true, sample: false });
    if (me.sent) delete me.sent[d.date];
    save(); const date = d.date; draft = null;
    toast('Bill ready. Send it with the green WhatsApp button.'); go('bill/' + date);
    setTimeout(() => $('fab').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 600, iterations: 2 }), 400);
  }
  const days = dayList(), i = days.findIndex(d => d.date === billDate);
  if (a === 'prevBill' && i > 0) go('bill/' + days[i - 1].date);
  if (a === 'nextBill' && i < days.length - 1) go('bill/' + days[i + 1].date);
  if (a === 'openWA') openDrawer(billDate);
  if (a === 'csv') {
    const csv = S.toCSV(me.farm, assessAll());
    try { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); l.download = 'salt-bill-history.csv'; document.body.appendChild(l); l.click(); l.remove(); toast('History downloaded'); }
    catch { toast('Download blocked by this browser'); }
  }
  if (a === 'importToggle') { const box = $('importBox'); box.hidden = !box.hidden; }
  if (a === 'csvExample') $('csvIn').value = `date,well,minutes,litres,ec,start\n${todayISO()},A,420,,6.4,18:30\n${todayISO()},B,60,,9.6,19:30`;
  if (a === 'import') {
    try {
      const got = S.parseCSV($('csvIn').value); if (!got.length) throw new Error('No rows found under the header.');
      const ids = new Set(me.farm.wells.map(w => w.id)), bad = got.flatMap(d => d.runs).find(r => !ids.has(r.well));
      if (bad) throw new Error(`Well "${bad.well}" is not one of your wells (${[...ids].join(', ')}).`);
      const dates = new Set(got.map(d => d.date));
      me.days = me.days.filter(d => !dates.has(d.date)).concat(got.map(d => ({ date: d.date, runs: d.runs, mode: d.runs.some(r => r.litres != null) ? 'litres' : 'minutes', billed: true, sample: false })));
      save(); toast(`Imported ${got.length} day${got.length === 1 ? '' : 's'}`); renderHistory();
    } catch (err) { $('csvErr').textContent = err.message; }
  }
  if (a === 'delDay') {
    if (armDel !== b.dataset.date) { armDel = b.dataset.date; renderHistory(); setTimeout(() => { if (armDel === b.dataset.date) { armDel = null; if (location.hash === '#history') renderHistory(); } }, 3000); return; }
    me.days = me.days.filter(d => d.date !== armDel); armDel = null; save(); toast('Day removed'); renderHistory();
  }
  if (a === 'addWell') { addWell(); save(); renderSettings(); }
  if (a === 'rmWell') { const id = me.farm.wells[+b.dataset.i].id; me.farm.wells.splice(+b.dataset.i, 1); relabel(); me.days.forEach(d => { d.runs = d.runs.filter(r => r.well !== id); }); save(); renderSettings(); }
  if (a === 'addRec') { me.recipients.push({ id: rid(), name: 'New worker', role: 'worker', phone: '', lang: 'ur' }); save(); renderSettings(); }
  if (a === 'rmRec') { me.recipients.splice(+b.dataset.i, 1); save(); renderSettings(); }
  if (a === 'resample') { me.days = me.days.filter(d => !d.sample).concat(sampleDays(me.farm).filter(s => !me.days.some(d => d.date === s.date && !d.sample))); save(); toast('Sample history reloaded'); }
  if (a === 'clearDays') { if (!armClear) { armClear = true; b.textContent = 'Click again to clear every day'; setTimeout(() => { armClear = false; if (b.isConnected) b.textContent = 'Clear all logged days'; }, 3000); return; } armClear = false; me.days = []; me.sent = {}; save(); toast('All logged days cleared'); renderSettings(); }
  if (a === 'signOut') signOut();
});

/* ================= WHATSAPP DRAWER ================= */
let drawerDate = null;
const waLink = (text, phone) => 'https://wa.me/' + String(phone || '').replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
function messageFor(r, date) {
  const day = findDay(date), a = S.assessDay(me.farm, day), plan = S.planTomorrow(me.farm, a);
  return r.role === 'owner' ? S.ownerBill(me.farm, a, plan, r.lang === 'ar' ? 'ar' : 'en') : S.workerNote(plan, r.lang in S.WORKER ? r.lang : 'en');
}
function latestDate() { const d = dayList(); return d.length ? d[d.length - 1].date : null; }
function unsent(date) { if (!date) return 0; const s = (me.sent || {})[date] || {}; return me.recipients.filter(r => !s[r.id]).length; }
function updateBadge() { if (!me) return; const n = unsent(latestDate()), b = $('fabBadge'); b.hidden = !n; b.textContent = n; }
function openDrawer(date) {
  drawerDate = date && findDay(date) ? date : latestDate();
  renderDrawer(); $('drawer').classList.add('on'); $('drawer').setAttribute('aria-hidden', 'false'); $('scrim').classList.add('on');
  setTimeout(() => $('dClose').focus(), 50);
}
function closeDrawer() { $('drawer').classList.remove('on'); $('drawer').setAttribute('aria-hidden', 'true'); $('scrim').classList.remove('on'); }
function renderDrawer() {
  const body = $('dBody');
  if (!drawerDate) { $('dSub').textContent = 'No bill yet'; body.innerHTML = '<div class="rec">Log today\'s pump runs first. Then the bill and the instruction are ready to send here.</div>'; $('dFoot').textContent = ''; return; }
  const sent = (me.sent || {})[drawerDate] || {};
  $('dSub').textContent = `Bill for ${niceLong(drawerDate)} · ${me.recipients.length} recipient${me.recipients.length === 1 ? '' : 's'}`;
  body.innerHTML = me.recipients.map(r => {
    const text = messageFor(r, drawerDate), lname = r.role === 'owner' ? (r.lang === 'ar' ? 'Arabic' : 'English') : (S.WORKER[r.lang] || S.WORKER.en).name;
    const dir = r.lang === 'ar' || r.lang === 'ur' ? 'rtl' : 'ltr';
    return `<div class="rec"><div class="top"><span class="ava" style="background:${r.role === 'owner' ? 'var(--sun)' : 'var(--sky)'};color:${r.role === 'owner' ? 'var(--ink)' : '#fff'}">${esc((r.name || '?').charAt(0).toUpperCase())}</span>
      <span><b>${esc(r.name || 'Unnamed')}</b><small>${r.role === 'owner' ? 'Owner · the bill' : 'Worker · the instruction'} · ${lname}${r.phone ? ' · +' + esc(r.phone.replace(/\D/g, '')) : ' · no number'}</small></span>
      ${sent[r.id] ? `<span class="sent">✓ Sent ${esc(sent[r.id])}</span>` : ''}</div>
      <div class="msg" dir="${dir}">${esc(text)}</div>
      <div class="acts"><a class="btn wa sm ${sent[r.id] ? 'done' : ''}" href="${waLink(text, r.phone)}" target="_blank" rel="noopener" data-send="${r.id}">${sent[r.id] ? 'Send again' : 'Send on WhatsApp'}</a><button class="btn ghost sm" type="button" data-copy="${r.id}">Copy</button></div></div>`;
  }).join('');
  const n = unsent(drawerDate);
  $('dFoot').textContent = n ? `${n} still to send` : 'Everyone has tonight\'s message';
}
$('fab').addEventListener('click', () => openDrawer(location.hash.startsWith('#bill/') ? location.hash.split('/')[1] : (location.hash === '#bill' ? billDate : null)));
$('dClose').addEventListener('click', closeDrawer);
$('scrim').addEventListener('click', closeDrawer);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
$('dManage').addEventListener('click', () => { closeDrawer(); go('settings'); setTimeout(() => { const r = $('setRecs'); if (r) r.scrollIntoView({ behavior: 'smooth' }); }, 120); });
$('dBody').addEventListener('click', async e => {
  const s = e.target.closest('[data-send]'), c = e.target.closest('[data-copy]');
  if (s) { me.sent = me.sent || {}; me.sent[drawerDate] = me.sent[drawerDate] || {}; me.sent[drawerDate][s.dataset.send] = timeNow(); save(); setTimeout(() => { renderDrawer(); updateBadge(); if (location.hash.startsWith('#bill')) renderBill(billDate); }, 150); }
  if (c) { const r = me.recipients.find(x => x.id === c.dataset.copy); try { await navigator.clipboard.writeText(messageFor(r, drawerDate)); toast('Message copied'); } catch { toast('Copy blocked here. Select the text and copy it.'); } }
});

/* ================= start ================= */
const sess = store.get(K.session, null);
if (sess && users()[sess]) me = users()[sess];
route();
}
