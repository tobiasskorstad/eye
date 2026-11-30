// Handler fra forrige stortingsperiode: kobles til dagens representanter og statsråder, ellers «tidligere»,
// og handler som allerede finnes i dagens register telles ikke to ganger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { personsWithTrades, mapArchive } from '../src/registerarkiv.js';
import { diff } from '../src/changes.js';

const tab = rows => `Eier aksjer. Enkelttransaksjoner Dato Kjøp/Salg Selskapsnavn Ansvarsform Eierandel (%) Antall Verdi (NOK) ${rows}`;
const entries = [
  { fornavn: 'Marius Arion', etternavn: 'Nilsen', parti: 'FrP', fylke: 'Aust-Agder', seksjon: 'rep', secs: { 9: tab('29.12.2023 Kjøp Frontline Annet 0 31 10814 22.04.2026 Kjøp Kongsberg Gruppen ASA 0 26 9744') } },
  { fornavn: 'Sivert', etternavn: 'Bjørnstad', parti: 'Frp', fylke: 'Oslo', seksjon: 'rep', secs: { 9: tab('30.06.2025 Salg Bewi ASA 0 3385 76501 26.06.2025 Salg Aker Solutions ASA 0 2552 88771') } },
  { fornavn: 'Jonas', etternavn: 'Gahr Støre', parti: 'A', fylke: '', seksjon: 'regjering', secs: { 9: tab('01.02.2025 Salg Equinor ASA 0 10 3000') } },
  { fornavn: 'Uten', etternavn: 'Handler', parti: 'H', fylke: 'Oslo', seksjon: 'rep', secs: { 9: 'Ingen.' } },
];

test('arkiv: kobling, tidligere politikere og ingen dobbelttelling', () => {
  const persons = personsWithTrades(entries);
  assert.equal(persons.length, 3, 'personer uten handler tas ikke med');
  assert.equal(persons[1].parti, 'FrP', 'partikoder normaliseres');
  const reps = [{ id: 'MARNIL', fornavn: 'Marius Arion', etternavn: 'Nilsen' }];
  const govs = [{ id: 'JGS', navn: 'Jonas Gahr Støre' }];
  const current = [{ rep: 'MARNIL', d: '2026-04-22', k: 'K', sel: 'Kongsberg Gruppen', ant: 26, ver: 9744 }];
  const r = mapArchive(persons, { dato: '2025-06-30', periode: '2021–2025' }, reps, govs, current);
  assert.deepEqual(r.trades.filter(t => t.rep === 'MARNIL').map(t => t.d), ['2023-12-29'], 'handelen som finnes i dagens register telles ikke igjen');
  assert.equal(r.trades.filter(t => t.pep === 'JGS').length, 1, 'statsråd kobles på navn');
  const tid = r.trades.filter(t => t.tid);
  assert.equal(tid.length, 2);
  assert.equal(r.tidligere.length, 1);
  assert.deepEqual(r.tidligere[0], { id: 'tidl-sivert-bjørnstad', navn: 'Sivert Bjørnstad', parti: 'FrP', fylke: 'Oslo', rolle: 'Tidligere stortingsrepresentant', periode: '2021–2025' });
  assert.ok(r.trades.every(t => t.arkiv === 1 && t.reg === '2025-06-30'), 'hver handel merkes med registerdatoen');
});

test('arkiv: gamle handler gir ikke varsler om «nytt»', () => {
  const rep = { id: 'MARNIL', navn: 'Marius Arion Nilsen', parti: 'FrP' };
  const out = diff({ reps: [rep], trades: [] }, { reps: [rep], trades: [{ rep: 'MARNIL', d: '2023-12-29', k: 'K', sel: 'Frontline', ant: 31, arkiv: 1 }] });
  assert.equal(out.length, 0);
});

test('forrige periode: representanter som ikke sitter nå, bare fødselsår', async () => {
  const { formerReps } = await import('../src/stortinget.js');
  const L = formerReps([
    { id: 'AAA', fornavn: 'Ola', etternavn: 'Nordmann', foedselsdato: '/Date(31532400000+0100)/', parti: { id: 'H' }, fylke: { navn: 'Oslo' } },
    { id: 'BBB', fornavn: 'Kari', etternavn: 'Sitter', foedselsdato: '/Date(0)/' },
    { id: 'AAA', fornavn: 'Ola', etternavn: 'Nordmann' },
  ], new Set(['BBB']));
  assert.deepEqual(L, [{ id: 'AAA', navn: 'Ola Nordmann', parti: 'H', fylke: 'Oslo', fodt: 1971 }]);
});
