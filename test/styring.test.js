import test from 'node:test';
import assert from 'node:assert/strict';
import { etatNavn, gjenkjenn, styreRad } from '../src/styring.js';
import { kompakt, summer } from '../src/kontrakter.js';
import { tolk, lesStrom } from '../src/kalender.js';

test('etatnavn: vanlig skrift, med stedsnavn og forkortelser', () => {
  const N = { 'BARNE-, UNGDOMS- OG FAMILIEDIREKTORATET': 'Barne-, ungdoms- og familiedirektoratet', 'NORGES VASSDRAGS- OG ENERGIDIREKTORAT (NVE)': 'Norges vassdrags- og energidirektorat (NVE)', 'STATSFORVALTEREN I ØSTFOLD, BUSKERUD, OSLO OG AKERSHUS': 'Statsforvalteren i Østfold, Buskerud, Oslo og Akershus', 'SYSSELMESTEREN PÅ SVALBARD': 'Sysselmesteren på Svalbard', 'UNIVERSITETET I SØRØST-NORGE': 'Universitetet i Sørøst-Norge', 'REGISTERENHETEN I BRØNNØYSUND': 'Registerenheten i Brønnøysund', 'STATSFORVALTAREN I MØRE OG ROMSDAL': 'Statsforvaltaren i Møre og Romsdal', 'EKSPORTFINANSIERING NORGE': 'Eksportfinansiering Norge' };
  for (const [a, b] of Object.entries(N)) assert.equal(etatNavn(a), b);
});
test('politikere kjennes igjen på fødselsdato, tidligere politikere på navn og fødselsår', () => {
  const k = gjenkjenn({ reps: [{ id: 'AA', etternavn: 'Nordmann', fodselsdato: '1970-01-02' }], forrige: [{ id: 'BB', navn: 'Kari Test Hansen', fodt: 1965 }] });
  assert.deepEqual(k({ fornavn: 'Ola', etternavn: 'Nordmann', fodselsdato: '1970-01-02' }), { rep: 'AA' }); assert.deepEqual(k({ fornavn: 'Kari', etternavn: 'Hansen', fodselsdato: '1965-09-09' }), { tid: 'BB' }); assert.deepEqual(k({ fornavn: 'Kari', etternavn: 'Hansen', fodselsdato: '1966-09-09' }), {});
  const r = styreRad('1', [{ kode: 'NEST', fornavn: 'A', etternavn: 'B', fodselsdato: '1980-01-01', valgtAv: '' }, { kode: 'VARA', fornavn: 'C', etternavn: 'D' }], k); assert.deepEqual(r.styre, [{ navn: 'A B', rolle: 'Nestleder' }]);
});
test('kontrakter: feil tall, annen valuta og personer', () => {
  const n = x => kompakt({ 'publication-number': '1-2026', 'publication-date': '2026-01-01Z', 'buyer-name': { eng: ['X kommune'] }, 'winner-name': { eng: ['Test AS'] }, 'winner-identifier': ['911111111'], ...x });
  assert.equal(n({ 'result-value-notice': '5000000', 'result-value-cur-notice': 'NOK' }).b, 5000000); assert.equal(n({ 'result-value-notice': '5000000', 'result-value-cur-notice': 'EUR' }).b, 0); assert.equal(n({ 'result-value-notice': '99999999999999', 'result-value-cur-notice': 'NOK' }).b, 0); assert.equal(n({ 'result-value-notice': '1', 'result-value-cur-notice': 'NOK' }).b, 0);
  assert.equal(n({ 'winner-name': { eng: ['Kari Nordmann'] } }), null); assert.equal(kompakt({ 'publication-number': 'x' }), null);
  const S = summer([n({ 'result-value-notice': '5000000', 'result-value-cur-notice': 'NOK' })]); assert.deepEqual(S.lev, [['911111111', 'Test AS', 1, 5000, 1, '2026-01-01']]);
});
test('statsrådenes møter: bare organisasjoner, aldri navn på privatpersoner', () => {
  const T = { 'Energiministeren møter Fornybar Norge': ['Fornybar Norge'], 'Kommunal- og distriktsministeren møter FFO og NHF': ['FFO', 'NHF'], 'Justis- og beredskapsministeren i møte med Harstad kommune om beredskap': ['Harstad kommune'], 'Barne- og familieministeren besøkjer Røde Kors sitt familiesenter': ['Røde Kors'], 'Energiministeren har møte med El og IT Forbundet': ['El og IT Forbundet'], 'Samferdselsministeren møter Kari Nordmann og NAF': ['NAF'], 'Helse- og omsorgsministeren møter Investinor AS': ['Investinor AS'] };
  for (const [t, m] of Object.entries(T)) assert.deepEqual(tolk(t)?.mot, m, t);
  assert.equal(tolk('Statsministeren besøkjer Sørlandet sjukehus').v, 1); assert.equal(tolk('Energiministeren møter KS').v, undefined);
  for (const t of ['Statsministeren møter Kari Nordmann', 'Energiministeren er i Stortinget', 'Utanriksministeren møter Singapore sin utanriksminister', 'Kulturministeren møter Ola Nordmann (også kjent som test1)', 'Energiministeren tar imot Effektstudien']) assert.equal(tolk(t), null, t);
  assert.equal(lesStrom('<item><title>X</title><link>https://www.regjeringen.no/a/id1/</link><pubDate>Mon, 21 Dec 2026 00:00:00 +0100</pubDate></item><item><title>Y</title><link>https://ond.example/id2/</link><pubDate>Mon, 21 Dec 2026 00:00:00 +0100</pubDate></item>').length, 1);
  assert.equal(lesStrom('<item><title>X</title><link>https://www.regjeringen.no/a/id1/</link><pubDate>Mon, 21 Dec 2026 00:00:00 +0100</pubDate></item>')[0].d, '2026-12-21', 'norsk dato');
});
