// Seeds — data layer. Pure functions over one plain data object, saved to localStorage.
// Time is stored as whole 15-minute blocks (1 h = 4 blocks).
(function (root) {
  'use strict';

  const KEY = 'seeds.v1';
  const S0 = 'S0';
  const S0_NAME = 'Tham, sân, si';
  const DORMANT_DAYS = 28;
  const NOTE_MAX = 60;
  const NAME_MAX = 40;
  const WHY_MAX = 80;

  // ---------- dates (local calendar days as 'YYYY-MM-DD') ----------
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => fmtDate(new Date());
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return fmtDate(d); };
  const dayIndex = (s) => (parseDate(s).getDay() + 6) % 7; // Monday = 0
  const mondayOf = (s) => addDays(s, -dayIndex(s));
  const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);

  function isoWeek(s) {
    const thu = parseDate(addDays(s, 3 - dayIndex(s)));
    const y = thu.getFullYear();
    const w = 1 + Math.round((thu - parseDate(mondayOf(`${y}-01-04`))) / (7 * 864e5));
    return `${y}-W${pad(w)}`;
  }
  function weekStart(wk) {
    const [y, w] = wk.split('-W').map(Number);
    return addDays(mondayOf(`${y}-01-04`), (w - 1) * 7);
  }

  // ---------- data shape ----------
  function makeS0() {
    return { id: S0, name: S0_NAME, why: 'Time spent acting from greed, anger or delusion', target: 0, created: today(), last: null };
  }
  function fresh() {
    return { v: 1, nextId: 1, seeds: [makeS0()], logs: [], archive: [], lastExport: null };
  }
  function normalize(d) {
    if (!d || typeof d !== 'object') d = fresh();
    d.v = 1;
    d.seeds = Array.isArray(d.seeds) ? d.seeds.filter((s) => s && s.id && s.name) : [];
    d.logs = Array.isArray(d.logs) ? d.logs.filter((l) => l && l.s && l.d && l.b > 0) : [];
    d.archive = Array.isArray(d.archive) ? d.archive.filter((a) => a && a.week && a.seeds) : [];
    d.lastExport = d.lastExport || null;
    // Tham, sân, si must always exist, and always first.
    let s0 = d.seeds.find((s) => s.id === S0);
    if (!s0) s0 = makeS0();
    d.seeds = [s0, ...d.seeds.filter((s) => s.id !== S0)];
    const maxId = d.seeds.reduce((m, s) => Math.max(m, Number(s.id.slice(1)) || 0), 0);
    d.nextId = Math.max(Number(d.nextId) || 1, maxId + 1);
    return d;
  }
  function load(storage) {
    try { return normalize(JSON.parse(storage.getItem(KEY))); } catch (e) { return fresh(); }
  }
  function save(storage, d) { storage.setItem(KEY, JSON.stringify(d)); }

  // ---------- seeds ----------
  const seedById = (d, id) => d.seeds.find((s) => s.id === id);
  const clean = (v, max) => String(v || '').trim().slice(0, max);

  function addSeed(d, { name, why, target }) {
    name = clean(name, NAME_MAX);
    if (!name) throw new Error('A seed needs a name.');
    const seed = { id: `S${d.nextId++}`, name, why: clean(why, WHY_MAX), target: Math.max(0, Math.round(target || 0)), created: today(), last: null };
    d.seeds.push(seed);
    return seed;
  }
  function updateSeed(d, id, { name, why, target }) {
    const s = seedById(d, id);
    if (!s) return;
    if (id !== S0) {
      const n = clean(name, NAME_MAX);
      if (!n) throw new Error('A seed needs a name.');
      s.name = n;
    }
    s.why = clean(why, WHY_MAX);
    s.target = Math.max(0, Math.round(target || 0));
  }
  function deleteSeed(d, id) {
    if (id === S0) throw new Error('Tham, sân, si cannot be deleted.');
    d.seeds = d.seeds.filter((s) => s.id !== id);
    d.logs = d.logs.filter((l) => l.s !== id);
    d.archive.forEach((a) => {
      delete a.seeds[id];
      delete a.names[id];
      a.notes = (a.notes || []).filter((n) => n[0] !== id);
    });
    d.archive = d.archive.filter((a) => Object.keys(a.seeds).length);
  }
  function isDormant(seed, now = today()) {
    if (seed.id === S0) return false;
    return daysBetween(seed.last || seed.created, now) >= DORMANT_DAYS;
  }

  // ---------- watering ----------
  function water(d, { s, date, blocks, note }) {
    const seed = seedById(d, s);
    if (!seed) throw new Error('Unknown seed.');
    blocks = Math.round(blocks);
    if (!(blocks > 0)) throw new Error('Pick an amount.');
    const log = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s, d: date || today(), b: blocks };
    const n = clean(note, NOTE_MAX);
    if (n) log.n = n;
    d.logs.push(log);
    if (!seed.last || log.d > seed.last) seed.last = log.d;
    return log;
  }
  function deleteLog(d, logId) { d.logs = d.logs.filter((l) => l.id !== logId); }

  // Pack every raw log from before the current week into its compact weekly record.
  function packOldWeeks(d, now = today()) {
    const cutoff = mondayOf(now);
    const keep = [];
    d.logs.forEach((l) => {
      if (l.d >= cutoff) { keep.push(l); return; }
      const wk = isoWeek(l.d);
      let rec = d.archive.find((a) => a.week === wk);
      if (!rec) { rec = { week: wk, seeds: {}, names: {}, notes: [] }; d.archive.push(rec); }
      const i = dayIndex(l.d);
      rec.seeds[l.s] = rec.seeds[l.s] || [0, 0, 0, 0, 0, 0, 0];
      rec.seeds[l.s][i] += l.b;
      const seed = seedById(d, l.s);
      rec.names[l.s] = seed ? seed.name : rec.names[l.s] || l.s;
      if (l.n) rec.notes.push([l.s, i, l.n]);
    });
    const packed = d.logs.length - keep.length;
    d.logs = keep;
    d.archive.sort((a, b) => weekStart(a.week) < weekStart(b.week) ? -1 : 1);
    return packed;
  }

  // Delete one seed's history between two dates (inclusive), raw and archived.
  function deletePeriod(d, s, from, to) {
    if (from > to) [from, to] = [to, from];
    const before = JSON.stringify([d.logs, d.archive]);
    d.logs = d.logs.filter((l) => !(l.s === s && l.d >= from && l.d <= to));
    d.archive.forEach((a) => {
      const start = weekStart(a.week);
      const inRange = (i) => { const day = addDays(start, i); return day >= from && day <= to; };
      if (a.seeds[s]) {
        a.seeds[s] = a.seeds[s].map((b, i) => (inRange(i) ? 0 : b));
        if (a.seeds[s].every((b) => b === 0)) { delete a.seeds[s]; delete a.names[s]; }
      }
      a.notes = (a.notes || []).filter((n) => !(n[0] === s && inRange(n[1])));
    });
    d.archive = d.archive.filter((a) => Object.keys(a.seeds).length);
    return before !== JSON.stringify([d.logs, d.archive]);
  }

  // ---------- reading ----------
  // One week, merged from its archive record and any raw logs: { start, days: {seedId: [7]}, notes, logs }
  function weekView(d, wk) {
    const start = weekStart(wk);
    const end = addDays(start, 6);
    const days = {};
    const notes = [];
    const rec = d.archive.find((a) => a.week === wk);
    if (rec) {
      Object.entries(rec.seeds).forEach(([s, arr]) => { days[s] = arr.slice(); });
      (rec.notes || []).forEach((n) => notes.push({ s: n[0], d: addDays(start, n[1]), n: n[2] }));
    }
    const logs = d.logs.filter((l) => l.d >= start && l.d <= end).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
    logs.forEach((l) => {
      days[l.s] = days[l.s] || [0, 0, 0, 0, 0, 0, 0];
      days[l.s][dayIndex(l.d)] += l.b;
    });
    return { week: wk, start, end, days, notes, logs, names: rec ? rec.names : {} };
  }
  const sum = (arr) => (arr || []).reduce((a, b) => a + b, 0);

  function fmtBlocks(b) {
    const m = b * 15, h = Math.floor(m / 60), r = m % 60;
    if (!h) return `${r}m`;
    return r ? `${h}h ${r}m` : `${h}h`;
  }

  // Today's suggested watering per seed with a weekly intention.
  // What is still needed this week (counted up to yesterday) is spread evenly over the days left, today included,
  // so watering today never shrinks today's own suggestion. Rounded to the nearest 15 minutes (at least 15m while
  // anything is still needed); a rounding shortfall moves to the following days, so the week still adds up.
  function todayPlan(d, now = today()) {
    const wk = weekView(d, isoWeek(now));
    const idx = dayIndex(now);
    const daysLeft = 7 - idx;
    return d.seeds
      .filter((s) => s.id !== S0 && s.target > 0 && !isDormant(s, now))
      .map((s) => {
        const arr = wk.days[s.id] || [0, 0, 0, 0, 0, 0, 0];
        const week = sum(arr);
        const before = sum(arr.slice(0, idx));
        const done = arr[idx];
        const need = s.target - before;
        const suggested = need > 0 ? Math.max(1, Math.round(need / daysLeft)) : 0;
        const status = week >= s.target ? 'week' : done >= suggested ? 'today' : 'todo';
        return { id: s.id, name: s.name, target: s.target, week, done, suggested, left: Math.max(0, suggested - done), status };
      });
  }

  // ---------- export / import ----------
  function exportJSON(d) {
    return JSON.stringify({ app: 'Seeds', format: 1, exported: new Date().toISOString(), unit: '15m', data: d });
  }
  function exportCSV(d) {
    // One row per day per seed: date, seed, minutes, notes.
    const rows = new Map();
    const add = (date, s, b, note, name) => {
      const k = `${date}|${s}`;
      const r = rows.get(k) || { date, s, b: 0, notes: [], name };
      r.b += b;
      if (note) r.notes.push(note);
      rows.set(k, r);
    };
    d.archive.forEach((a) => {
      const start = weekStart(a.week);
      Object.entries(a.seeds).forEach(([s, arr]) => arr.forEach((b, i) => { if (b) add(addDays(start, i), s, b, null, a.names[s]); }));
      (a.notes || []).forEach((n) => add(addDays(start, n[1]), n[0], 0, n[2], a.names[n[0]]));
    });
    d.logs.forEach((l) => add(l.d, l.s, l.b, l.n));
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = ['date,seed,minutes,notes'];
    [...rows.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach((r) => {
      const seed = seedById(d, r.s);
      lines.push([r.date, q(seed ? seed.name : r.name || r.s), r.b * 15, q(r.notes.join(' | '))].join(','));
    });
    return lines.join('\n');
  }
  function importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed && parsed.app === 'Seeds' ? parsed.data : parsed;
    if (!data || !Array.isArray(data.seeds) || !Array.isArray(data.logs)) throw new Error('This file is not a Seeds backup.');
    return normalize(data);
  }

  const api = {
    KEY, S0, NOTE_MAX, NAME_MAX, WHY_MAX, DORMANT_DAYS,
    today, addDays, isoWeek, weekStart, mondayOf, dayIndex, daysBetween,
    fresh, normalize, load, save, seedById,
    addSeed, updateSeed, deleteSeed, isDormant,
    water, deleteLog, packOldWeeks, deletePeriod,
    weekView, todayPlan, sum, fmtBlocks, exportJSON, exportCSV, importJSON,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Store = api;
})(this);
