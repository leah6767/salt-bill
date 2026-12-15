// The Salt Bill: model engine. Works in the browser (window.Salt) and in Node (require('./salt.js')).
// Every number that is an estimate or a placeholder is named here so it can be changed in one place.
(function (root) {
  'use strict';

  // ---------- constants ----------
  // Salt (g/L) from electrical conductivity (dS/m = mS/cm). 0.64 is the standard FAO factor;
  // saline groundwater is often 0.64-0.7. Calibrated per well against one lab test (calibration field).
  const TDS_FACTOR = 0.64;
  const SACK_KG = 50;

  // Date palm salt tolerance, FAO Irrigation and Drainage Paper 29 (soil saturation extract, dS/m).
  // Target yield -> maximum average root-zone salinity (ECe).
  const PALM_ECE = { 100: 4.0, 90: 6.8, 75: 10.9, 50: 17.9 };
  const PALM_ECE_MAX = 32; // yield falls to zero

  // Placeholders, to confirm with a farm adviser for each farm and season.
  const DEFAULTS = {
    cropNeedL: 120,       // litres per palm per day the palm actually uses (season dependent)
    targetYield: 90,      // % of full yield the owner aims for
    method: 'bubbler',    // 'bubbler' (or flood) | 'drip'
    maxMinutesPerWell: 600,
    eveningStart: '18:00',
  };

  // ---------- core maths ----------
  const gPerL = (ec, factor = TDS_FACTOR) => Math.max(0, ec) * factor;
  const saltKg = (litres, ec, factor = TDS_FACTOR) => (Math.max(0, litres) * gPerL(ec, factor)) / 1000;

  // Leaching requirement: the share of water that must drain below the roots to carry salt away.
  // Surface / bubbler: LR = ECw / (5 ECe - ECw).  Drip (high frequency): LR = ECw / (2 max ECe).  (FAO 29)
  function leachingFraction(ecw, method = DEFAULTS.method, targetYield = DEFAULTS.targetYield) {
    if (ecw <= 0) return 0;
    if (method === 'drip') return Math.min(0.95, ecw / (2 * PALM_ECE_MAX));
    const ece = PALM_ECE[targetYield] ?? PALM_ECE[90];
    const den = 5 * ece - ecw;
    return den <= 0 ? 0.95 : Math.min(0.95, ecw / den);
  }

  // Litres per palm per day the palm needs, including the flushing water.
  function needPerPalm(ecw, farm) {
    const lr = leachingFraction(ecw, farm.method, farm.targetYield);
    return { lr, litres: farm.cropNeedL / (1 - lr), tooSalty: lr >= 0.5 };
  }

  const blendEC = parts => {
    const L = parts.reduce((a, p) => a + p.litres, 0);
    return L ? parts.reduce((a, p) => a + p.litres * p.ec, 0) / L : 0;
  };

  // ---------- one day ----------
  // day = { date, runs: [{ well, minutes?, litres?, ec?, start? }] }
  // A run may give litres (flow sensor) or minutes (runtime logger x pump flow). ec overrides the well's EC (probe).
  function assessDay(farm, day) {
    const wells = Object.fromEntries(farm.wells.map(w => [w.id, w]));
    const parts = (day.runs || []).filter(r => wells[r.well]).map(r => {
      const w = wells[r.well];
      const litres = r.litres != null ? +r.litres : (+r.minutes || 0) * w.flowLpm;
      const ec = r.ec != null ? +r.ec : w.ec;
      return { well: w.id, litres, ec, kg: saltKg(litres, ec, w.factor || TDS_FACTOR), start: r.start || null };
    });
    const litres = parts.reduce((a, p) => a + p.litres, 0);
    const kg = parts.reduce((a, p) => a + p.kg, 0);
    const ec = blendEC(parts) || Math.min(...farm.wells.map(w => w.ec));
    const need = needPerPalm(ec, farm);
    const needLitres = farm.palms * need.litres;
    const overL = Math.max(0, litres - needLitres);
    const overPct = needLitres ? Math.round((litres - needLitres) / needLitres * 100) : 0;
    const avoidableKg = saltKg(overL, ec);
    const afternoon = parts.some(p => p.start && hourOf(p.start) >= 11 && hourOf(p.start) < 16);
    return {
      date: day.date, parts, litres, kg, ec, sacks: kg / SACK_KG,
      needLitres, needKg: saltKg(needLitres, ec), overPct, avoidableKg,
      leaching: need.lr, tooSalty: need.tooSalty, afternoon,
    };
  }
  const hourOf = t => +String(t).split(':')[0];

  // ---------- tomorrow's plan ----------
  // Meet the need from the freshest wells first; recompute the need for the blend (it depends on EC).
  function planTomorrow(farm, today) {
    const wells = [...farm.wells].filter(w => w.flowLpm > 0).sort((a, b) => a.ec - b.ec);
    if (!wells.length) return { runs: [], litres: 0, kg: 0, steps: [] };
    let target = farm.palms * needPerPalm(wells[0].ec, farm).litres;
    let runs = [];
    for (let i = 0; i < 4; i++) {
      runs = []; let left = target;
      for (const w of wells) {
        if (left <= 0) break;
        const minutes = Math.min(farm.maxMinutesPerWell, Math.ceil(left / w.flowLpm / 5) * 5);
        runs.push({ well: w.id, label: w.label, minutes, litres: minutes * w.flowLpm, ec: w.ec });
        left -= minutes * w.flowLpm;
      }
      const ec = blendEC(runs);
      const next = farm.palms * needPerPalm(ec, farm).litres;
      if (Math.abs(next - target) < 1) break;
      target = next;
    }
    const litres = runs.reduce((a, r) => a + r.litres, 0);
    const kg = runs.reduce((a, r) => a + saltKg(r.litres, r.ec), 0);
    const steps = runs.map(r => ({ type: 'run', label: r.label, minutes: r.minutes }));
    steps.push({ type: 'evening', at: farm.eveningStart });
    if (runs.length > 1) steps.push({ type: 'order', first: runs[0].label, then: runs[1].label });
    if (today && today.afternoon) steps.push({ type: 'skipAfternoon' });
    const short = litres + 1 < target;
    return { runs, litres, kg, target, short, steps };
  }

  // ---------- messages ----------
  const fmt = n => Math.round(n).toLocaleString('en-US');
  function ownerBill(farm, d, plan, lang = 'en') {
    const avoid = fmt(d.avoidableKg), kg = fmt(d.kg), pct = d.overPct;
    if (lang === 'ar') {
      return [
        `🧂 فاتورة الملح · ${d.date}`,
        `${kg} كغ من الملح على ${farm.palms} نخلة اليوم (${(d.sacks).toFixed(1)} كيس 50 كغ).`,
        pct > 0 ? `استخدمتم ماء أكثر من الحاجة بنسبة ${pct}%. ${avoid} كغ من الملح كان يمكن تجنبها.` : `الماء ضمن حاجة النخيل اليوم. أحسنتم.`,
        `تعليمات الغد أُرسلت للعامل: ${plan.runs.map(r => `مضخة ${r.label} ${r.minutes} دقيقة`).join('، ')}، بعد المغرب فقط.`,
        `إذا اتُّبعت: حوالي ${fmt(plan.kg)} كغ غدًا.`,
      ].join('\n');
    }
    return [
      `🧂 Salt bill · ${d.date}`,
      `${kg} kg of salt onto your ${farm.palms} palms today (${d.sacks.toFixed(1)} sacks of 50 kg).`,
      pct > 0 ? `That's ${pct}% more water than they needed. ${avoid} kg of that salt was avoidable.` : `Water was within what the palms needed today. Well done.`,
      `Tomorrow's instruction has gone to your worker: ${plan.runs.map(r => `pump ${r.label} for ${r.minutes} min`).join(', ')}, after sunset only.`,
      `If he follows it: about ${fmt(plan.kg)} kg tomorrow.`,
    ].join('\n');
  }

  // Worker voice-note scripts. Non-English lines are DRAFT translations: a native speaker checks each one.
  const WORKER = {
    en: { name: 'English', speech: 'en-GB', dir: 'ltr',
      run: (l, m) => `Tomorrow, run pump ${l} for ${m} minutes.`, evening: t => `Only after sunset, from ${t}.`,
      order: (a, b) => `Use pump ${a} first, then pump ${b}.`, skip: () => `Do not run the afternoon cycle.`, thanks: () => `Thank you!` },
    ur: { name: 'Urdu', speech: 'ur-PK', dir: 'rtl',
      run: (l, m) => `کل پمپ ${l} کو ${m} منٹ چلائیں۔`, evening: t => `صرف سورج ڈوبنے کے بعد، ${t} سے۔`,
      order: (a, b) => `پہلے پمپ ${a}، پھر پمپ ${b}۔`, skip: () => `دوپہر کا پانی نہ چلائیں۔`, thanks: () => `شکریہ!` },
    hi: { name: 'Hindi', speech: 'hi-IN', dir: 'ltr',
      run: (l, m) => `कल पंप ${l} को ${m} मिनट चलाएँ।`, evening: t => `सिर्फ़ सूरज ढलने के बाद, ${t} से।`,
      order: (a, b) => `पहले पंप ${a}, फिर पंप ${b}।`, skip: () => `दोपहर वाला पानी मत चलाएँ।`, thanks: () => `धन्यवाद!` },
    bn: { name: 'Bengali', speech: 'bn-IN', dir: 'ltr',
      run: (l, m) => `আগামীকাল পাম্প ${l} ${m} মিনিট চালান।`, evening: t => `শুধু সূর্য ডোবার পরে, ${t} থেকে।`,
      order: (a, b) => `আগে পাম্প ${a}, তারপর পাম্প ${b}।`, skip: () => `দুপুরে পানি দেবেন না।`, thanks: () => `ধন্যবাদ!` },
    ml: { name: 'Malayalam', speech: 'ml-IN', dir: 'ltr',
      run: (l, m) => `നാളെ പമ്പ് ${l} ${m} മിനിറ്റ് പ്രവർത്തിപ്പിക്കുക.`, evening: t => `സൂര്യൻ അസ്തമിച്ച ശേഷം മാത്രം, ${t} മുതൽ.`,
      order: (a, b) => `ആദ്യം പമ്പ് ${a}, പിന്നെ പമ്പ് ${b}.`, skip: () => `ഉച്ചയ്ക്ക് വെള്ളം കൊടുക്കരുത്.`, thanks: () => `നന്ദി!` },
    ar: { name: 'Arabic', speech: 'ar-AE', dir: 'rtl',
      run: (l, m) => `غدًا شغّل المضخة ${l} لمدة ${m} دقيقة.`, evening: t => `بعد غروب الشمس فقط، من الساعة ${t}.`,
      order: (a, b) => `استخدم المضخة ${a} أولًا، ثم المضخة ${b}.`, skip: () => `لا تشغّل دورة الظهر.`, thanks: () => `شكرًا!` },
  };
  function workerNote(plan, lang = 'en') {
    const L = WORKER[lang] || WORKER.en;
    const lines = plan.steps.map(s =>
      s.type === 'run' ? L.run(s.label, s.minutes) :
      s.type === 'evening' ? L.evening(s.at) :
      s.type === 'order' ? L.order(s.first, s.then) :
      s.type === 'skipAfternoon' ? L.skip() : '');
    lines.push(L.thanks());
    return lines.filter(Boolean).join(' ');
  }

  // ---------- weeks ----------
  function weekScore(assessed, baselineDays = 7) {
    const base = assessed.slice(0, baselineDays), after = assessed.slice(baselineDays);
    const avg = a => a.length ? a.reduce((s, d) => s + d.kg, 0) / a.length : 0;
    const b = avg(base), c = avg(after);
    return { baselineKgDay: b, currentKgDay: c, savedKgDay: Math.max(0, b - c),
      savedPct: b && after.length ? Math.round((b - c) / b * 100) : 0, weekSavedKg: Math.max(0, b - c) * 7 };
  }

  // ---------- simulation (no farm data yet) ----------
  function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // Week 1: baseline habits (overwatering x habit). Week 2: bills sent; the worker follows the plan on a share of days.
  function simulate(farm, { days = 14, baselineDays = 7, habit = 2.2, followRate = 0.7, seed = 7, start = '2026-12-01' } = {}) {
    const R = rng(seed); const out = [];
    const plan = planTomorrow(farm);
    for (let i = 0; i < days; i++) {
      const date = addDays(start, i);
      const billed = i >= baselineDays;
      const followed = billed && R() < followRate;
      const runs = farm.wells.map((w, k) => {
        const planned = plan.runs.find(r => r.well === w.id);
        const habitual = (plan.target * habit / farm.wells.length) / w.flowLpm;
        const minutes = followed ? (planned ? planned.minutes : 0) * (0.92 + R() * 0.16) : habitual * (0.85 + R() * 0.3);
        return { well: w.id, minutes: Math.round(minutes), ec: +(w.ec * (0.97 + R() * 0.06)).toFixed(2),
          start: followed ? '18:30' : (k === 0 ? '13:00' : '06:00') };
      }).filter(r => r.minutes > 0);
      out.push({ date, runs, billed, followed });
    }
    return out;
  }
  function addDays(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

  // ---------- probe log CSV ----------
  // Header: date,well,minutes,litres,ec,start (minutes OR litres; ec and start optional). One row per pump run.
  function parseCSV(text) {
    const lines = String(text).trim().split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return [];
    const head = lines[0].split(',').map(h => h.trim().toLowerCase());
    const col = k => head.indexOf(k);
    if (col('date') < 0 || col('well') < 0) throw new Error('CSV needs at least the columns date and well');
    const byDate = new Map();
    for (const line of lines.slice(1)) {
      const c = line.split(',').map(s => s.trim());
      const num = k => col(k) >= 0 && c[col(k)] !== '' && c[col(k)] != null ? +c[col(k)] : null;
      const run = { well: c[col('well')], minutes: num('minutes'), litres: num('litres'), ec: num('ec'), start: col('start') >= 0 ? c[col('start')] || null : null };
      if (run.minutes == null) delete run.minutes; if (run.litres == null) delete run.litres; if (run.ec == null) delete run.ec;
      const d = c[col('date')];
      if (!byDate.has(d)) byDate.set(d, { date: d, runs: [] });
      byDate.get(d).runs.push(run);
    }
    return [...byDate.values()].sort((a, b) => a.date < b.date ? -1 : 1);
  }
  function toCSV(farm, assessed) {
    const rows = [['date', 'litres', 'blended_ec_dS_m', 'salt_kg', 'needed_litres', 'over_pct', 'avoidable_salt_kg']];
    assessed.forEach(d => rows.push([d.date, Math.round(d.litres), d.ec.toFixed(2), d.kg.toFixed(1), Math.round(d.needLitres), d.overPct, d.avoidableKg.toFixed(1)]));
    return rows.map(r => r.join(',')).join('\n');
  }

  const DEMO_FARM = {
    name: 'Demo farm, Liwa', palms: 300, cropNeedL: DEFAULTS.cropNeedL, targetYield: DEFAULTS.targetYield,
    method: DEFAULTS.method, maxMinutesPerWell: DEFAULTS.maxMinutesPerWell, eveningStart: DEFAULTS.eveningStart,
    wells: [
      { id: 'A', label: '1', name: 'Well A', ec: 6.5, flowLpm: 120 },
      { id: 'B', label: '2', name: 'Well B', ec: 9.5, flowLpm: 150 },
    ],
  };

  const api = { TDS_FACTOR, SACK_KG, PALM_ECE, PALM_ECE_MAX, DEFAULTS, DEMO_FARM, WORKER,
    gPerL, saltKg, leachingFraction, needPerPalm, blendEC, assessDay, planTomorrow, ownerBill, workerNote,
    weekScore, simulate, parseCSV, toCSV, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Salt = api;
})(typeof self !== 'undefined' ? self : this);
