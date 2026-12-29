// Manual test tracker. Progress is kept in this browser's IndexedDB, keyed by programme.
(function () {
  const P = window.PROGRAMME;
  const TESTS = window.TESTS || [];
  const DB = 'jagruti-manual-tests';
  const STORE = 'results';
  const TESTER_KEY = 'jagruti-qa-tester';
  const STATUS_LABELS = { todo: 'Not done', pass: 'Pass', fail: 'Fail', blocked: 'Blocked' };

  let db;
  let results = {};
  const cardMap = new Map();
  const noteTimers = new Map();
  const bugTimers = new Map();

  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function toast(msg, type = '') {
    const stack = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => { el.remove(); }, 3400);
  }

  function setSaveState(saving) {
    const el = $('save-status');
    if (!el) return;
    el.textContent = saving ? 'Saving…' : 'Saved';
    el.classList.toggle('saving', saving);
  }

  const openDB = () => new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });

  const tx = (mode, fn) => new Promise((ok, fail) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => ok(req && req.result);
    t.onerror = () => fail(t.error);
  });

  function save() {
    setSaveState(true);
    return tx('readwrite', s => s.put(results, P))
      .then(() => setSaveState(false))
      .catch(e => {
        setSaveState(false);
        toast('Could not save: ' + e.message, 'error');
      });
  }

  const shrink = file => new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => fail(new Error('Not an image: ' + (file.name || 'clipboard')));
    img.src = URL.createObjectURL(file);
  });

  const getActiveTester = () => localStorage.getItem(TESTER_KEY) || '';
  const getRec = id => results[id] || { status: 'todo', notes: '', shots: [], bugUrl: '', by: '', at: '' };
  const ensureRec = id => results[id] || (results[id] = { status: 'todo', notes: '', shots: [], bugUrl: '', by: '', at: '' });

  function touch(testObj) {
    const rec = ensureRec(testObj.id);
    rec.by = getActiveTester() || testObj.owner;
    rec.at = new Date().toISOString();
    return rec;
  }

  function formatMeta(rec, owner) {
    if (!rec.at) return '';
    const d = new Date(rec.at);
    const ts = isNaN(d) ? rec.at : d.toLocaleString(undefined, {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
    });
    return `Updated by ${rec.by || owner} · ${ts}`;
  }

  function isValidUrl(val) {
    return /^https?:\/\/\S+$/i.test((val || '').trim());
  }

  function renderShots(cardEl, testObj, rec) {
    const grid = cardEl.querySelector('.shots-grid');
    const shots = rec.shots || [];
    grid.innerHTML = shots.map((src, i) => `
      <figure class="shot-fig">
        <img class="shot-thumb" src="${src}" alt="Screenshot ${i + 1} for ${testObj.id}" data-idx="${i}">
        <button class="shot-del" type="button" data-del="${i}" aria-label="Remove screenshot ${i + 1}">×</button>
      </figure>
    `).join('');
  }

  function syncCard(testObj) {
    const cardEl = cardMap.get(testObj.id);
    if (!cardEl) return;
    const rec = getRec(testObj.id);
    const st = rec.status || 'todo';

    cardEl.classList.remove('todo', 'pass', 'fail', 'blocked');
    cardEl.classList.add(st);

    const statusBadge = cardEl.querySelector('.badge-status');
    statusBadge.className = 'badge badge-status ' + st;
    statusBadge.textContent = STATUS_LABELS[st] || 'Not done';

    cardEl.querySelectorAll('.seg-btn').forEach(btn => {
      btn.setAttribute('aria-checked', String(btn.dataset.status === st));
    });

    const bugOpen = cardEl.querySelector('.bug-open-link');
    const bugVal = (rec.bugUrl || '').trim();
    if (isValidUrl(bugVal)) {
      bugOpen.href = bugVal;
      bugOpen.hidden = false;
    } else {
      bugOpen.hidden = true;
    }

    const metaEl = cardEl.querySelector('.meta');
    metaEl.textContent = formatMeta(rec, testObj.owner);
    renderShots(cardEl, testObj, rec);
  }

  function buildCard(t) {
    const rec = getRec(t.id);
    const st = rec.status || 'todo';
    const el = document.createElement('article');
    el.className = `card ${st}`;
    el.id = t.id;

    el.innerHTML = `
      <div class="card-head">
        <span class="id-pill">${esc(t.id)}</span>
        <span class="badge badge-area">${esc(t.area)}</span>
        <span class="badge badge-owner">${window.JagrutiAvatars.getSvg(t.owner, 'avatar-xs')}${esc(t.owner)}</span>
        <span class="badge badge-status ${st}">${STATUS_LABELS[st]}</span>
        <h2 class="card-title">${esc(t.title)}</h2>
        <button type="button" class="collapse-btn" aria-expanded="true" aria-label="Collapse ${esc(t.id)}">▾</button>
      </div>
      <div class="card-body-wrap">
        <div class="card-meta-strip">
          <span class="meta-item"><strong>Role:</strong> ${esc(t.role)}</span>
          <span class="meta-item"><strong>Where:</strong> ${esc(t.where)}</span>
          ${t.widths ? `<span class="meta-item"><strong>Widths:</strong> ${esc(t.widths)}</span>` : ''}
        </div>
        ${t.pre ? `<div class="pre-callout"><strong>Before you start:</strong> ${esc(t.pre)}</div>` : ''}
        <div class="card-cols">
          <div class="col-box">
            <h3>Steps</h3>
            <ol>${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
          </div>
          <div class="col-box expected-box">
            <h3>Expected result</h3>
            <ul>${t.expected.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
          </div>
        </div>
        <div class="card-footer">
          <div class="seg-group" role="radiogroup" aria-label="Status for ${esc(t.id)}">
            ${['todo', 'pass', 'fail', 'blocked'].map(s =>
              `<button type="button" class="seg-btn" role="radio" data-status="${s}" aria-checked="${st === s}">${STATUS_LABELS[s]}</button>`
            ).join('')}
          </div>
          <div class="evidence-grid">
            <textarea class="notes-input" placeholder="Notes: what you saw, device, build (no Aadhaar, card, or bank numbers)">${esc(rec.notes || '')}</textarea>
            <div class="bug-row">
              <input class="bug-input" type="url" value="${esc(rec.bugUrl || '')}" placeholder="Bug / issue URL (optional, e.g. https://github.com/…)">
              <a class="btn btn-sm bug-open-link" href="${isValidUrl(rec.bugUrl) ? esc(rec.bugUrl) : '#'}" target="_blank" rel="noopener" ${isValidUrl(rec.bugUrl) ? '' : 'hidden'}>Open ↗</a>
            </div>
          </div>
          <div class="shots-bar">
            <label class="btn btn-sm file-btn">Add screenshot<input type="file" accept="image/*" multiple></label>
            <button type="button" class="btn btn-sm paste-btn">Paste image</button>
            <span class="shots-hint">or focus card &amp; press Ctrl/Cmd+V</span>
          </div>
          <div class="shots-grid"></div>
          <div class="card-util-row">
            <span class="meta tabular">${esc(formatMeta(rec, t.owner))}</span>
            <button type="button" class="btn btn-ghost btn-sm copy-bug-btn">Copy Bug Report</button>
          </div>
        </div>
      </div>
    `;

    // Collapse toggle
    const collapseBtn = el.querySelector('.collapse-btn');
    collapseBtn.addEventListener('click', () => {
      const collapsed = el.classList.toggle('is-collapsed');
      collapseBtn.setAttribute('aria-expanded', String(!collapsed));
      collapseBtn.textContent = collapsed ? '▸' : '▾';
    });

    // Segmented status buttons
    el.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        touch(t).status = btn.dataset.status;
        syncCard(t);
        updateSummary();
        applyFilters();
        save();
      });
    });

    // Notes debounced autosave + blur save
    const notesEl = el.querySelector('.notes-input');
    const saveNotes = () => {
      touch(t).notes = notesEl.value;
      el.querySelector('.meta').textContent = formatMeta(getRec(t.id), t.owner);
      save();
    };
    notesEl.addEventListener('input', () => {
      clearTimeout(noteTimers.get(t.id));
      setSaveState(true);
      noteTimers.set(t.id, setTimeout(saveNotes, 300));
    });
    notesEl.addEventListener('blur', () => {
      if (noteTimers.has(t.id)) {
        clearTimeout(noteTimers.get(t.id));
        noteTimers.delete(t.id);
        saveNotes();
      }
    });

    // Bug URL debounced autosave + blur
    const bugEl = el.querySelector('.bug-input');
    const saveBug = () => {
      const r = touch(t);
      r.bugUrl = bugEl.value.trim();
      const openLink = el.querySelector('.bug-open-link');
      if (isValidUrl(r.bugUrl)) {
        openLink.href = r.bugUrl;
        openLink.hidden = false;
      } else {
        openLink.hidden = true;
      }
      el.querySelector('.meta').textContent = formatMeta(r, t.owner);
      save();
    };
    bugEl.addEventListener('input', () => {
      clearTimeout(bugTimers.get(t.id));
      setSaveState(true);
      bugTimers.set(t.id, setTimeout(saveBug, 300));
    });
    bugEl.addEventListener('change', () => {
      clearTimeout(bugTimers.get(t.id));
      saveBug();
    });

    // Add images helper
    async function addFiles(files) {
      const imgs = Array.from(files).filter(f => f.type.startsWith('image/'));
      if (!imgs.length) return;
      try {
        const r = touch(t);
        if (!Array.isArray(r.shots)) r.shots = [];
        for (const f of imgs) r.shots.push(await shrink(f));
        syncCard(t);
        await save();
        toast(`Added ${imgs.length} screenshot${imgs.length > 1 ? 's' : ''}`, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    }

    el.querySelector('input[type="file"]').addEventListener('change', e => {
      addFiles(e.target.files);
      e.target.value = '';
    });

    el.addEventListener('paste', e => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const files = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    });

    el.querySelector('.paste-btn').addEventListener('click', async () => {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        toast('Click inside the card and press Ctrl+V / Cmd+V to paste.', '');
        return;
      }
      try {
        const items = await navigator.clipboard.read();
        const files = [];
        for (const item of items) {
          const imgType = item.types.find(tp => tp.startsWith('image/'));
          if (imgType) files.push(await item.getType(imgType));
        }
        if (!files.length) toast('No image found in clipboard.', '');
        else addFiles(files);
      } catch {
        toast('Click inside the card and press Ctrl+V / Cmd+V to paste.', '');
      }
    });

    // Screenshot click (lightbox) & delete
    el.querySelector('.shots-grid').addEventListener('click', e => {
      const delBtn = e.target.closest('[data-del]');
      if (delBtn) {
        const idx = Number(delBtn.dataset.del);
        touch(t).shots.splice(idx, 1);
        syncCard(t);
        save();
        return;
      }
      const thumb = e.target.closest('.shot-thumb');
      if (thumb) openLightbox(thumb.src, `${t.id}-shot-${Number(thumb.dataset.idx) + 1}.jpg`);
    });

    // Copy Bug Report
    el.querySelector('.copy-bug-btn').addEventListener('click', async () => {
      const r = getRec(t.id);
      const md = [
        `### ${t.id}: ${t.title}`,
        `- **Programme:** ${P}`,
        `- **Status:** ${STATUS_LABELS[r.status || 'todo']}`,
        `- **Area:** ${t.area} · **Owner:** ${t.owner}`,
        `- **Role:** ${t.role}`,
        `- **Where:** ${t.where}`,
        '',
        '**Steps:**',
        ...t.steps.map((s, i) => `${i + 1}. ${s}`),
        '',
        '**Expected Result:**',
        ...t.expected.map(s => `- ${s}`),
        r.notes ? `\n**Notes:**\n${r.notes}` : '',
        r.bugUrl ? `\n**Bug URL:** ${r.bugUrl}` : ''
      ].filter(Boolean).join('\n');

      try {
        await navigator.clipboard.writeText(md);
        toast(`Copied ${t.id} report!`, 'success');
      } catch {
        toast('Could not copy to clipboard.', 'error');
      }
    });

    return el;
  }

  function buildList() {
    const list = $('list');
    list.innerHTML = '';
    cardMap.clear();
    const frag = document.createDocumentFragment();
    for (const t of TESTS) {
      const el = buildCard(t);
      cardMap.set(t.id, el);
      frag.appendChild(el);
    }
    list.appendChild(frag);
  }

  function applyFilters() {
    const who = $('who').value;
    const area = $('area').value;
    const st = $('st').value;
    const q = $('q').value.trim().toLowerCase();
    const hidePassed = $('hide-passed').checked;
    const compact = $('compact').checked;

    $('list').classList.toggle('compact', compact);

    let shown = 0;
    for (const t of TESTS) {
      const r = getRec(t.id);
      const curSt = r.status || 'todo';
      let ok = true;
      if (who && t.owner !== who) ok = false;
      if (ok && area && t.area !== area) ok = false;
      if (ok && hidePassed && curSt === 'pass') ok = false;
      if (ok && st) {
        if (st === 'issues') ok = curSt === 'fail' || curSt === 'blocked';
        else ok = curSt === st;
      }
      if (ok && q) {
        const hay = [
          t.id, t.title, t.role, t.where, t.pre,
          ...(t.steps || []), ...(t.expected || []),
          r.notes || '', r.bugUrl || ''
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) ok = false;
      }
      const el = cardMap.get(t.id);
      if (el) el.hidden = !ok;
      if (ok) shown++;
    }

    $('shown-count').textContent = `Showing ${shown} of ${TESTS.length} tests`;
    $('empty-state').hidden = shown > 0;
    syncTesterActiveState();
  }

  function buildTesterStrip() {
    const strip = $('tester-strip');
    if (!strip) return;
    const Av = window.JagrutiAvatars;
    strip.innerHTML = ['Mahi', 'Khushi'].map(name => `
      <button type="button" class="tester-card" data-tester="${name}" aria-pressed="false">
        <div class="tester-card-top">
          ${Av.getSvg(name, 'avatar-md')}
          <div class="tester-card-info">
            <div class="tester-name-row">
              <span class="tester-name">${name}</span>
              <span class="tester-mood" data-mood>Getting started</span>
            </div>
            <div class="tester-count tabular" data-count>0 / 0 done · 0%</div>
          </div>
        </div>
        <div class="progress-track" aria-label="${name} progress">
          <div class="progress-seg-pass" style="width:0%"></div>
          <div class="progress-seg-fail" style="width:0%"></div>
          <div class="progress-seg-blocked" style="width:0%"></div>
        </div>
        <div class="tester-breakdown tabular">
          <span class="tb-pass" data-b="pass">✓ 0 Pass</span>
          <span class="tb-fail" data-b="fail">✕ 0 Fail</span>
          <span class="tb-blocked" data-b="blocked">! 0 Blocked</span>
          <span data-b="todo">○ 0 Todo</span>
        </div>
      </button>
    `).join('');

    strip.querySelectorAll('.tester-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const who = $('who');
        who.value = who.value === btn.dataset.tester ? '' : btn.dataset.tester;
        applyFilters();
      });
    });
  }

  function syncTesterActiveState() {
    const cur = $('who').value;
    document.querySelectorAll('#tester-strip .tester-card').forEach(btn => {
      const active = btn.dataset.tester === cur;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function updateTesterStrip() {
    const Av = window.JagrutiAvatars;
    ['Mahi', 'Khushi'].forEach(name => {
      const card = document.querySelector(`#tester-strip .tester-card[data-tester="${name}"]`);
      if (!card) return;
      const subset = TESTS.filter(t => t.owner === name);
      const total = subset.length;
      const c = st => subset.filter(t => (getRec(t.id).status || 'todo') === st).length;
      const p = c('pass'), f = c('fail'), b = c('blocked'), todo = total - p - f - b;
      const done = p + f + b;
      const pct = total ? Math.round((done / total) * 100) : 0;

      const moodEl = card.querySelector('[data-mood]');
      moodEl.textContent = Av.statusLabel(pct);
      moodEl.classList.toggle('done', pct >= 100);
      card.querySelector('[data-count]').textContent = `${done} / ${total} done · ${pct}%`;

      if (total > 0) {
        card.querySelector('.progress-seg-pass').style.width = ((p / total) * 100) + '%';
        card.querySelector('.progress-seg-fail').style.width = ((f / total) * 100) + '%';
        card.querySelector('.progress-seg-blocked').style.width = ((b / total) * 100) + '%';
      }

      card.querySelector('[data-b="pass"]').textContent = `✓ ${p} Pass`;
      card.querySelector('[data-b="fail"]').textContent = `✕ ${f} Fail`;
      card.querySelector('[data-b="blocked"]').textContent = `! ${b} Blocked`;
      card.querySelector('[data-b="todo"]').textContent = `○ ${todo} Todo`;

      const av = card.querySelector('.avatar');
      if (av) av.classList.toggle('avatar-celebrate', pct >= 100);
    });
  }

  function updateSummary() {
    const total = TESTS.length;
    const countAll = st => TESTS.filter(t => (getRec(t.id).status || 'todo') === st).length;
    const p = countAll('pass');
    const f = countAll('fail');
    const b = countAll('blocked');
    const done = p + f + b;
    const pctDone = total ? Math.round((done / total) * 100) : 0;
    const pctPass = done ? Math.round((p / done) * 100) : 0;

    $('prog-stats').textContent = `${pctDone}% complete (${done}/${total}) · ${pctPass}% pass rate`;
    const bar = $('prog-bar');
    if (total > 0) {
      bar.querySelector('.progress-seg-pass').style.width = ((p / total) * 100) + '%';
      bar.querySelector('.progress-seg-fail').style.width = ((f / total) * 100) + '%';
      bar.querySelector('.progress-seg-blocked').style.width = ((b / total) * 100) + '%';
    }

    const rowHtml = (label, whoVal, subset) => {
      const c = st => subset.filter(t => (getRec(t.id).status || 'todo') === st).length;
      const cell = (val, st) => `<td><button type="button" class="count-link" data-who="${whoVal}" data-st="${st}">${val}</button></td>`;
      return `<tr>
        <th scope="row">${label}</th>
        ${cell(subset.length, '')}
        ${cell(c('pass'), 'pass')}
        ${cell(c('fail'), 'fail')}
        ${cell(c('blocked'), 'blocked')}
        ${cell(c('todo'), 'todo')}
      </tr>`;
    };

    $('sum').innerHTML = `
      <table class="summary-table">
        <thead>
          <tr><th>Tester</th><th>Tests</th><th>Pass</th><th>Fail</th><th>Blocked</th><th>Not done</th></tr>
        </thead>
        <tbody>
          ${rowHtml('Mahi', 'Mahi', TESTS.filter(t => t.owner === 'Mahi'))}
          ${rowHtml('Khushi', 'Khushi', TESTS.filter(t => t.owner === 'Khushi'))}
          ${rowHtml('Total', '', TESTS)}
        </tbody>
      </table>
    `;
    updateTesterStrip();
  }

  // Lightbox
  function openLightbox(src, filename) {
    $('lightbox-img').src = src;
    const dl = $('lightbox-dl');
    dl.href = src;
    dl.download = filename || 'screenshot.jpg';
    $('lightbox').hidden = false;
  }

  function closeLightbox() {
    $('lightbox').hidden = true;
    $('lightbox-img').src = '';
  }

  $('lightbox-close').addEventListener('click', closeLightbox);
  $('lightbox').addEventListener('click', e => {
    if (e.target === $('lightbox')) closeLightbox();
  });

  // Reset Modal
  $('reset-btn').addEventListener('click', () => { $('reset-modal').hidden = false; });
  $('reset-cancel').addEventListener('click', () => { $('reset-modal').hidden = true; });
  $('reset-modal').addEventListener('click', e => {
    if (e.target === $('reset-modal')) $('reset-modal').hidden = true;
  });
  $('reset-export').addEventListener('click', () => $('export').click());
  $('reset-confirm').addEventListener('click', async () => {
    results = {};
    await save();
    for (const t of TESTS) {
      const el = cardMap.get(t.id);
      if (el) {
        el.querySelector('.notes-input').value = '';
        el.querySelector('.bug-input').value = '';
      }
      syncCard(t);
    }
    updateSummary();
    applyFilters();
    $('reset-modal').hidden = true;
    toast('All results reset for ' + P, 'success');
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('lightbox').hidden) closeLightbox();
      if (!$('reset-modal').hidden) $('reset-modal').hidden = true;
    }
  });

  // Export JSON
  $('export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob(
      [JSON.stringify({ programme: P, exported: new Date().toISOString(), results }, null, 1)],
      { type: 'application/json' }
    ));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${P}-manual-tests-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('JSON exported', 'success');
  });

  // Export Summary (.md)
  $('export-md').addEventListener('click', () => {
    const countAll = st => TESTS.filter(t => (getRec(t.id).status || 'todo') === st).length;
    const mahi = TESTS.filter(t => t.owner === 'Mahi');
    const khushi = TESTS.filter(t => t.owner === 'Khushi');
    const row = (name, arr) => {
      const c = st => arr.filter(t => (getRec(t.id).status || 'todo') === st).length;
      return `| ${name} | ${arr.length} | ${c('pass')} | ${c('fail')} | ${c('blocked')} | ${c('todo')} |`;
    };
    const issues = TESTS.filter(t => ['fail', 'blocked'].includes(getRec(t.id).status));

    const lines = [
      `# ${P.charAt(0).toUpperCase() + P.slice(1)} Manual QA Summary`,
      `Generated: ${new Date().toISOString().slice(0, 10)}`,
      '',
      '## Overall Breakdown',
      '| Tester | Tests | Pass | Fail | Blocked | Not done |',
      '| --- | ---: | ---: | ---: | ---: | ---: |',
      row('Mahi', mahi),
      row('Khushi', khushi),
      row('Total', TESTS),
      '',
      `## Failed & Blocked (${issues.length})`,
      ...(issues.length ? issues.flatMap(t => {
        const r = getRec(t.id);
        return [
          `### ${t.id} — ${t.title} (${STATUS_LABELS[r.status]})`,
          `- **Owner:** ${t.owner} · **Area:** ${t.area}`,
          r.notes ? `- **Notes:** ${r.notes.replace(/\n/g, ' ')}` : '',
          r.bugUrl ? `- **Bug URL:** ${r.bugUrl}` : '',
          ''
        ].filter(Boolean);
      }) : ['No failed or blocked tests.'])
    ];

    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${P}-qa-summary-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Markdown summary exported', 'success');
  });

  // Import JSON
  $('import').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || data.programme !== P || typeof data.results !== 'object') {
        throw new Error(`This file is for "${data && data.programme ? data.programme : 'unknown'}", not "${P}".`);
      }
      let updated = 0, unchanged = 0, newerKept = 0;
      for (const [id, imp] of Object.entries(data.results || {})) {
        if (!imp || typeof imp !== 'object') continue;
        const cur = results[id];
        if (!cur) {
          results[id] = imp;
          updated++;
        } else if ((imp.at || '') > (cur.at || '')) {
          const mergedShots = Array.from(new Set([...(cur.shots || []), ...(imp.shots || [])]));
          results[id] = { ...imp, shots: mergedShots };
          updated++;
        } else if ((imp.at || '') < (cur.at || '')) {
          const mergedShots = Array.from(new Set([...(cur.shots || []), ...(imp.shots || [])]));
          if (mergedShots.length > (cur.shots || []).length) cur.shots = mergedShots;
          newerKept++;
        } else {
          unchanged++;
        }
      }
      await save();
      for (const t of TESTS) {
        const el = cardMap.get(t.id);
        const rec = getRec(t.id);
        if (el) {
          el.querySelector('.notes-input').value = rec.notes || '';
          el.querySelector('.bug-input').value = rec.bugUrl || '';
        }
        syncCard(t);
      }
      updateSummary();
      applyFilters();
      toast(`Imported: ${updated} updated, ${unchanged} unchanged, ${newerKept} newer kept`, 'success');
    } catch (err) {
      toast('Import failed: ' + err.message, 'error');
    }
    e.target.value = '';
  });

  // Summary table click-to-filter
  $('sum').addEventListener('click', e => {
    const btn = e.target.closest('.count-link');
    if (!btn) return;
    $('who').value = btn.dataset.who;
    $('st').value = btn.dataset.st;
    $('hide-passed').checked = false;
    applyFilters();
  });

  // Filter listeners
  let searchTimer;
  $('q').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 120);
  });
  ['who', 'area', 'st', 'compact', 'hide-passed'].forEach(id => {
    $(id).addEventListener('change', applyFilters);
  });

  $('clear-filters').addEventListener('click', () => {
    $('q').value = '';
    $('who').value = '';
    $('area').value = '';
    $('st').value = '';
    $('hide-passed').checked = false;
    applyFilters();
  });

  $('filter-toggle').addEventListener('click', () => {
    const body = $('filter-body');
    const hidden = body.classList.toggle('is-hidden-mobile');
    $('filter-toggle').setAttribute('aria-expanded', String(!hidden));
    $('filter-toggle-label').textContent = hidden ? 'Show' : 'Hide';
  });

  function applyQueryParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('who')) $('who').value = params.get('who');
    if (params.get('area')) $('area').value = params.get('area');
    if (params.get('st')) $('st').value = params.get('st');
    if (params.get('q')) $('q').value = params.get('q');
    if (params.get('compact') === '1') $('compact').checked = true;
    if (params.get('hidePassed') === '1') $('hide-passed').checked = true;
  }

  applyQueryParams();

  openDB()
    .then(d => { db = d; return tx('readonly', s => s.get(P)); })
    .then(r => {
      results = r || {};
      buildTesterStrip();
      buildList();
      updateSummary();
      applyFilters();
    })
    .catch(e => {
      $('list').textContent = 'Browser storage is not available: ' + e;
    });
})();
