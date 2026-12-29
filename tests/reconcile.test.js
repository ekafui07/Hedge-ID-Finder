// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { createReconciler } = require('../reconcile.js');

const person = (name, extra) => {
  const [first, other, last] = name.split('/');
  return { first, other, last, salary: 1000, ...extra };
};
const people = rows => rows.map(([name, extra]) => person(name, extra));

// Returns one line per new row: status, member ID, and last month's row number (if any).
function compare({ last = [], list, members = [] }) {
  const lastMonth = people(last);
  const r = createReconciler(lastMonth, people(members));
  const listed = people(list), matches = r.match(listed, 0.85);
  const links = r.link(matches.map((m, i) => ({ ...m, person: listed[i] })));
  return matches.map((m, i) => ({
    status: m.status, id: links[i].id, reason: m.reason, options: m.options,
    lastRow: links[i].before ? r.lastMonth.indexOf(links[i].before) : null,
  }));
}
const brief = r => [r.status, r.id, r.lastRow];

test('someone on last month\'s schedule keeps their ID', () => {
  const [r] = compare({ last: [['Kwame//Mensah', { id: 'A1' }]], list: [['Kwami//Mensa']] });
  assert.deepEqual(brief(r), ['auto', 'A1', 0]);
});

test('a new employee gets an ID from the member file', () => {
  const [r] = compare({ last: [['Kwame//Mensah', { id: 'A1' }]], list: [['Esi//Quaye']], members: [['Esi//Quaye', { id: 'A2' }]] });
  assert.deepEqual(brief(r), ['auto', 'A2', null]);
});

test('last month\'s schedule wins over a namesake elsewhere in the member file', () => {
  const members = [['Kofi//Mensah', { id: 'A1' }], ['Kofi//Mensah', { id: 'A9' }]];
  const [r] = compare({ last: [['Kofi//Mensah', { id: 'A1' }]], list: [['Kofi//Mensah']], members });
  assert.deepEqual(brief(r), ['auto', 'A1', 0]);
});

test('an ID missing last month is looked up in the member file', () => {
  const last = [['Esi//Quaye', { id: 'NOT FOUND' }]];
  assert.deepEqual(brief(compare({ last, list: [['Esi//Quaye']], members: [['Esi//Quaye', { id: 'A2' }]] })[0]), ['auto', 'A2', 0]);
  assert.deepEqual(brief(compare({ last, list: [['Esi//Quaye']] })[0]), ['notfound', null, 0]);
});

test('two people with the same name are a question, the one with the same salary listed first', () => {
  const last = [['Kofi//Mensah', { id: 'A1', salary: 1000 }], ['Kofi//Mensah', { id: 'A2', salary: 3000 }]];
  const [r] = compare({ last, list: [['Kofi//Mensah', { salary: 3000 }]] });
  assert.equal(r.status, 'review');
  assert.deepEqual(r.options.map(o => o.id), ['A2', 'A1']);
});

test('a member with two rows last month may have two rows again, paired by salary', () => {
  const last = [['Kofi//Mensah', { id: 'A1', salary: 1000 }], ['Kofi//Mensah', { id: 'A1', salary: 3000 }]];
  const rows = compare({ last, list: [['Kofi//Mensah', { salary: 2900 }], ['Kofi//Mensah', { salary: 1000 }]] });
  assert.deepEqual(rows.map(brief), [['auto', 'A1', 1], ['auto', 'A1', 0]]);
});

test('a member with one row last month but two now is a question', () => {
  const rows = compare({ last: [['Kofi//Mensah', { id: 'A1' }]], list: [['Kofi//Mensah'], ['Kofi//Mensah']] });
  assert.deepEqual(rows.map(r => r.status), ['review', 'review']);
});

test('a shared ID number does not carry an ID to someone else', () => {
  const nat = 'GHA-712345678-1';
  const [r] = compare({ last: [['Ama//Owusu', { id: 'A1', nat }]], list: [['Kofi//Darko', { nat }]] });
  assert.deepEqual(brief(r), ['notfound', null, null]);
});
