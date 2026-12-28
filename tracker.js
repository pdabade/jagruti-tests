// Manual test tracker. Progress is kept in this browser's IndexedDB, keyed by programme.
// shortcut: per-browser storage only; share results with Export/Import. Upgrade to a shared backend if live sync is needed.
(function () {
  const P = window.PROGRAMME, TESTS = window.TESTS;
  const DB = 'jagruti-manual-tests', STORE = 'results';
  let db, results = {};

  const open = () => new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  const tx = (mode, fn) => new Promise((ok, fail) => {
    const t = db.transaction(STORE, mode), req = fn(t.objectStore(STORE));
    t.oncomplete = () => ok(req && req.result); t.onerror = () => fail(t.error);
  });
  const save = () => tx('readwrite', s => s.put(results, P)).catch(e => alert('Could not save: ' + e));

  // Downscale screenshots so dozens fit in browser storage and export files stay small.
  const shrink = file => new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => fail(new Error('Not an image: ' + file.name));
    img.src = URL.createObjectURL(file);
  });

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = id => results[id] || (results[id] = { status: 'todo', notes: '', shots: [], by: '', at: '' });

  function render() {
    const who = document.getElementById('who').value, st = document.getElementById('st').value;
    const list = document.getElementById('list'); list.innerHTML = '';
    let shown = 0;
    for (const t of TESTS) {
      const r = results[t.id] || { status: 'todo', notes: '', shots: [] };
      if (who && t.owner !== who) continue;
      if (st && r.status !== st) continue;
      shown++;
      const el = document.createElement('article');
      el.className = 'card ' + r.status; el.id = t.id;
      el.innerHTML = `
        <header><span class="id">${t.id}</span><h2>${esc(t.title)}</h2>
          <span class="tag owner">${t.owner}</span><span class="tag">${esc(t.area)}</span><span class="tag ${r.status}">${({todo:'To do',pass:'Passed',fail:'Failed',blocked:'Blocked'})[r.status]}</span></header>
        <dl><dt>Role</dt><dd>${esc(t.role)}</dd><dt>Where</dt><dd>${esc(t.where)}</dd>
          ${t.pre ? `<dt>Before you start</dt><dd>${esc(t.pre)}</dd>` : ''}
          <dt>Screen widths</dt><dd>${esc(t.widths)}</dd></dl>
        <h3>Steps</h3><ol>${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
        <h3>Expected result</h3><ul>${t.expected.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        <fieldset><legend>Result</legend>
          <div class="btns">${['pass', 'fail', 'blocked', 'todo'].map(s => `<label><input type="radio" name="s-${t.id}" value="${s}" ${r.status === s ? 'checked' : ''}> ${({pass:'Passed',fail:'Failed',blocked:'Blocked',todo:'Not done'})[s]}</label>`).join('')}</div>
          <label for="n-${t.id}">Notes</label>
          <textarea id="n-${t.id}" rows="3" placeholder="What you saw, device, build. Do not enter Aadhaar, card or bank numbers, or real household data.">${esc(r.notes)}</textarea>
          <label for="f-${t.id}">Screenshots</label>
          <input id="f-${t.id}" type="file" accept="image/*" multiple>
          <div class="shots">${(r.shots || []).map((src, i) => `<figure><a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="Screenshot ${i + 1} for ${t.id}"></a><button type="button" data-del="${i}" aria-label="Remove screenshot ${i + 1}">Remove</button></figure>`).join('')}</div>
          ${r.at ? `<p class="meta">Last updated by ${esc(r.by || t.owner)} on ${esc(new Date(r.at).toLocaleString())}</p>` : ''}
        </fieldset>`;
      const touch = () => { const x = get(t.id); x.by = t.owner; x.at = new Date().toISOString(); return x; };
      el.querySelectorAll(`input[name="s-${t.id}"]`).forEach(i => i.onchange = () => { touch().status = i.value; save().then(render); });
      el.querySelector('textarea').onchange = e => { touch().notes = e.target.value; save(); };
      el.querySelector('input[type=file]').onchange = async e => {
        try { const x = touch(); for (const f of e.target.files) x.shots.push(await shrink(f)); await save(); render(); }
        catch (err) { alert(err.message); }
      };
      el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
        if (!confirm('Remove this screenshot?')) return;
        touch().shots.splice(+b.dataset.del, 1); save().then(render);
      });
      list.appendChild(el);
    }
    if (!shown) list.innerHTML = '<p>No tests match these filters.</p>';
    summary();
  }

  function summary() {
    const rows = ['Mahi', 'Khushi'].map(o => {
      const mine = TESTS.filter(t => t.owner === o);
      const c = s => mine.filter(t => (results[t.id] || {}).status === s).length;
      return `<tr><th scope="row">${o}</th><td>${mine.length}</td><td>${c('pass')}</td><td>${c('fail')}</td><td>${c('blocked')}</td><td>${mine.length - c('pass') - c('fail') - c('blocked')}</td></tr>`;
    }).join('');
    document.getElementById('sum').innerHTML = `<table><thead><tr><th scope="col">Tester</th><th scope="col">Tests</th><th scope="col">Passed</th><th scope="col">Failed</th><th scope="col">Blocked</th><th scope="col">Not done</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  document.getElementById('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ programme: P, exported: new Date().toISOString(), results }, null, 1)], { type: 'application/json' }));
    a.download = `${P}-manual-tests-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  document.getElementById('import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.programme !== P) throw new Error(`This file is for ${data.programme}, not ${P}.`);
      // Merge: for each test, keep whichever side was updated last.
      for (const [id, r] of Object.entries(data.results || {})) {
        if (!results[id] || (r.at || '') > (results[id].at || '')) results[id] = r;
      }
      await save(); render(); alert('Imported.');
    } catch (err) { alert('Import failed: ' + err.message); }
    e.target.value = '';
  };
  document.getElementById('who').onchange = render;
  document.getElementById('st').onchange = render;

  open().then(d => { db = d; return tx('readonly', s => s.get(P)); })
    .then(r => { results = r || {}; render(); })
    .catch(e => { document.getElementById('list').textContent = 'Browser storage is not available: ' + e; });
})();
