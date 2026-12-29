/*
 * Month-to-month matching, on top of matcher.js.
 *
 * Someone on this month's list is looked for on last month's schedule first,
 * because most people carry over, and then in the member ID file.
 *
 * People are { first, other, last, nat, ssnit, id, salary, raw }.
 */
(function (root) {
  'use strict';

  const inNode = typeof module !== 'undefined' && module.exports;
  const { createMatcher } = inNode ? require('./matcher.js') : root.HedgeMatcher;

  const CLOSE_CALL = 0.08, MAX_OPTIONS = 8;

  // Last month's file may itself say NOT FOUND where an ID was missing.
  const isRealId = id => !/^(-*|0+|not ?found|none|nil|null|n\/?a|pending|unknown)$/i.test(String(id ?? '').trim());

  function createReconciler(lastMonthRows, memberRows) {
    const lastMonth = lastMonthRows.map((p, row) => {
      const hasId = isRealId(p.id);
      return { ...p, id: hasId ? String(p.id).trim() : `no-id-${row}`, hasId, lastMonth: true };
    });
    const byId = new Map();
    lastMonth.forEach(p => byId.set(p.id, [...(byId.get(p.id) || []), p]));

    const schedule = createMatcher(lastMonth);
    const memberFile = createMatcher(memberRows.filter(p => isRealId(p.id)));

    // One list of options from both files, one entry per member.
    function merge(fromSchedule, fromFile, person) {
      const merged = new Map();
      for (const o of [...fromSchedule, ...fromFile]) {
        const kept = merged.get(o.id);
        if (!kept) merged.set(o.id, o);
        else if (o.score > kept.score) merged.set(o.id, { ...o, member: kept.member });
      }
      return [...merged.values()].map(o => {
        const before = byId.get(o.id);
        if (!before) return o;
        const sameSalary = person && person.salary > 0 && before.some(p => p.salary === person.salary);
        return { ...o, sameSalary, notes: [sameSalary ? 'on last month\'s schedule with the same salary' : 'on last month\'s schedule', ...o.notes] };
      }).sort((a, b) => b.score - a.score || !!b.sameSalary - !!a.sameSalary || byId.has(b.id) - byId.has(a.id)).slice(0, MAX_OPTIONS);
    }

    // Returns one decision per person: { status, option, previous, reason, options }.
    // `previous` is set when last month's row is known but had no member ID.
    function match(people, threshold) {
      const first = schedule.decide(people.map(schedule.find), threshold, id => byId.get(id).length);

      const taken = new Map();
      first.forEach((r, row) => { if (r.status === 'auto') taken.set(r.best.id, [...(taken.get(r.best.id) || []), row]); });
      const second = memberFile.decide(people.map((person, row) => {
        const found = memberFile.find(person);
        return { ...found, options: found.options.filter(o => !taken.has(o.id) || taken.get(o.id).includes(row)) };
      }), threshold);

      return people.map((person, row) => {
        const before = first[row], file = second[row];
        const options = merge(before.options, file.options, person);

        if (before.status === 'auto') {
          if (before.best.member.hasId) return { status: 'auto', option: before.best, reason: before.reason, options };
          const previous = before.best.member, note = 'Had no member ID last month';
          const fileOptions = merge([], file.options, person);
          if (file.status === 'auto') return { status: 'auto', option: file.best, previous, reason: `${note}. ${file.reason}`, options: fileOptions };
          return { status: file.status, previous, reason: `${note}. ${file.reason}`, options: fileOptions };
        }

        // The member file can settle it, unless last month's schedule holds a serious rival.
        if (file.status === 'auto') {
          const rival = before.options.some(o => o.id !== file.best.id
            && (file.best.score - o.score < CLOSE_CALL || (o.number && o.strong)));
          if (!rival) return { status: 'auto', option: file.best, reason: file.reason, options };
        }
        if (before.status === 'notfound' && file.status === 'notfound') return { status: 'notfound', reason: file.reason, options: [] };
        return { status: 'review', reason: before.status === 'review' ? before.reason : file.reason, options };
      });
    }

    // Turns the chosen options into { id, before }: the member ID, and last
    // month's row for that person. Each of last month's rows is used once; when
    // someone has several, the one with the closest salary is taken. `repeatOf`
    // is set when an ID is used on more rows than it had last month.
    function link(choices) {
      const used = new Set();
      return choices.map(({ option, previous, person }) => {
        const noId = option && option.member.hasId === false;
        const id = option && !noId ? option.id : null;
        if (noId) previous = option.member;
        const rows = previous ? [previous] : (byId.get(id) || []);
        const free = rows.filter(p => !used.has(p))
          .sort((a, b) => Math.abs(a.salary - person.salary) - Math.abs(b.salary - person.salary));
        if (free[0]) used.add(free[0]);
        return { id, before: free[0] || null, repeatOf: !free[0] && rows[0] ? rows[0] : null };
      });
    }

    const search = person => merge(schedule.search(person), memberFile.search(person), person);
    const lookup = text => merge(schedule.lookup(text), memberFile.lookup(text))
      .filter(o => o.member.hasId !== false || !/\d/.test(text));

    return { match, link, search, lookup, lastMonth };
  }

  const api = { createReconciler, isRealId };
  if (inNode) module.exports = api;
  else root.HedgeReconcile = api;
})(typeof window !== 'undefined' ? window : globalThis);
