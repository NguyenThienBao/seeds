// Seeds — UI. Vanilla JS, renders one tab at a time into #view.
(function () {
  'use strict';
  const S = window.Store;
  const LS = window.localStorage;

  let data = S.load(LS);
  S.packOldWeeks(data);
  persist();

  const TABS = ['water', 'week', 'seeds', 'backup'];
  let tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'water';
  let weekCursor = S.isoWeek(S.today());
  let sheetOpen = false;

  const AMOUNTS = [[1, '15m'], [2, '30m'], [3, '45m'], [4, '1h'], [6, '1.5h'], [8, '2h'], [12, '3h'], [16, '4h']];
  const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const shortDate = (s) => toDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const dayName = (s) => toDate(s).toLocaleDateString(undefined, { weekday: 'short' });

  function persist() {
    try { S.save(LS, data); } catch (e) { toast('Could not save. Phone storage may be full.'); }
  }
  function snapshot() { return JSON.stringify(data); }
  function restore(snap) { data = S.normalize(JSON.parse(snap)); persist(); render(); }

  function seedName(id, fallbackNames) {
    const s = S.seedById(data, id);
    return s ? s.name : (fallbackNames && fallbackNames[id]) || 'Deleted seed';
  }
  function mindfulOf(days) {
    return Object.entries(days).reduce((t, [id, arr]) => (id === S.S0 ? t : t + S.sum(arr)), 0);
  }
  function hoursToBlocks(v) { const h = parseFloat(v); return h > 0 ? Math.round(h * 4) : 0; }
  function blocksToHours(b) { return b ? String(b / 4) : ''; }

  // ---------- render ----------
  function render() {
    $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const v = $('#view');
    ({ water: renderWater, week: renderWeek, seeds: renderSeeds, backup: renderBackup })[tab](v);
  }

  function backupBanner() {
    const hasData = data.logs.length || data.archive.length;
    if (!hasData) return '';
    const age = data.lastExport ? S.daysBetween(data.lastExport, S.today()) : null;
    if (age !== null && age < 7) return '';
    const msg = age === null ? 'Your data has never been backed up.' : `Last backup was ${age} days ago.`;
    return `<div class="banner"><span>${msg}</span><button class="link" data-goto="backup">Back up</button></div>`;
  }

  function renderWater(v) {
    const now = S.today();
    const wk = S.weekView(data, S.isoWeek(now));
    const growing = data.seeds.filter((s) => !S.isDormant(s, now));
    let html = `<div class="motto"><p>Love is care, responsibility, respect and understanding.</p>
      <p>Love is already here, in the water, the air, the plants. Just breathe. You are the lover and the beloved.</p></div>`;
    html += backupBanner();
    html += `<section class="strip">
      <div><span class="k">Mindful this week</span><b>${S.fmtBlocks(mindfulOf(wk.days))}</b></div>
      <div class="poison"><span class="k">Tham, sân, si</span><b>${S.fmtBlocks(S.sum(wk.days[S.S0]))}</b></div>
    </section>`;
    html += todayCard(now, growing.length > 1);
    html += '<div class="grid">';
    growing.forEach((s) => {
      const b = S.sum(wk.days[s.id]);
      const pct = s.target ? Math.min(100, (b / s.target) * 100) : 0;
      html += `<button class="card${s.id === S.S0 ? ' s0' : ''}" data-water="${s.id}">
        <span class="name">${esc(s.name)}</span>
        <span class="amt">${S.fmtBlocks(b)}${s.target ? ` <small>/ ${S.fmtBlocks(s.target)}</small>` : ''}</span>
        ${s.target ? `<span class="bar"><i style="width:${pct}%"></i></span>` : ''}
      </button>`;
    });
    html += '</div>';
    if (growing.length === 1) {
      html += `<div class="empty"><p>Plant the things you love, then water them with your time.</p>
        <button class="btn primary" data-plant>Plant a seed</button></div>`;
    }
    v.innerHTML = html;
  }

  // "Today" card: how much each seed with a weekly intention needs today to stay on pace.
  function todayCard(now, hasSeeds) {
    const plan = S.todayPlan(data, now);
    if (!plan.length) {
      return hasSeeds ? '<p class="muted small hint">Give a seed a weekly intention to see how much to water it each day.</p>' : '';
    }
    const order = { todo: 0, today: 1, week: 2 };
    plan.sort((a, b) => order[a.status] - order[b.status]);
    const daysLeft = 7 - S.dayIndex(now);
    const open = plan.filter((p) => p.status === 'todo').length;
    let html = `<section class="today">
      <div class="today-head"><b>Today</b><span class="muted small">${open ? `${open} to water` : 'all watered'} · ${daysLeft === 1 ? 'last day of the week' : `${daysLeft} days left this week`}</span></div>`;
    plan.forEach((p) => {
      const value = p.status === 'week' ? '<span class="ok">✓ week done</span>'
        : p.status === 'today' ? '<span class="ok">✓ done today</span>'
        : `${S.fmtBlocks(p.left)} left <small>of ${S.fmtBlocks(p.suggested)}</small>`;
      const pct = p.status === 'todo' ? Math.min(100, (p.done / p.suggested) * 100) : 100;
      html += `<button class="trow st-${p.status}" data-water="${p.id}">
        <span class="tname">${esc(p.name)}</span><span class="tval">${value}</span>
        <span class="bar"><i style="width:${pct}%"></i></span>
      </button>`;
    });
    return `${html}</section>`;
  }

  function renderWeek(v) {
    const cur = S.isoWeek(S.today());
    const wk = S.weekView(data, weekCursor);
    const label = weekCursor === cur ? 'This week' : `${shortDate(wk.start)} – ${shortDate(wk.end)}`;
    const ids = [
      ...data.seeds.filter((s) => wk.days[s.id] || (s.target && !S.isDormant(s))).map((s) => s.id),
      ...Object.keys(wk.days).filter((id) => !S.seedById(data, id)),
    ];
    let html = `<div class="weeknav">
      <button class="icon" data-wk="-1" aria-label="Previous week">‹</button>
      <div><b>${label}</b><small>${wk.week}</small></div>
      <button class="icon" data-wk="1" aria-label="Next week" ${weekCursor === cur ? 'disabled' : ''}>›</button>
    </div>
    ${weekCursor === cur ? '' : '<button class="btn wide weeknow" data-wk="now">Back to current week</button>'}
    <section class="strip">
      <div><span class="k">Mindful</span><b>${S.fmtBlocks(mindfulOf(wk.days))}</b></div>
      <div class="poison"><span class="k">Tham, sân, si</span><b>${S.fmtBlocks(S.sum(wk.days[S.S0]))}</b></div>
    </section>`;
    if (!ids.length) {
      html += '<p class="muted center">No watering this week.</p>';
    } else {
      html += `<div class="rows"><div class="row head"><span></span><span class="days">${DAY_LETTERS.map((d) => `<i>${d}</i>`).join('')}</span></div>`;
      ids.forEach((id) => {
        const arr = wk.days[id] || [0, 0, 0, 0, 0, 0, 0];
        const s = S.seedById(data, id);
        const total = S.sum(arr);
        const target = s && s.target;
        html += `<div class="row${id === S.S0 ? ' s0' : ''}">
          <span class="label"><b>${esc(seedName(id, wk.names))}</b>
            <small>${S.fmtBlocks(total)}${target ? ` of ${S.fmtBlocks(target)}` : ''}</small>
            ${target ? `<span class="bar"><i style="width:${Math.min(100, (total / target) * 100)}%"></i></span>` : ''}
          </span>
          <span class="days">${arr.map((b) => `<i class="l${Math.min(4, Math.ceil(b / 2))}" title="${S.fmtBlocks(b)}"></i>`).join('')}</span>
        </div>`;
      });
      html += '</div>';
    }
    const items = [
      ...wk.logs.map((l) => ({ d: l.d, s: l.s, b: l.b, n: l.n, id: l.id })),
      ...wk.notes.map((n) => ({ d: n.d, s: n.s, n: n.n })),
    ].sort((a, b) => (a.d < b.d ? 1 : -1));
    if (items.length) {
      html += '<h3>Log</h3><ul class="log">';
      items.forEach((it) => {
        html += `<li><div><b>${esc(seedName(it.s, wk.names))}</b>${it.b ? ` · ${S.fmtBlocks(it.b)}` : ''} <span class="muted">${dayName(it.d)} ${shortDate(it.d)}</span>
          ${it.n ? `<p>${esc(it.n)}</p>` : ''}</div>
          ${it.id ? `<button class="x" data-dellog="${it.id}" aria-label="Delete this entry">×</button>` : ''}</li>`;
      });
      html += '</ul>';
      if (wk.notes.length || (!wk.logs.length && Object.keys(wk.days).length)) {
        html += '<p class="muted small">Past weeks are packed into a compact archive. Their entries can no longer be edited one by one.</p>';
      }
    }
    v.innerHTML = html;
  }

  function seedRow(s, now) {
    const verb = s.id === S.S0 ? 'logged' : 'watered';
    const last = s.last ? (S.daysBetween(s.last, now) === 0 ? `${verb} today` : `${verb} ${S.daysBetween(s.last, now)}d ago`) : `not ${verb} yet`;
    return `<button class="item${s.id === S.S0 ? ' s0' : ''}" data-edit="${s.id}">
      <span><b>${esc(s.name)}</b>${s.why ? `<small>${esc(s.why)}</small>` : ''}</span>
      <span class="meta">${s.target ? `${S.fmtBlocks(s.target)}/wk<br>` : ''}${last}</span>
    </button>`;
  }

  function renderSeeds(v) {
    const now = S.today();
    const growing = data.seeds.filter((s) => !S.isDormant(s, now));
    const dormant = data.seeds.filter((s) => S.isDormant(s, now));
    let html = '<button class="btn primary wide" data-plant>+ Plant a seed</button><div class="list">';
    growing.forEach((s) => { html += seedRow(s, now); });
    html += '</div>';
    if (dormant.length) {
      html += `<h3>Dormant <small class="muted">— not watered for ${S.DORMANT_DAYS / 7} weeks</small></h3><div class="list dormant">`;
      dormant.forEach((s) => { html += seedRow(s, now); });
      html += '</div>';
    }
    v.innerHTML = html;
  }

  function renderBackup(v) {
    const last = data.lastExport ? `${shortDate(data.lastExport)} (${S.daysBetween(data.lastExport, S.today())} days ago)` : 'never';
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.json', { type: 'application/json' })] }));
    v.innerHTML = `
      <p>All your data lives only on this phone. Export a backup regularly and keep it somewhere safe, such as Google Drive.</p>
      <dl class="stats">
        <div><dt>Seeds</dt><dd>${data.seeds.length}</dd></div>
        <div><dt>Entries this week</dt><dd>${data.logs.length}</dd></div>
        <div><dt>Archived weeks</dt><dd>${data.archive.length}</dd></div>
        <div><dt>Last backup</dt><dd>${last}</dd></div>
      </dl>
      <h3>Export</h3>
      ${canShare ? '<button class="btn primary wide" data-export="share">Share backup (Drive, Zalo, email…)</button>' : ''}
      <button class="btn wide${canShare ? '' : ' primary'}" data-export="json">Download backup (.json)</button>
      <button class="btn wide" data-export="csv">Download as spreadsheet (.csv)</button>
      <p class="muted small">The backup file holds everything and can be restored below. The spreadsheet has one row per seed per day, for reading in Excel or Google Sheets.</p>
      <h3>Restore</h3>
      <label class="btn wide">Restore from backup file<input type="file" id="restore" accept=".json,application/json" hidden></label>
      <p class="muted small">Restoring replaces all data on this phone with the backup.</p>
      <p class="muted small" id="persist"></p>`;
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then((p) => {
        const el = $('#persist');
        if (el) el.textContent = p ? 'Storage is protected: the phone will not clear it to free space.' : 'Tip: install the app to your home screen so the phone keeps its storage.';
      });
    }
    $('#restore').onchange = onRestore;
  }

  // ---------- sheets ----------
  function openSheet(html) {
    $('#sheet .panel').innerHTML = `<button class="icon close" data-close aria-label="Close">×</button>${html}`;
    $('#sheet').classList.add('open');
    if (!sheetOpen) { history.pushState({ sheet: true }, ''); sheetOpen = true; }
  }
  function closeSheet() {
    if (!sheetOpen) return;
    sheetOpen = false;
    $('#sheet').classList.remove('open');
    if (history.state && history.state.sheet) history.back();
  }
  window.addEventListener('popstate', () => {
    if (sheetOpen) { sheetOpen = false; $('#sheet').classList.remove('open'); }
  });

  function openWater(id) {
    const s = S.seedById(data, id);
    if (!s) return;
    let blocks = 0;
    const now = S.today();
    openSheet(`<h2>${esc(s.name)}</h2>${s.why ? `<p class="why">${esc(s.why)}</p>` : ''}
      <div class="chips">${AMOUNTS.map(([b, l]) => `<button class="chip" data-b="${b}">${l}</button>`).join('')}</div>
      <label class="field"><span>Date</span><input type="date" id="w-date" value="${now}" max="${now}"></label>
      <label class="field"><span>Note <em id="w-count">0/${S.NOTE_MAX}</em></span>
        <input id="w-note" maxlength="${S.NOTE_MAX}" placeholder="Optional" autocomplete="off"></label>
      <button class="btn primary wide" id="w-save" disabled>Pick an amount</button>`);
    $$('#sheet .chip').forEach((c) => {
      c.onclick = () => {
        blocks = Number(c.dataset.b);
        $$('#sheet .chip').forEach((x) => x.classList.toggle('on', x === c));
        const btn = $('#w-save');
        btn.disabled = false;
        btn.textContent = `${id === S.S0 ? "Log" : "Water"} ${c.textContent}`;
      };
    });
    $('#w-note').oninput = (e) => { $('#w-count').textContent = `${e.target.value.length}/${S.NOTE_MAX}`; };
    $('#w-save').onclick = () => {
      const snap = snapshot();
      const wasDormant = S.isDormant(s);
      S.water(data, { s: id, date: $('#w-date').value || now, blocks, note: $('#w-note').value });
      S.packOldWeeks(data);
      persist();
      closeSheet();
      render();
      toast(`${s.name} +${S.fmtBlocks(blocks)}${wasDormant ? ' · awake again' : ''}`, () => restore(snap));
    };
  }

  function openSeedForm(id) {
    const s = id ? S.seedById(data, id) : null;
    const isS0 = id === S.S0;
    const now = S.today();
    let html = `<h2>${s ? (isS0 ? esc(s.name) : 'Edit seed') : 'Plant a seed'}</h2>`;
    if (isS0) {
      html += `<p class="why">A permanent seed. Log time here when you notice yourself acting from greed, anger or delusion.</p>
        <button class="btn primary wide" data-water="${S.S0}">Log time</button>`;
    } else {
      html += `<label class="field"><span>Name</span><input id="f-name" maxlength="${S.NAME_MAX}" value="${s ? esc(s.name) : ''}" placeholder="Guitar, Family, Football…"></label>
        <label class="field"><span>Why I love it</span><input id="f-why" maxlength="${S.WHY_MAX}" value="${s ? esc(s.why) : ''}" placeholder="Optional"></label>
        <label class="field"><span>Water per week (hours)</span><input id="f-target" type="number" inputmode="decimal" min="0" step="0.25" value="${s ? blocksToHours(s.target) : ''}" placeholder="Optional"></label>
        <button class="btn primary wide" id="f-save">${s ? 'Save' : 'Plant'}</button>`;
    }
    if (s) {
      if (S.isDormant(s, now)) html += `<button class="btn wide" data-water="${s.id}">Water it (wakes it up)</button>`;
      html += `<h3>Delete history for a period</h3>
        <div class="two"><label class="field"><span>From</span><input type="date" id="p-from" value="${S.mondayOf(now)}"></label>
        <label class="field"><span>To</span><input type="date" id="p-to" value="${now}"></label></div>
        <button class="btn danger wide" id="p-del">Delete this period</button>`;
      if (!isS0) html += '<h3>Delete seed</h3><button class="btn danger wide" id="f-del">Delete seed and all its history</button>';
    }
    openSheet(html);
    if (!isS0) $('#f-save').onclick = () => {
      const fields = { name: $('#f-name').value, why: $('#f-why').value, target: hoursToBlocks($('#f-target').value) };
      try {
        if (s) S.updateSeed(data, id, fields); else S.addSeed(data, fields);
      } catch (e) { toast(e.message); return; }
      persist();
      closeSheet();
      render();
      toast(s ? 'Saved' : `${fields.name.trim()} planted`);
    };
    if (s) {
      $('#p-del').onclick = () => {
        const from = $('#p-from').value, to = $('#p-to').value;
        if (!from || !to) { toast('Pick both dates.'); return; }
        if (!confirm(`Delete all of ${s.name}'s history from ${from} to ${to}? This cannot be undone.`)) return;
        const changed = S.deletePeriod(data, id, from, to);
        persist();
        closeSheet();
        render();
        toast(changed ? 'History deleted' : 'Nothing was logged in that period');
      };
      if (!isS0) {
        $('#f-del').onclick = () => {
          if (!confirm(`Delete ${s.name} and all its history? This cannot be undone.`)) return;
          S.deleteSeed(data, id);
          persist();
          closeSheet();
          render();
          toast(`${s.name} deleted`);
        };
      }
    }
  }

  // ---------- export / restore ----------
  function stamp() { return S.today(); }
  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function markExported() { data.lastExport = S.today(); persist(); render(); }

  async function doExport(kind) {
    if (kind === 'csv') { download(`seeds-${stamp()}.csv`, '﻿' + S.exportCSV(data), 'text/csv'); toast('Spreadsheet downloaded'); return; }
    const name = `seeds-backup-${stamp()}.json`;
    const text = S.exportJSON(data);
    if (kind === 'share') {
      try {
        await navigator.share({ files: [new File([text], name, { type: 'application/json' })], title: 'Seeds backup' });
        markExported(); toast('Backup shared');
      } catch (e) { if (e.name !== 'AbortError') toast('Sharing failed. Try Download instead.'); }
      return;
    }
    download(name, text, 'application/json');
    markExported();
    toast('Backup downloaded');
  }

  function onRestore(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const incoming = S.importJSON(reader.result);
        if (!confirm(`Replace all data on this phone with this backup (${incoming.seeds.length} seeds, ${incoming.archive.length} archived weeks)?`)) return;
        const snap = snapshot();
        data = incoming;
        S.packOldWeeks(data);
        persist();
        render();
        toast('Backup restored', () => restore(snap));
      } catch (err) { toast(err.message || 'Could not read that file.'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  // ---------- toast ----------
  let toastTimer;
  function toast(msg, undo) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="link" id="undo">Undo</button>' : ''}`;
    t.classList.add('show');
    if (undo) $('#undo').onclick = () => { t.classList.remove('show'); undo(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 2500);
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-water],[data-plant],[data-edit],[data-wk],[data-dellog],[data-export],[data-goto],[data-close],.backdrop');
    if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; if (tab === 'week') weekCursor = S.isoWeek(S.today()); render(); window.scrollTo(0, 0); }
    else if (t.dataset.goto) { tab = t.dataset.goto; render(); }
    else if (t.dataset.water) openWater(t.dataset.water);
    else if (t.hasAttribute('data-plant')) openSeedForm(null);
    else if (t.dataset.edit) openSeedForm(t.dataset.edit);
    else if (t.dataset.wk) {
      weekCursor = t.dataset.wk === 'now'
        ? S.isoWeek(S.today())
        : S.isoWeek(S.addDays(S.weekStart(weekCursor), 7 * Number(t.dataset.wk)));
      render();
    }
    else if (t.dataset.dellog) {
      const snap = snapshot();
      S.deleteLog(data, t.dataset.dellog); persist(); render();
      toast('Entry deleted', () => restore(snap));
    }
    else if (t.dataset.export) doExport(t.dataset.export);
    else if (t.hasAttribute('data-close') || t.classList.contains('backdrop')) closeSheet();
  });

  // A new week may begin while the app stays open.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      data = S.load(LS);
      if (S.packOldWeeks(data)) persist();
      render();
    }
  });

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // When an updated version takes over, reload once so the new screens show right away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded && !sheetOpen) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  }

  render();
})();
