/*
 * Date fields for app.html and compare.html. Write
 *   <div data-date="cfg-cycle" data-label="Cycle Date"></div>
 * and this fills it with a box to type in and a calendar to pick from. The
 * chosen date sits in a hidden input with that id, as YYYY-MM-DD.
 *
 * The browser's own date box is avoided because it shows dd/mm or mm/dd
 * depending on the computer. Here it is always mm/dd/yyyy, with the date also
 * written out in words so the two can never be confused.
 */
(function () {
  'use strict';

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const pad = n => String(n).padStart(2, '0');
  const toIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toMdy = d => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
  const inWords = d => `${d.toLocaleDateString('en-GB', { weekday: 'long' })}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

  // Accepts 12/31/2026, 12-31-2026, 12.31.2026 and 12312026.
  function parse(text) {
    const m = text.trim().match(/^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{4})$/) || text.trim().match(/^(\d{2})(\d{2})(\d{4})$/);
    if (!m) return null;
    const [month, day, year] = [m[1] - 1, +m[2], +m[3]];
    const d = new Date(year, month, day);
    return year >= 1900 && d.getMonth() === month && d.getDate() === day ? d : null;
  }

  document.head.insertAdjacentHTML('beforeend', `<style>
    .date-label { display: flex !important; justify-content: space-between; gap: 12px; }
    .date-words { text-transform: none; letter-spacing: 0; font-size: 11.5px; font-weight: 600; color: var(--accent-light); }
    .date-words.wrong { color: var(--red-light); }
    .date-box { position: relative; }
    .date-box input { padding-right: 46px !important; }
    .date-open { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 36px; height: 34px; display: grid; place-items: center; color: var(--muted); border-radius: 7px; cursor: pointer; }
    .calendar { position: fixed; z-index: 9999; width: 328px; max-width: calc(100vw - 16px); padding: 14px; background: #1b2230; color: var(--text);
      border: 1px solid var(--border2); border-radius: 14px; box-shadow: 0 20px 50px -10px rgba(0, 0, 0, 0.75); user-select: none; }
    .calendar button { border-radius: 8px; cursor: pointer; font-family: inherit; }
    .calendar button:hover, .date-open:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
    .calendar button:focus-visible, .date-open:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .calendar-head { display: flex; align-items: center; gap: 4px; margin-bottom: 8px; }
    .calendar-head .arrow { width: 40px; height: 40px; display: grid; place-items: center; color: var(--text); }
    .calendar-head .title { flex: 1; height: 40px; font-size: 15px; font-weight: 700; color: #fff; display: flex; align-items: center; justify-content: center; gap: 6px; }
    .calendar-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; font-size: 14px; }
    .calendar-days span { font-size: 11.5px; font-weight: 600; color: var(--muted); padding: 6px 0; }
    .calendar-days button { height: 38px; }
    .calendar-months { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; font-size: 14px; }
    .calendar-months button { height: 56px; background: rgba(255, 255, 255, 0.04); }
    .calendar .now { box-shadow: inset 0 0 0 1px var(--accent); }
    .calendar .chosen, .calendar .chosen:hover { background: var(--accent); color: #14100b; font-weight: 700; }
    .calendar-foot { display: flex; justify-content: space-between; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--border2); }
    .calendar-foot button { padding: 8px 12px; font-size: 13px; font-weight: 600; color: var(--accent-light); }
  </style>`);

  const calendar = document.createElement('div');
  calendar.className = 'calendar hidden';
  calendar.setAttribute('role', 'dialog');
  calendar.setAttribute('aria-label', 'Choose a date');
  document.body.appendChild(calendar);

  const fields = [];
  let current = null;       // the field whose calendar is open
  let year, month;          // what the calendar is showing
  let choosingMonth = false;

  const arrow = (step, label, path) => `<button type="button" class="arrow" data-step="${step}" aria-label="${label}" title="${label}">
    <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="${path}"/></svg></button>`;

  function draw() {
    const today = new Date(), chosen = current.date;
    const isMonth = (d, m) => d && d.getFullYear() === year && d.getMonth() === m;
    const mark = (isNow, isChosen) => `${isNow ? 'now' : ''} ${isChosen ? 'chosen' : ''}`;
    const unit = choosingMonth ? 'year' : 'month';

    const body = choosingMonth
      ? `<div class="calendar-months">${MONTHS.map((name, m) =>
        `<button type="button" data-month="${m}" class="${mark(isMonth(today, m), isMonth(chosen, m))}">${name.slice(0, 3)}</button>`).join('')}</div>`
      : `<div class="calendar-days">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<span>${d}</span>`).join('')}${
        '<i></i>'.repeat(new Date(year, month, 1).getDay())}${
        Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => i + 1).map(day =>
          `<button type="button" data-day="${day}" class="${mark(isMonth(today, month) && today.getDate() === day, isMonth(chosen, month) && chosen.getDate() === day)}">${day}</button>`).join('')}</div>`;

    calendar.innerHTML = `
      <div class="calendar-head">
        ${arrow(-1, `Previous ${unit}`, 'M15 18l-6-6 6-6')}
        <button type="button" class="title" data-title title="${choosingMonth ? 'Back to days' : 'Choose a month'}">${choosingMonth ? year : `${MONTHS[month]} ${year}`}
          <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="${choosingMonth ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg></button>
        ${arrow(1, `Next ${unit}`, 'M9 18l6-6-6-6')}
      </div>
      ${body}
      <div class="calendar-foot"><button type="button" data-clear>Clear</button><button type="button" data-today>Today</button></div>`;
    place();
  }

  // Below the box when there is room, otherwise above it. On a short screen with
  // neither, beside it, so the box stays visible. Never off screen.
  function place() {
    const box = current.input.getBoundingClientRect(), { offsetHeight: h, offsetWidth: w } = calendar;
    const below = box.bottom + 6, above = box.top - h - 6;
    let top = below, left = box.left;
    if (below + h > innerHeight - 8) {
      top = above;
      if (above < 8) {
        top = innerHeight - h - 8;
        if (box.right + 6 + w <= innerWidth - 8) left = box.right + 6;
        else if (box.left - 6 - w >= 8) left = box.left - 6 - w;
      }
    }
    calendar.style.top = `${Math.max(8, top)}px`;
    calendar.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
  }

  function show(date) { year = date.getFullYear(); month = date.getMonth(); }

  function open(field) {
    current = field;
    choosingMonth = false;
    // An empty field starts at the month already picked in the other one.
    show(field.date || (fields.find(f => f.date) || {}).date || new Date());
    calendar.classList.remove('hidden');
    draw();
  }

  function close() {
    calendar.classList.add('hidden');
    current = null;
  }

  function setDate(field, date) {
    field.date = date;
    field.hidden.value = date ? toIso(date) : '';
    field.words.textContent = date ? inWords(date) : '';
    field.words.classList.remove('wrong');
  }

  function pick(date) {
    setDate(current, date);
    current.input.value = date ? toMdy(date) : '';
    close();
  }

  document.querySelectorAll('[data-date]').forEach(holder => {
    const id = holder.dataset.date;
    holder.innerHTML = `
      <label class="field date-label" for="${id}-display"><span>${holder.dataset.label}</span><span class="date-words" aria-live="polite"></span></label>
      <input type="hidden" id="${id}" value="">
      <div class="date-box">
        <input type="text" id="${id}-display" placeholder="mm/dd/yyyy" autocomplete="off" inputmode="numeric">
        <button type="button" class="date-open" aria-label="Open calendar for ${holder.dataset.label}">
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
        </button>
      </div>`;
    const field = {
      holder, date: null, input: holder.querySelector('input[type=text]'),
      hidden: holder.querySelector('input[type=hidden]'), words: holder.querySelector('.date-words'),
    };
    fields.push(field);

    field.input.addEventListener('click', () => { if (current !== field) open(field); });
    holder.querySelector('.date-open').addEventListener('click', () => current === field ? close() : open(field));
    field.input.addEventListener('input', () => {
      setDate(field, parse(field.input.value));
      if (field.date && current === field) { show(field.date); choosingMonth = false; draw(); }
    });
    field.input.addEventListener('blur', () => {
      if (field.date) field.input.value = toMdy(field.date);
      else if (field.input.value.trim()) {
        field.words.textContent = 'Month first, like 12/31/2026';
        field.words.classList.add('wrong');
      }
    });
    field.input.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Tab') close(); });
  });

  calendar.addEventListener('mousedown', e => e.preventDefault()); // keep the typing box focused
  calendar.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const { step, month: chosenMonth, day } = button.dataset;
    if (step) {
      if (choosingMonth) year += +step; else show(new Date(year, month + +step, 1));
      draw();
    } else if ('title' in button.dataset) { choosingMonth = !choosingMonth; draw(); }
    else if (chosenMonth) { month = +chosenMonth; choosingMonth = false; draw(); }
    else if (day) pick(new Date(year, month, +day));
    else if ('today' in button.dataset) { const now = new Date(); pick(new Date(now.getFullYear(), now.getMonth(), now.getDate())); }
    else if ('clear' in button.dataset) pick(null);
  });
  document.addEventListener('mousedown', e => {
    if (current && !calendar.contains(e.target) && !current.holder.contains(e.target)) close();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && current) close(); });
  addEventListener('scroll', () => { if (current) place(); }, true);
  addEventListener('resize', () => { if (current) place(); });
})();
