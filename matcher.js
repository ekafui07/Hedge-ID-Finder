/*
 * Name → Member ID matching.
 *
 * Rule of thumb: an ID is only filled in automatically when the evidence points
 * to ONE member. Anything ambiguous goes to a person, with the reason stated.
 *
 * The member file is typed in by people: names repeat, and the same SSNIT or
 * National ID number can sit on several members. So the NAME decides, and a
 * number can only back up a name that already fits. It never assigns an ID alone.
 *
 * Usage:
 *   const matcher = HedgeMatcher.createMatcher(members);
 *   const found   = people.map(matcher.find);
 *   const results = matcher.decide(found, 0.8);
 *
 * members / people: { first, other, last, nat, ssnit } — members also have { id }.
 */
(function (root) {
  'use strict';

  const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'master', 'madam', 'mad', 'dr', 'prof', 'rev', 'hon', 'sir',
    'capt', 'col', 'sgt', 'cpl', 'pvt', 'esq', 'alhaji', 'alhaja', 'hajia', 'nana', 'pastor']);
  const SUFFIXES = new Set(['jr', 'sr', 'jnr', 'snr', 'ii', 'iii']);

  // Spellings of the same name. Names in DIFFERENT groups are never treated as
  // typing mistakes of each other: Yaw/Yaa and Kojo/Kofi are different people.
  const SAME_NAME = [
    ['kwasi', 'akwasi', 'kwesi', 'akwesi', 'kwasie'], ['kojo', 'kwadwo', 'kwadjo', 'kodjo', 'kodwo', 'cudjoe', 'kudjo'],
    ['kwabena', 'kobina', 'kwabina', 'kobena', 'kobby'], ['kwaku', 'kweku', 'kwakou'], ['yaw', 'yao', 'ekow', 'kwaw'],
    ['kofi', 'koffi', 'kofie'], ['kwame', 'kwamena', 'kwami', 'kwamina'],
    ['akosua', 'akosia', 'akousa', 'kosua'], ['adwoa', 'adjoa', 'adjua', 'adwowa'], ['abena', 'abenaa', 'abina'],
    ['akua', 'ekua', 'akuah'], ['yaa', 'yaah'], ['afua', 'efua', 'afia', 'efia', 'afuah'], ['ama', 'amma', 'amah'],
    ['esi', 'essie', 'esie'], ['ebo'], ['aba'], ['araba'],
    ['mohammed', 'mohamed', 'muhammad', 'muhammed', 'mohammad', 'mohamad', 'muhamed', 'mohamud'],
    ['ahmed', 'ahmad', 'amed'], ['stephen', 'steven', 'stephan'], ['catherine', 'katherine', 'kathrine', 'catharine', 'cathrine'],
    ['owusu'], ['owusua', 'owusuaa'], ['boateng', 'boaten', 'boatin', 'boatein'],
  ];
  const GROUP_OF = new Map();
  SAME_NAME.forEach(group => group.forEach(name => GROUP_OF.set(name, group[0])));

  const EXACT = 1, SAME_SPELLING = 0.97, INITIAL = 0.75;
  const ASK_FLOOR = 0.6;        // below this the row is simply "not found"
  const CLOSE_CALL = 0.08;      // two members this close in score = ask
  const COMMON_NAME = 0.1;      // expected chance namesakes before a missing middle name = ask
  const MAX_OPTIONS = 8;

  // ─── Names ────────────────────────────────────────────────────────────────
  function words(text) {
    return String(text ?? '').toLowerCase()
      .replace(/ɛ/g, 'e').replace(/ɔ/g, 'o').replace(/ŋ/g, 'n')
      .normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  }

  function nameTokens(person) {
    const all = [...words(person.first), ...words(person.other), ...words(person.last)];
    const plain = all.filter(t => !TITLES.has(t) && !SUFFIXES.has(t));
    const kept = plain.length >= 2 ? plain : all;
    const unique = [...new Set(kept)];
    return unique.length >= 2 ? unique : kept;
  }

  // Collapses spelling habits that do not change the name: Mensah/Mensa,
  // Adjei/Agyei, Danquah/Dankwa, Acheampong/Akyeampong, Boakye/Boachie.
  const keyCache = new Map();
  function spellingKey(token) {
    let key = keyCache.get(token);
    if (key !== undefined) return key;
    key = GROUP_OF.has(token) ? '#' + GROUP_OF.get(token) : token
      .replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/qu/g, 'kw').replace(/z/g, 's')
      .replace(/dj|gy/g, 'j').replace(/ch|ky/g, 'c').replace(/th/g, 't')
      .replace(/(.)\1+/g, '$1').replace(/ng$/, 'n').replace(/(ie|ey)$/, 'e').replace(/(.{2})h$/, '$1');
    keyCache.set(token, key);
    return key;
  }

  // Edit distance where swapping two neighbouring letters counts as one slip.
  function editDistance(a, b) {
    let prev2 = [], prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        const same = a[i - 1] === b[j - 1] ? 0 : 1;
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + same);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = row;
    }
    return prev[b.length];
  }

  function typoScore(a, b) {
    if (GROUP_OF.has(a) && GROUP_OF.has(b)) return 0;
    const shortest = Math.min(a.length, b.length);
    if (shortest < 3) return 0;
    const distance = editDistance(a, b);
    let score = 0;
    if (distance === 1) score = shortest >= 6 ? 0.88 : shortest === 5 ? 0.84 : shortest === 4 ? 0.72 : 0.64;
    else if (distance === 2 && shortest >= 7) score = 0.72;
    return a[0] === b[0] ? score : Math.max(0, score - 0.12);
  }

  // Every string left after removing one letter (two for long names). Two words
  // one slip apart always share one of these, so typos are found by lookup.
  function deletions(word) {
    const out = new Set([word]);
    let layer = [word];
    for (let round = word.length >= 7 ? 2 : 1; round > 0; round--) {
      const next = [];
      for (const w of layer) for (let i = 0; i < w.length; i++) {
        const shorter = w.slice(0, i) + w.slice(i + 1);
        if (!out.has(shorter)) { out.add(shorter); next.push(shorter); }
      }
      layer = next;
    }
    return out;
  }

  // ─── ID numbers ───────────────────────────────────────────────────────────
  // National ID and SSNIT columns are often mixed up (SSNIT now uses the Ghana
  // Card number), so a number is recognised by its shape, not by its column.
  function idNumbers(person) {
    const out = {};
    for (const [column, value] of [['nat', person.nat], ['ssnit', person.ssnit]]) {
      const clean = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if ((clean.match(/\d/g) || []).length < 6 || /^[A-Z]*(\d)\1*$/.test(clean)) continue; // N/A, 000000, pending…
      const type = clean.startsWith('GHA') ? 'ghanacard' : /^[A-Z]\d{12}$/.test(clean) ? 'ssnit' : column;
      out[type] = clean;
    }
    return out;
  }
  const ID_LABEL = { ghanacard: 'National ID', nat: 'National ID', ssnit: 'SSNIT number' };

  function push(map, key, value) {
    const bucket = map.get(key);
    if (!bucket) map.set(key, [value]);
    else if (bucket[bucket.length - 1] !== value) bucket.push(value);
  }

  // ─── Matcher ──────────────────────────────────────────────────────────────
  function createMatcher(members) {
    const people = members
      .filter(m => String(m.id ?? '').trim() !== '')
      .map((m, index) => ({ index, member: m, id: String(m.id).trim(), tokens: nameTokens(m), numbers: idNumbers(m) }));

    const byToken = new Map(), byKey = new Map(), byJoined = new Map(), byDeletion = new Map(), byNumber = new Map();
    for (const p of people) {
      p.tokens.forEach((t, i) => {
        push(byToken, t, p.index);
        push(byKey, spellingKey(t), p.index);
        if (i > 0) push(byJoined, spellingKey(p.tokens[i - 1] + t), p.index);
      });
      Object.values(p.numbers).forEach(n => push(byNumber, n, p.index));
    }
    const tokensByKey = new Map();
    for (const token of byToken.keys()) {
      push(tokensByKey, spellingKey(token), token);
      if (token.length >= 3) for (const d of deletions(token)) push(byDeletion, d, token);
    }

    // Which names in the member file could this word be, and how sure are we?
    const similarCache = new Map();
    function similarTokens(token) {
      let found = similarCache.get(token);
      if (found) return found;
      found = new Map();
      if (token.length >= 3) {
        const known = byToken.has(token); // a real name in its own right, so less likely a slip
        for (const d of deletions(token)) for (const other of byDeletion.get(d) || []) {
          if (found.has(other)) continue;
          const score = typoScore(token, other);
          if (score > 0) found.set(other, known ? Math.min(score, 0.7) : score);
        }
      }
      for (const other of tokensByKey.get(spellingKey(token)) || []) found.set(other, SAME_SPELLING);
      if (byToken.has(token)) found.set(token, EXACT);
      similarCache.set(token, found);
      return found;
    }

    // Pairs up the words of two names and scores the result from 0 to 1.
    function compare(tokens, candidate) {
      const pairs = [], usedA = new Set(), usedB = new Set(), B = candidate.tokens;
      const join = (list, other, usedList, usedOther) => {
        for (let i = 0; i + 1 < list.length; i++) {
          const key = spellingKey(list[i] + list[i + 1]);
          const j = other.findIndex((t, n) => !usedOther.has(n) && spellingKey(t) === key);
          if (j < 0 || usedList.has(i) || usedList.has(i + 1)) continue;
          usedList.add(i); usedList.add(i + 1); usedOther.add(j);
          pairs.push({ a: list === tokens ? i : j, b: list === tokens ? j : i, score: SAME_SPELLING, strong: 2 });
        }
      };
      join(tokens, B, usedA, usedB);  // "Owusu Ansah" vs "Owusuansah"
      join(B, tokens, usedB, usedA);

      const possible = [];
      tokens.forEach((a, i) => {
        const similar = similarTokens(a);
        B.forEach((b, j) => {
          let score = similar.get(b) || 0;
          const initial = !score && (a.length === 1 || b.length === 1) && a[0] === b[0];
          if (initial) score = INITIAL;
          if (score) possible.push({ a: i, b: j, score, strong: initial || b.length === 1 ? 0 : 1 });
        });
      });
      possible.sort((x, y) => y.score - x.score || Math.abs(x.a - x.b) - Math.abs(y.a - y.b));
      for (const p of possible) {
        if (usedA.has(p.a) || usedB.has(p.b)) continue;
        usedA.add(p.a); usedB.add(p.b); pairs.push(p);
      }

      const leftA = tokens.length - usedA.size, leftB = B.length - usedB.size;
      const differs = Math.min(leftA, leftB), missing = Math.abs(leftA - leftB);
      const strong = pairs.reduce((n, p) => n + p.strong, 0);
      const ordered = [...pairs].sort((x, y) => x.a - y.a);
      const swapped = ordered.some((p, i) => i > 0 && p.b < ordered[i - 1].b);
      const worst = pairs.reduce((low, p) => Math.min(low, p.score), 1);
      const doubt = pairs.reduce((sum, p) => sum + 1 - p.score, 0) + differs * 0.5;
      const score = Math.max(0, 1 - 2 * doubt / Math.max(2, pairs.length + differs) - missing * 0.06 - (swapped ? 0.02 : 0));

      // How many OTHER members would share the matched words purely by chance?
      let namesakes = people.length;
      for (const p of pairs) namesakes *= (byKey.get(spellingKey(B[p.b])).length - 0.5) / people.length;

      const notes = [];
      if (differs) notes.push('one name is different');
      if (worst < SAME_SPELLING && strong === pairs.length) notes.push('spelling differs');
      else if (worst === SAME_SPELLING) notes.push('spelling variant');
      if (strong < pairs.length) notes.push('initial only');
      if (missing) notes.push('missing middle name');
      if (swapped) notes.push('name order swapped');
      return { score, strong, differs, missing, namesakes, notes };
    }

    const ownersOf = number => new Set((byNumber.get(number) || []).map(i => people[i].id)).size;

    function rank(options) {
      const best = new Map(); // one entry per member ID, even if the file repeats a row
      for (const o of options) {
        const kept = best.get(o.id);
        if (!kept || o.score > kept.score || (o.score === kept.score && o.number && !kept.number)) best.set(o.id, o);
      }
      return [...best.values()].sort((a, b) => b.score - a.score || !!b.number - !!a.number || !!a.clash - !!b.clash);
    }

    // Finds the possible members for one person. `wide` also returns weak
    // candidates that share a single name, for when someone searches by hand.
    function find(person, wide) {
      const tokens = nameTokens(person), numbers = idNumbers(person);
      const shared = new Map();
      const add = (index, n) => shared.set(index, (shared.get(index) || 0) + n);
      tokens.forEach((t, i) => {
        const seen = new Set();
        for (const other of similarTokens(t).keys()) for (const index of byToken.get(other)) seen.add(index);
        seen.forEach(index => add(index, 1));
        (byJoined.get(spellingKey(t)) || []).forEach(index => add(index, 2));
        if (i > 0) (byKey.get(spellingKey(tokens[i - 1] + t)) || []).forEach(index => add(index, 2));
      });
      const hasInitial = tokens.some(t => t.length === 1);
      const options = [];
      const considered = new Set();
      const consider = index => {
        if (considered.has(index)) return;
        considered.add(index);
        const p = people[index], c = compare(tokens, p), types = Object.keys(numbers).filter(t => p.numbers[t]);
        const same = types.find(t => p.numbers[t] === numbers[t]);
        const owners = same ? ownersOf(numbers[same]) : 0;
        // A number that several members carry says nothing, for or against.
        const clash = same ? undefined : types.find(t => ownersOf(p.numbers[t]) === 1);
        if (same) c.notes.unshift(`same ${ID_LABEL[same]}${owners > 1 ? ` (but ${owners} members have it)` : ''}`);
        if (clash) c.notes.unshift('different ' + ID_LABEL[clash]);
        options.push({ id: p.id, member: p.member, ...c, number: owners === 1 ? same : undefined, clash });
      };
      for (const [index, count] of shared) {
        if (count >= 2 || wide || tokens.length === 1 || hasInitial || people[index].tokens.length === 1
          || people[index].tokens.some(t => t.length === 1)) consider(index);
      }
      for (const number of Object.values(numbers)) {
        if (ownersOf(number) === 1) byNumber.get(number).forEach(consider);
      }
      return { person, numbers, options: rank(options) };
    }

    // Decides one row from the members still available to it.
    function judge(options, isBackedUp, threshold) {
      const best = options[0];
      const numberOwner = options.find(isBackedUp);
      const label = numberOwner && ID_LABEL[numberOwner.number];
      const shown = [...new Set([...(numberOwner && numberOwner.strong ? [numberOwner] : []), ...options])].slice(0, MAX_OPTIONS);
      const ask = reason => ({ status: 'review', reason, options: shown });
      const elsewhere = numberOwner && !numberOwner.strong ? `${label} is on a different person's record (${numberOwner.id})` : '';

      if (!best || best.score < ASK_FLOOR) {
        if (numberOwner && numberOwner.strong) return ask(`The ${label} matches, but only part of the name does`);
        return { status: 'notfound', reason: ['No similar name in the member file', elsewhere].filter(Boolean).join('. '), options: [] };
      }

      // Every word fits, and the number agrees: that settles close calls between namesakes.
      const fits = o => o.strong >= 2 && !o.differs && o.score >= ASK_FLOOR && best.score - o.score < CLOSE_CALL;
      const pick = numberOwner && fits(numberOwner) ? numberOwner : best;
      const accept = () => ({ status: 'auto', best: pick, options: shown,
        reason: [[...(pick.score === 1 ? ['exact name'] : []), ...pick.notes].join(', '), elsewhere].filter(Boolean).join('. ') });
      if (pick === numberOwner) return accept();

      if (numberOwner && numberOwner.strong) return ask(`The name and the ${label} point to different members`);
      const rivals = options.filter(o => o !== pick && pick.score - o.score < CLOSE_CALL && (pick.score < 1 || o.score === 1));
      if (rivals.length) return ask(`${rivals.length + 1} members fit this name equally well`);
      if (pick.strong < 2) return ask('Only one full name to go on');
      if (pick.differs) return ask('One of the names is different');
      if (pick.clash && (pick.score < 1 || pick.namesakes > COMMON_NAME)) {
        return ask(`${pick.score === 1 ? 'Same' : 'Similar'} name, but a different ${ID_LABEL[pick.clash]}`);
      }
      if (pick.missing && pick.namesakes > COMMON_NAME) return ask('A middle name is missing and this is a common name');
      if (pick.score < threshold) return ask('Below your confidence threshold: ' + pick.notes.join(', '));
      return accept();
    }

    // Decides every row together, so a member already identified beyond doubt on
    // one row is not offered as a rival on another. `rowsAllowed(id)` says how many
    // rows one member may have; normally one.
    function decide(found, threshold, rowsAllowed = () => 1) {
      const timesListed = new Map();
      found.forEach(f => new Set(Object.values(f.numbers)).forEach(n => timesListed.set(n, (timesListed.get(n) || 0) + 1)));
      const backing = f => o => !!o.number && timesListed.get(f.numbers[o.number]) === 1;

      const takenBy = new Map();
      found.forEach((f, row) => {
        const r = judge(f.options, backing(f), threshold);
        if (r.status === 'auto' && (backing(f)(r.best) || (r.best.score === 1 && !r.best.clash))) push(takenBy, r.best.id, row);
      });

      const results = found.map((f, row) => {
        const free = f.options.filter(o => !takenBy.has(o.id) || takenBy.get(o.id).includes(row));
        const result = judge(free, backing(f), threshold);
        if (result.status === 'notfound' && f.options.some(o => o.score >= 0.8)) {
          return { status: 'review', reason: 'This member ID already went to another row', options: f.options.slice(0, MAX_OPTIONS) };
        }
        return result;
      });

      // One member, one row: keep the clearly stronger match, ask about the rest.
      const rowsById = new Map();
      results.forEach((r, row) => { if (r.status === 'auto') push(rowsById, r.best.id, row); });
      for (const [id, rows] of rowsById) {
        if (rows.length <= rowsAllowed(id)) continue;
        const strength = row => results[row].best.score + (backing(found[row])(results[row].best) ? 1 : 0);
        const top = Math.max(...rows.map(strength));
        const winners = rows.filter(row => strength(row) === top);
        for (const row of rows) {
          if (winners.length === 1 && row === winners[0]) continue;
          results[row] = { status: 'review', reason: `${rows.length} rows on your list lead to this member ID`, options: results[row].options };
        }
      }
      return results;
    }

    const search = person => find(person, true).options.slice(0, MAX_OPTIONS);

    // Free-text search by a person: part of an ID, or any part of a name.
    function lookup(text) {
      const wanted = text.toLowerCase().trim();
      const byId = /\d/.test(wanted) ? people.filter(p => p.id.toLowerCase().includes(wanted)).slice(0, MAX_OPTIONS) : [];
      if (byId.length) return byId.map(p => ({ id: p.id, member: p.member, score: 1, notes: [] }));
      return search({ first: text });
    }

    return { find: person => find(person, false), search, lookup, decide };
  }

  const api = { createMatcher, nameTokens, spellingKey, editDistance };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HedgeMatcher = api;
})(typeof window !== 'undefined' ? window : globalThis);
