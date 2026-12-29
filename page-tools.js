/*
 * Shared by app.html and compare.html: reading spreadsheet rows, guessing
 * columns, the list of regions, and the manual review popup. Load it at the end of <body>.
 */
window.HedgePage = (function () {
  'use strict';

  // ─── Rows ─────────────────────────────────────────────────────────────────
  const cell = (row, key) => key && key !== '__none__' ? row[key] ?? '' : '';

  function toPerson(row, keys) {
    return {
      first: cell(row, keys.f), other: cell(row, keys.o), last: cell(row, keys.l),
      nat: cell(row, keys.nat), ssnit: cell(row, keys.ssnit), id: cell(row, keys.id), raw: row,
    };
  }

  function displayName(row, keys) {
    return `${cell(row, keys.f)} ${cell(row, keys.o)} ${cell(row, keys.l)}`.replace(/\s+/g, ' ').trim();
  }

  const excelRow = row => row.__rowNum__ + 1; // set by SheetJS, so blank rows are counted

  function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  }

  // Amounts are sometimes stored as text: "1,250.50" or "GHS 900".
  function parseAmount(value) {
    return typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/[^0-9.-]/g, '')) || 0;
  }

  // The other columns of a row (branch, date of birth, ID numbers…), which is
  // usually what tells two members with the same name apart.
  function describeRow(row, keys) {
    const nameOrId = [keys.f, keys.o, keys.l, keys.id];
    return Object.entries(row)
      .filter(([k, v]) => !nameOrId.includes(k) && String(v).trim() !== '' && v !== 0 && !k.startsWith('__EMPTY'))
      .slice(0, 6)
      .map(([k, v]) => `${k.trim()}: ${typeof v === 'number' && /date|birth|dob/i.test(k) ? XLSX.SSF.format('d mmm yyyy', v) : v}`)
      .join('  ·  ');
  }

  // ─── Column dropdowns ─────────────────────────────────────────────────────
  // Keywords are in order of preference. Short ones ("id", "no") must be a whole
  // word, otherwise "id" would also pick columns such as "Residence".
  const COLUMNS = {
    first: { words: ['firstname', 'first', 'fname', 'given'] },
    last: { words: ['lastname', 'surname', 'last', 'lname', 'family'] },
    other: { words: ['other', 'middle', 'mname'], optional: true },
    salary: { words: ['basicsalary', 'basic', 'salary', 'wage'] },
    tier2: { words: ['2ndtier', 'tier2', 'secondtier', '2nd', 'second'] },
    natid: { words: ['nationalid', 'ghanacard', 'national', 'nid'], optional: true },
    ssnit: { words: ['ssnit'], optional: true },
    id: {
      words: ['membershipid', 'memberid', 'membershipn', 'memberno', 'membership', 'member', 'pensionid', 'schemeid', 'id', 'code', 'no'],
      avoid: /ssnit|national|ghana|\bnid\b|phone|mobile|account|name|date/i,
    },
  };

  function guessHeader(headers, { words, avoid }) {
    const usable = headers.filter(h => !avoid || !avoid.test(h));
    for (const word of words) {
      const hit = usable.find(h => word.length <= 3
        ? h.toLowerCase().split(/[^a-z0-9]+/).includes(word)
        : h.toLowerCase().replace(/[^a-z0-9]/g, '').includes(word));
      if (hit) return hit;
    }
    return '';
  }

  function populateSelect(select, headers, column) {
    const { optional } = COLUMNS[column];
    select.innerHTML = '<option value="">-- Select --</option>';
    if (optional) select.innerHTML += '<option value="__none__">(No Column)</option>';
    headers.forEach(h => {
      const opt = document.createElement('option');
      opt.value = h; opt.text = h;
      select.appendChild(opt);
    });
    select.value = guessHeader(headers, COLUMNS[column]) || (optional ? '__none__' : '');
  }

  // ─── Regions ──────────────────────────────────────────────────────────────
  // The 10 regions schedules are filed under (not the 16 created in 2019).
  const REGIONS = ['ASHANTI', 'BRONG AHAFO', 'CENTRAL', 'EASTERN', 'GREATER ACCRA', 'NORTHERN', 'UPPER EAST', 'UPPER WEST', 'VOLTA', 'WESTERN']
    .map(name => `${name} REGION`);

  // "Brong-Ahafo" → "BRONG AHAFO REGION"; anything not on the list → ''.
  function findRegion(text) {
    const name = String(text ?? '').toUpperCase().replace(/[^A-Z]+/g, ' ').replace(/\bREGION\b/, '').trim();
    return REGIONS.find(r => r === `${name} REGION`) || '';
  }

  document.querySelectorAll('select[data-regions]').forEach(select => {
    select.innerHTML = '<option value="">-- Select region --</option>' + REGIONS.map(r => `<option>${r}</option>`).join('');
    select.value = findRegion(select.dataset.regions);
  });

  // ─── Review popup ─────────────────────────────────────────────────────────
  document.head.insertAdjacentHTML('beforeend', `<style>
    .hidden { display: none !important; }
    body option { background: #1b2230; color: var(--text); }
    .modal-bg { position: fixed; inset: 0; z-index: 200; display: flex; align-items: center; justify-content: center; padding: 16px;
      background: rgba(3, 5, 8, 0.85); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
    .modal { width: 100%; max-width: 540px; padding: 32px; border-radius: 20px; border: 1px solid rgba(255, 255, 255, 0.08);
      background: linear-gradient(135deg, rgba(26, 36, 52, 0.95) 0%, rgba(13, 20, 30, 0.98) 100%); box-shadow: 0 30px 70px rgba(0, 0, 0, 0.8); }
    .modal-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding-bottom: 16px; margin-bottom: 20px; }
    .modal-title { font-weight: 800; font-size: 16px; color: #fff; }
    .modal-subtitle { font-size: 13px; color: var(--muted); margin-bottom: 12px; }
    .modal-search-box { background: rgba(0, 0, 0, 0.4); border: 1px solid var(--border); border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px; }
    .modal-search-label { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; margin-bottom: 6px; }
    .modal-search-val { font-size: 20px; font-weight: 800; color: var(--accent-light); }
    .modal-section-title { font-size: 11px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; margin-bottom: 10px; }
    .modal-options-list { display: flex; flex-direction: column; gap: 8px; max-height: 240px; overflow-y: auto; padding-right: 4px; }
    .modal-footer { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border); padding-top: 16px; margin-top: 20px; }
    .modal-footer .btn { padding: 10px 16px; font-size: 12.5px; }
    .match-opt { display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer; padding: 14px 18px; border-radius: 10px;
      background: rgba(0, 0, 0, 0.25); border: 1px solid rgba(255, 255, 255, 0.05); transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1); }
    .match-opt:hover { border-color: var(--accent); background: rgba(232, 146, 74, 0.03); transform: translateX(4px); }
    .match-id { font-size: 11px; color: var(--muted); font-family: 'JetBrains Mono', monospace; margin-top: 2px; }
    .match-details { font-size: 11px; color: var(--muted); margin-top: 3px; line-height: 1.45; }
  </style>`);
  document.body.insertAdjacentHTML('beforeend', `
    <div id="review-modal" class="modal-bg hidden">
      <div class="modal">
        <div class="modal-header">
          <span class="modal-title">Manual Review</span>
          <span id="queue-counter" class="pill p-yellow"></span>
        </div>
        <p id="modal-reason" class="modal-subtitle"></p>
        <div class="modal-search-box">
          <div class="modal-search-label">Searching For Record</div>
          <strong id="modal-search-name" class="modal-search-val"></strong>
          <div id="modal-search-details" class="match-details"></div>
        </div>
        <p class="modal-section-title">Potential Matches</p>
        <div id="modal-options" class="modal-options-list"></div>
        <input type="text" id="modal-lookup" placeholder="Not here? Search by name or ID" autocomplete="off" style="margin-top:12px">
        <div class="modal-footer">
          <div style="display:flex;gap:8px">
            <button id="btn-back" class="btn btn-ghost">Back</button>
            <button id="btn-later" class="btn btn-ghost">Finish later</button>
          </div>
          <button id="btn-skip" class="btn btn-ghost">No Match / Skip</button>
        </div>
      </div>
    </div>`);

  const el = id => document.getElementById(id);
  const modal = el('review-modal'), lookupBox = el('modal-lookup');
  let current = null; // { row, page, answer, shown } while a question is on screen

  function showOptions(options) {
    current.shown = options;
    const usedOn = current.page.idsInUse(current.row);
    el('modal-options').innerHTML = options.map((o, i) => {
      const about = current.page.describe(o);
      return `
        <div class="match-opt" data-option="${i}">
          <div>
            <div style="font-weight:700;font-size:14px"><span style="color:var(--muted);font-weight:500">${i + 1}.</span> ${escapeHtml(about.name)}</div>
            <div class="match-id">${escapeHtml(about.id ?? o.id)}</div>
            <div class="match-details">${escapeHtml([...o.notes, about.details].filter(Boolean).join('  ·  '))}</div>
            ${usedOn.has(o.id) ? `<div class="match-details" style="color:var(--red)">Already used on row ${usedOn.get(o.id)} of your list</div>` : ''}
          </div>
          <span class="pill ${o.score >= .8 ? 'p-green' : o.score >= .6 ? 'p-yellow' : 'p-red'}">${(o.score * 100).toFixed(0)}%</span>
        </div>`;
    }).join('') || '<p class="match-details">No similar names found.</p>';
  }

  function ask(row, position, total, page) {
    return new Promise(answer => {
      current = { row, page, answer, shown: [] };
      el('queue-counter').textContent = `${position + 1} of ${total}`;
      el('modal-reason').textContent = row.reason;
      el('modal-search-name').textContent = row.name || '(no name)';
      el('modal-search-details').textContent = [`Row ${excelRow(row.raw)} of your list`, row.details].filter(Boolean).join('  ·  ');
      el('btn-back').disabled = position === 0;
      lookupBox.value = '';
      showOptions(row.options);
      modal.classList.remove('hidden');
    });
  }

  // Asks about each row in turn. Rows are { name, details, reason, options, raw }.
  // `page` supplies: choose(row, option or null), lookup(text) → options,
  // describe(option) → { name, id, details }, idsInUse(row) → Map(id → Excel row).
  async function reviewRows(rows, page) {
    for (let i = 0; i < rows.length;) {
      const answer = await ask(rows[i], i, rows.length, page);
      if (answer === 'later') break;
      if (answer === 'back') { i = Math.max(0, i - 1); continue; }
      page.choose(rows[i], answer === 'skip' ? null : answer);
      i++;
    }
    modal.classList.add('hidden');
    current = null;
  }

  const answerWith = value => { if (current && value) current.answer(value); };
  el('btn-skip').addEventListener('click', () => answerWith('skip'));
  el('btn-back').addEventListener('click', () => answerWith('back'));
  el('btn-later').addEventListener('click', () => answerWith('later'));
  el('modal-options').addEventListener('click', e => {
    const option = e.target.closest('[data-option]');
    if (option) answerWith(current.shown[option.dataset.option]);
  });
  lookupBox.addEventListener('input', () => {
    const text = lookupBox.value.trim();
    if (current) showOptions(text ? current.page.lookup(text) : current.row.options);
  });
  document.addEventListener('keydown', e => {
    if (!current || e.target === lookupBox || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-8]$/.test(e.key)) answerWith(current.shown[e.key - 1]);
    else if (e.key.toLowerCase() === 's') answerWith('skip');
    else if (e.key.toLowerCase() === 'b' && !el('btn-back').disabled) answerWith('back');
  });

  return { cell, toPerson, displayName, excelRow, escapeHtml, parseAmount, describeRow, guessHeader, populateSelect, findRegion, reviewRows };
})();
