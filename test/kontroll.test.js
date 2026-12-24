import test from 'node:test';
import assert from 'node:assert/strict';
import { kontroller } from '../src/kontroll.js';
import { summarize } from '../src/partifin.js';
const naa = Date.parse('2026-12-24');
const vot = (tittel, x = {}) => ({ d: '2026-12-18', tittel, tema: 'Stor bokstav A', for: 52, mot: 49, borte: 68, pos: { A: 'F', H: 'M' }, ...x });

test('kontroll: samme votering talt per sak gir varsel', () => {
  const r = kontroller({ stemmer: { voteringer: ['a', 'b', 'c', 'd', 'e'].map(t => vot(t)) } }, null, naa);
  assert.ok(r.some(x => /talt flere ganger/.test(x)));
  assert.deepEqual(kontroller({ stemmer: { voteringer: [vot('a'), vot('b', { for: 50, mot: 51 })] } }, null, naa), []);
});
test('kontroll: like linjer, hopp, framtid, kode i tekst og umulige tall', () => {
  const t = { rep: 'X', d: '2026-11-01', k: 'K', sel: 'Prøve', ant: 5, ver: 10 }, L = n => [...Array(n)].map((_, i) => ({ ...t, ant: i }));
  assert.match(kontroller({ trades: [t, t] }, null, naa)[0], /1 av 2 linjer/);
  assert.match(kontroller({ trades: L(10) }, { trades: L(40) }, naa)[0], /fra 40 til 10/);
  assert.match(kontroller({ trades: [{ ...t, d: '2027-05-01' }] }, null, naa)[0], /fram i tid/);
  const r = kontroller({ reps: [{ navn: 'Kari Nordmann undefined' }] }, null, naa);
  assert.equal(r.length, 2); assert.ok(!r.join().includes('Kari'), 'aldri navn i loggen');
});
test('partipenger: skrivevarianter av samme giver slås sammen, ulike avdelinger ikke', () => {
  const g = (donator, sum) => ({ parti: 'FrP', aar: 2025, donator, sum, address: 'Gate 1 0150 OSLO' });
  const d = summarize([g('Aksjon for Borgerlig Valgseier', 10), g('Aksjins for borgerlig valgseier', 12), g('Fagforbundet avdeling 123 Oslo', 5), g('Fagforbundet avdeling 124 Oslo', 6)]);
  assert.deepEqual(d.givere.map(x => x.sum), [22, 6, 5]);
  assert.deepEqual(d.partier.FrP.topp.map(x => x.sum), [22, 6, 5]);
});
