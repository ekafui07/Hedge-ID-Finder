// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { createMatcher } = require('../matcher.js');

const person = (name, extra) => {
  const [first, other, last] = name.split('/');
  return { first, other, last, ...extra };
};
// members: { ID: 'First/Other/Last' } or { ID: ['First/Other/Last', { nat, ssnit }] }
function match(members, list, threshold = 0.8) {
  const matcher = createMatcher(Object.entries(members).map(([id, m]) => ({ id, ...person(...[].concat(m)) })));
  return matcher.decide(list.map(p => matcher.find(person(...[].concat(p)))), threshold);
}
const outcome = r => r.status === 'auto' ? r.best.id : r.status;
const one = (members, name, threshold) => outcome(match(members, [name], threshold)[0]);

test('fills in the ID when one member clearly fits', () => {
  const members = { A1: 'Kofi//Mensah', A2: 'Grace//Tetteh' };
  assert.equal(one(members, 'Kofi//Mensah'), 'A1');
  assert.equal(one(members, 'MENSAH//KOFI'), 'A1');
  assert.equal(one(members, 'Mr. Kofi//Mensah '), 'A1');
  assert.equal(one(members, 'Kofi//Mensa'), 'A1');
  assert.equal(one(members, 'Kwame//Darko'), 'notfound');
});

test('knows common spellings of the same Ghanaian names', () => {
  const pairs = ['Kwasi//Boateng=Kwesi//Boatin', 'Kojo//Adjei=Kwadwo//Agyei', 'Adwoa//Boakye=Adjoa//Boachie',
    'Yaw//Danquah=Yaw//Dankwa', 'Esi//Acheampong=Esi//Akyeampong', 'Ali//Mohammed=Ali//Muhammad'];
  for (const pair of pairs) {
    const [member, listed] = pair.split('=');
    assert.equal(one({ A1: member }, listed), 'A1', pair);
  }
});

test('never merges different people with look-alike names', () => {
  for (const pair of ['Yaa//Mensah=Yaw//Mensah', 'Kwasi//Boateng=Kojo//Boateng', 'Kofi//Mensah=Kofi//Manso', 'Akosua//Asante=Akosua//Asamoah']) {
    const [member, listed] = pair.split('=');
    assert.equal(one({ A1: member }, listed), 'notfound', pair);
  }
});

test('asks when two members share the name', () => {
  const [r] = match({ A1: 'Kofi//Mensah', A2: 'Kofi//Mensah' }, ['Kofi//Mensah']);
  assert.equal(r.status, 'review');
  assert.deepEqual(r.options.map(o => o.id).sort(), ['A1', 'A2']);
});

test('the same ID listed twice in the member file is one member', () => {
  const matcher = createMatcher([{ id: 'A1', ...person('Kofi//Mensah') }, { id: 'A1', ...person('Kofi/Yaw/Mensah') }]);
  assert.equal(outcome(matcher.decide([matcher.find(person('Kofi//Mensah'))], 0.8)[0]), 'A1');
});

test('one ID is never given to two rows', () => {
  assert.deepEqual(match({ A1: 'Kofi//Mensah' }, ['Kofi//Mensah', 'Kofi//Mensah']).map(outcome), ['review', 'review']);
  assert.deepEqual(match({ A1: 'Nyameke//Dzokoto' }, ['Nyameke//Dzokoto', 'Nyameke//Dzokotu']).map(outcome), ['A1', 'review']);
});

test('a member already identified on another row is ruled out', () => {
  const members = { A1: 'Ama/Serwaa/Boateng', A2: 'Ama/Konadu/Boateng' };
  assert.deepEqual(match(members, ['Ama/Serwaa/Boateng', 'Ama//Boateng']).map(outcome)[0], 'A1');
  assert.deepEqual(match(members, ['Ama/Serwaa/Boateng', 'Ama//Boateng'])[1].options.map(o => o.id), ['A2']);
});

test('a different middle name, or only an initial and surname, is a question', () => {
  assert.equal(one({ A1: 'Kofi/Yaw/Mensah' }, 'Kofi/Kwame/Mensah'), 'review');
  assert.equal(one({ A1: 'Kofi//Mensah' }, 'K.//Mensah'), 'review');
});

test('an ID number separates members who share a name', () => {
  const members = { A1: ['Kofi//Mensah', { nat: 'GHA-712345678-1' }], A2: ['Kofi//Mensah', { nat: 'GHA-787654321-2' }] };
  assert.equal(one(members, ['Kofi//Mensah', { nat: 'GHA 787654321 2' }]), 'A2');
  assert.equal(one(members, ['Kofi//Mensah', { ssnit: 'GHA-787654321-2' }]), 'A2', 'Ghana Card typed in the SSNIT column');
  assert.equal(one(members, ['Kofi//Mensah', { nat: 'N/A' }]), 'review');
});

test('an ID number never assigns a member on its own', () => {
  const nat = 'GHA-712345678-1';
  assert.equal(one({ A1: ['Ama//Owusu', { nat }] }, ['Ama//Boateng', { nat }]), 'review', 'only half the name fits');
  assert.equal(one({ A1: ['Ama//Owusu', { nat }] }, ['Kofi//Darko', { nat }]), 'notfound', 'the number sits on a stranger');
});

test('a number sitting on the wrong member does not spoil a clear name match', () => {
  const nat = 'GHA-712345678-1';
  const members = { A1: 'Kofi//Darko', A2: ['Ama//Owusu', { nat }] };
  const [r] = match(members, [['Kofi//Darko', { nat }]]);
  assert.equal(outcome(r), 'A1');
  assert.match(r.reason, /different person's record \(A2\)/);
});

test('it asks when the name and the number point to two plausible members', () => {
  const nat = 'GHA-712345678-1';
  assert.equal(one({ A1: ['Ama//Owusu', { nat }], A2: 'Ama//Boateng' }, ['Ama//Boateng', { nat }]), 'review');
});

test('a number that several members carry is ignored', () => {
  const nat = 'GHA-712345678-1', other = 'GHA-799999991-9';
  const members = { A1: ['Kofi//Mensah', { nat }], A2: 'Kofi//Mensah', A3: ['Yaw//Darko', { nat }] };
  assert.equal(one(members, ['Kofi//Mensah', { nat }]), 'review', 'cannot separate namesakes');
  assert.equal(one(members, ['Yaw//Darko', { nat: other }]), 'A3', 'cannot count against a clear name');
});

test('a number repeated on the payroll list is ignored too', () => {
  const nat = 'GHA-712345678-1';
  const members = { A1: ['Kofi//Mensah', { nat }], A2: 'Kofi//Mensah', A3: 'Esi//Quaye' };
  assert.deepEqual(match(members, [['Kofi//Mensah', { nat }], ['Esi//Quaye', { nat }]]).map(outcome), ['review', 'A3']);
});

test('a different number is a question for a common name, a note for a rare one', () => {
  const crowd = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['X' + i, i % 2 ? `Kofi//Zed${'abcdefghijklmnopqrstuvwxyz'[i % 26]}q` : `Yaw/Kwame/Mensah`]));
  const mine = { nat: 'GHA-712345678-1' }, theirs = { nat: 'GHA-799999991-9' };
  assert.equal(one({ ...crowd, A1: ['Kofi//Mensah', mine] }, ['Kofi//Mensah', theirs]), 'review');
  const [rare] = match({ ...crowd, A1: ['Nyameke//Dzokoto', mine] }, [['Nyameke//Dzokoto', theirs]]);
  assert.equal(outcome(rare), 'A1');
  assert.match(rare.reason, /different National ID/);
});

test('a missing middle name is accepted for a rare name, asked about for a common one', () => {
  const crowd = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['X' + i, i % 2 ? `Linda//Surname${'abcdefghijklmnopqrstuvwxyz'[i % 26]}q` : `Yaw/Kofi${i}/Osei`]));
  assert.equal(one({ ...crowd, A1: 'Nyameke/Afua/Dzokoto' }, 'Nyameke//Dzokoto'), 'A1');
  assert.equal(one({ ...crowd, A1: 'Linda/Afua/Osei' }, 'Linda//Osei'), 'review');
});

test('members without an ID are ignored', () => {
  const matcher = createMatcher([{ id: '', ...person('Kofi//Mensah') }]);
  assert.equal(matcher.decide([matcher.find(person('Kofi//Mensah'))], 0.8)[0].status, 'notfound');
});

test('lookup finds members by part of a name or ID', () => {
  const matcher = createMatcher([{ id: 'HPT-104', ...person('Ama//Nkrumah') }, { id: 'HPT-205', ...person('Yaw//Darko') }]);
  assert.deepEqual(matcher.lookup('nkruma').map(o => o.id), ['HPT-104']);
  assert.deepEqual(matcher.lookup('205').map(o => o.id), ['HPT-205']);
});
