{
const S = window.Salt;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const state = {
  farm: store.get('saltbill.farm.v1', JSON.parse(JSON.stringify(S.DEMO_FARM))),
  src: 'sim', sim: { follow: 70, habit: 2.2, seed: 7 }, csvDays: null, sel: null,
};
let assessed = [], logDays = [];

// ---------- farm form ----------
function fillForm() {
  const f = state.farm;
  $('fName').value = f.name; $('fPalms').value = f.palms; $('fNeed').value = f.cropNeedL;
  $('fMethod').value = f.method; $('fYield').value = String(f.targetYield); $('fMax').value = f.maxMinutesPerWell;
  $('wellsBox').innerHTML = f.wells.map((w, i) => `
    <div class="well g2" data-i="${i}">
      <div><label for="wN${i}">Well ${esc(w.id)}: pump number</label><input id="wN${i}" data-k="label" value="${esc(w.label)}"></div>
      <div><label for="wE${i}">Salinity EC (dS/m)</label><input id="wE${i}" data-k="ec" type="number" step="0.1" min="0" value="${w.ec}"></div>
      <div><label for="wF${i}">Pump flow (L/min) <span class="tag">placeholder</span></label><input id="wF${i}" data-k="flowLpm" type="number" min="0" value="${w.flowLpm}"></div>
      <div><label>&nbsp;</label><span class="fine">${(S.gPerL(w.ec)).toFixed(1)} g of salt in every litre</span></div>
    </div>`).join('');
}
$('farmForm').addEventListener('input', e => {
  const f = state.farm, t = e.target;
  if (t.closest('.well')) {
    const w = f.wells[+t.closest('.well').dataset.i], k = t.dataset.k;
    w[k] = k === 'label' ? (t.value.trim() || w.id) : Math.max(0, +t.value || 0);
  } else {
    f.name = $('fName').value || 'My farm'; f.palms = Math.max(1, +$('fPalms').value || 1);
    f.cropNeedL = Math.max(1, +$('fNeed').value || 1); f.method = $('fMethod').value;
    f.targetYield = +$('fYield').value; f.maxMinutesPerWell = Math.max(10, +$('fMax').value || 10);
  }
  store.set('saltbill.farm.v1', f);
  recompute();
});
$('farmForm').addEventListener('change', e => { if (e.target.closest('.well') && e.target.dataset.k === 'ec') fillForm(); });

// ---------- readings ----------
document.querySelectorAll('[role=tab]').forEach(b => b.addEventListener('click', () => {
  state.src = b.dataset.src;
  document.querySelectorAll('[role=tab]').forEach(x => x.setAttribute('aria-selected', x === b));
  $('srcSim').hidden = state.src !== 'sim'; $('srcCsv').hidden = state.src !== 'csv';
  if (state.src === 'sim' || state.csvDays) { state.sel = null; recompute(); }
}));
const simLabels = () => { $('sFollowV').textContent = state.sim.follow + '%'; $('sHabitV').textContent = state.sim.habit.toFixed(1) + '×'; };
$('sFollow').value = state.sim.follow; $('sHabit').value = state.sim.habit; simLabels();
$('sFollow').addEventListener('input', e => { state.sim.follow = +e.target.value; simLabels(); recompute(); });
$('sHabit').addEventListener('input', e => { state.sim.habit = +e.target.value; simLabels(); recompute(); });
$('reseed').addEventListener('click', () => { state.sim.seed++; state.sel = null; recompute(); });
const SAMPLE = 'date,well,minutes,litres,ec,start\n2026-12-01,A,700,,6.6,13:00\n2026-12-01,B,560,,9.4,06:00\n2026-12-02,A,690,,6.5,13:30\n2026-12-02,B,600,,9.7,06:00\n2026-12-03,A,400,,6.4,18:30\n2026-12-04,A,,47000,6.5,18:45';
$('csvSample').addEventListener('click', () => { $('csvIn').value = SAMPLE; });
$('csvGo').addEventListener('click', () => {
  $('csvErr').textContent = '';
  try {
    const days = S.parseCSV($('csvIn').value);
    if (!days.length) throw new Error('No rows found under the header');
    const ids = new Set(state.farm.wells.map(w => w.id));
    const bad = days.flatMap(d => d.runs).find(r => !ids.has(r.well));
    if (bad) throw new Error(`Well "${bad.well}" is not one of this farm's wells (${[...ids].join(', ')})`);
    state.csvDays = days; state.sel = null; recompute();
  } catch (e) { $('csvErr').textContent = e.message; }
});

// ---------- compute ----------
function recompute() {
  const f = state.farm;
  logDays = state.src === 'csv' && state.csvDays ? state.csvDays.map((d, i) => ({ ...d, billed: i >= 7 }))
    : S.simulate(f, { habit: state.sim.habit, followRate: state.sim.follow / 100, seed: state.sim.seed });
  assessed = logDays.map(d => S.assessDay(f, d));
  if (state.sel == null || state.sel >= assessed.length) state.sel = Math.min(assessed.length - 1, 6);
  renderDays(); renderBill(); renderMessages(); renderWeek();
}

function renderDays() {
  $('days').innerHTML = assessed.map((d, i) => {
    const dt = new Date(d.date + 'T12:00:00');
    const lbl = isNaN(dt) ? esc(d.date) : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `<button type="button" aria-pressed="${i === state.sel}" data-i="${i}" class="${logDays[i].billed ? 'billed' : ''}">${lbl}<small>${fmt(d.kg)} kg</small></button>`;
  }).join('');
}
$('days').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.sel = +b.dataset.i; renderDays(); renderBill(); renderMessages(); renderWeek();
});

function renderBill() {
  const f = state.farm, d = assessed[state.sel], plan = S.planTomorrow(f, d);
  const billed = logDays[state.sel].billed;
  $('billFarm').innerHTML = `${esc(f.name)}<br>${esc(d.date)} · ${f.palms} palms`;
  $('billKg').textContent = fmt(d.kg);
  $('billSub').textContent = `poured onto the farm with ${fmt(d.litres)} L of well water (${S.gPerL(d.ec).toFixed(1)} g in every litre)` + (billed ? '' : ' · baseline day, no bill sent yet');
  const need = Math.round(Math.min(d.kg, d.needKg) / S.SACK_KG), extra = Math.round(d.avoidableKg / S.SACK_KG);
  const shown = Math.min(48, need + extra), needShown = Math.min(need, shown);
  $('billSacks').innerHTML = Array.from({ length: shown }, (_, i) => `<div class="sk${i >= needShown ? ' x' : ''}"></div>`).join('') + (need + extra > 48 ? `<span class="fine">+${need + extra - 48}</span>` : '');
  $('billLines').innerHTML = [
    ['Water pumped', `${fmt(d.litres)} L`],
    ['Water the palms needed, with flushing', `${fmt(d.needLitres)} L`],
    ['More than needed', d.overPct > 0 ? `${d.overPct}%` : 'none'],
    ['Avoidable salt', `${fmt(d.avoidableKg)} kg`],
  ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('') +
    `<tr class="tot"><td>Tomorrow, if the instruction is followed</td><td>${fmt(plan.kg)} kg</td></tr>`;
  const w = [];
  if (d.tooSalty) w.push('This water is very salty for the yield chosen: more than half of it must flush salt. A fresher well, blending, or a lower yield target needs discussing with a farm adviser.');
  if (plan.short) w.push(`The pumps cannot supply the full need within ${f.maxMinutesPerWell} minutes each. The plan uses the most they can give.`);
  $('billWarn').innerHTML = w.map(t => `<div class="warn">${esc(t)}</div>`).join('');
}

// ---------- messages ----------
$('workerLang').innerHTML = Object.entries(S.WORKER).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
$('workerLang').value = store.get('saltbill.workerLang', 'ur');
let currentNote = '';
function renderMessages() {
  const f = state.farm, d = assessed[state.sel], plan = S.planTomorrow(f, d);
  const ol = $('ownerLang').value, wl = $('workerLang').value;
  $('ownerMsg').textContent = S.ownerBill(f, d, plan, ol);
  $('ownerMsg').dir = ol === 'ar' ? 'rtl' : 'ltr';
  currentNote = S.workerNote(plan, wl);
  $('workerMsg').textContent = currentNote;
  $('workerMsg').dir = S.WORKER[wl].dir;
  let h = 0; for (const c of currentNote) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  $('wave').innerHTML = Array.from({ length: 36 }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; return `<i style="height:${20 + (h % 80)}%"></i>`; }).join('');
  $('dur').textContent = `0:${String(Math.min(59, Math.max(6, Math.round(currentNote.split(/\s+/).length / 2.3)))).padStart(2, '0')}`;
}
$('ownerLang').addEventListener('change', renderMessages);
$('workerLang').addEventListener('change', () => { store.set('saltbill.workerLang', $('workerLang').value); renderMessages(); });
$('play').addEventListener('click', () => {
  const wl = $('workerLang').value, code = S.WORKER[wl].speech;
  const note = $('voiceNote');
  try {
    const synth = window.speechSynthesis; if (!synth) throw 0;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(currentNote); u.lang = code; u.rate = 0.9;
    const v = synth.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(code.slice(0, 2)));
    if (v) u.voice = v;
    else note.textContent = `This device has no ${S.WORKER[wl].name} voice, so it may read in another accent. In the real system a native speaker records each phrase once.`;
    synth.speak(u);
  } catch { note.textContent = 'This browser cannot play speech. In the real system the note is a recorded audio file.'; }
});
async function copy(text, okEl) {
  try { await navigator.clipboard.writeText(text); okEl.textContent = 'Copied.'; }
  catch { okEl.textContent = 'Copy is blocked here. Select the text and copy it by hand.'; }
  setTimeout(() => { okEl.textContent = ''; }, 3000);
}
$('copyOwner').addEventListener('click', () => copy($('ownerMsg').textContent, $('copyOwnerOk')));

// ---------- week ----------
function renderWeek() {
  const w = S.weekScore(assessed, 7);
  const has = assessed.length > 7;
  $('score').innerHTML = [
    ['Baseline week, salt per day', `${fmt(w.baselineKgDay)} kg`, ''],
    ['Bill week, salt per day', has ? `${fmt(w.currentKgDay)} kg` : 'not yet', ''],
    ['Salt saved', has ? `${w.savedPct}%` : 'not yet', 'good'],
    ['Salt kept off the soil in a week', has ? `${fmt(w.weekSavedKg)} kg` : 'not yet', 'good'],
  ].map(([l, v, c]) => `<div class="${c}"><b>${v}</b><span>${l}</span></div>`).join('');
  $('weekTitle').textContent = has && w.savedPct > 0
    ? `Bills cut the salt by ${w.savedPct}%: about ${fmt(w.weekSavedKg / S.SACK_KG)} sacks a week`
    : 'Two weeks of salt';
  drawChart();
}
const svg = $('chart');
function drawChart() {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !assessed.length) return;
  const css = getComputedStyle(document.documentElement);
  const col = k => css.getPropertyValue(k).trim() || '#888';
  const ink = col('--ink'), red = col('--red'), mute = col('--mute'), line = col('--line'), green = col('--green');
  const small = W < 520, L = small ? 36 : 50, R = 8, T = 12, B = 34;
  const max = Math.max(...assessed.map(d => d.kg)) * 1.1 || 1;
  const step = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
  const y = v => T + (H - T - B) * (1 - v / max), bw = (W - L - R) / assessed.length;
  let s = '';
  for (let v = 0; v <= max; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${line}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="${mute}">${fmt(v)}</text>`;
  if (assessed.length > 7) s += `<line x1="${L + bw * 7}" x2="${L + bw * 7}" y1="${T}" y2="${H - B}" stroke="${green}" stroke-dasharray="4 4"/><text x="${L + bw * 7 + 6}" y="${T + 12}" font-size="12" fill="${green}">bills start</text>`;
  assessed.forEach((d, i) => {
    const x = L + i * bw + bw * 0.18, w = bw * 0.64, need = Math.min(d.kg, d.needKg);
    s += `<rect x="${x}" y="${y(need)}" width="${w}" height="${y(0) - y(need)}" fill="${ink}" opacity="${i === state.sel ? 1 : .75}"/>`;
    if (d.kg > need) s += `<rect x="${x}" y="${y(d.kg)}" width="${w}" height="${y(need) - y(d.kg)}" fill="${red}" opacity="${i === state.sel ? 1 : .8}"/>`;
    if (!small || i % 2 === 0) s += `<text x="${x + w / 2}" y="${H - B + 16}" text-anchor="middle" font-size="12" fill="${mute}">${i + 1}</text>`;
  });
  s += `<text x="${L}" y="${H - 4}" font-size="12" fill="${mute}">day · dark = salt the palms needed · red = avoidable salt (kg)</text>`;
  svg.innerHTML = s;
}
const ro = new ResizeObserver(drawChart); ro.observe(svg);
$('dlCsv').addEventListener('click', () => {
  const csv = S.toCSV(state.farm, assessed);
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'salt-bill-log.csv';
    document.body.appendChild(a); a.click(); a.remove();
    $('dlOk').textContent = 'Downloaded.';
  } catch { copy(csv, $('dlOk')); }
});

// ---------- feedback ----------
$('fbUnd').innerHTML = [1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="und" value="${n}">${n}</label>`).join('');
$('fbWould').innerHTML = ['Yes', 'Maybe', 'No'].map(n => `<label><input type="radio" name="would" value="${n}">${n}</label>`).join('');
$('fbForm').addEventListener('submit', e => {
  e.preventDefault();
  const pick = n => (document.querySelector(`input[name=${n}]:checked`) || {}).value || '';
  const entry = { when: new Date().toLocaleString('en-GB'), role: $('fbRole').value.trim(), understood: pick('und'),
    wouldChange: pick('would'), voiceLanguage: $('fbLang').value.trim(), problem: $('fbProb').value.trim(),
    dayViewed: assessed[state.sel] && assessed[state.sel].date };
  const all = store.get('saltbill.feedback', []); all.push(entry); store.set('saltbill.feedback', all);
  const text = `Salt Bill tester feedback\nRole: ${entry.role}\nUnderstood (1-5): ${entry.understood}\nWould change watering: ${entry.wouldChange}\nVoice-note language: ${entry.voiceLanguage}\nProblem: ${entry.problem}\nTime: ${entry.when}`;
  copy(text, $('fbOk')).then(() => { $('fbOk').textContent += ' Saved. Please send it to the team.'; });
});

fillForm();
recompute();
}
