import test from 'node:test';
import assert from 'node:assert/strict';
import { etatNavn, gjenkjenn, styreRad } from '../src/styring.js';
import { kompakt, summer, levNavn, orgnr } from '../src/kontrakter.js';
import { fodselsdatoIso } from '../src/stortinget.js';
import { repIndex, finnRep } from '../src/brreg.js';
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
  const n = x => kompakt({ 'publication-number': '1-2026', 'publication-date': '2026-01-01Z', 'buyer-name': { eng: ['X kommune'] }, 'winner-name': { eng: ['Test AS'] }, 'winner-identifier': ['913054210'], ...x });
  assert.equal(n({ 'result-value-notice': '5000000', 'result-value-cur-notice': 'NOK' }).b, 5000000); assert.equal(n({ 'result-value-notice': '5000000', 'result-value-cur-notice': 'EUR' }).b, 0); assert.equal(n({ 'result-value-notice': '99999999999999', 'result-value-cur-notice': 'NOK' }).b, 0); assert.equal(n({ 'result-value-notice': '1', 'result-value-cur-notice': 'NOK' }).b, 0);
  assert.equal(n({ 'winner-name': { eng: ['Kari Nordmann'] } }), null); assert.equal(kompakt({ 'publication-number': 'x' }), null);
  const S = summer([n({ 'result-value-notice': '5000000', 'result-value-cur-notice': 'NOK' })]); assert.deepEqual(S.lev, [['913054210', 'Test AS', 1, 5000, 1, '2026-01-01']]);
});
test('statsrådenes møter: bare organisasjoner, aldri navn på privatpersoner', () => {
  const T = { 'Energiministeren møter Fornybar Norge': ['Fornybar Norge'], 'Kommunal- og distriktsministeren møter FFO og NHF': ['FFO', 'NHF'], 'Justis- og beredskapsministeren i møte med Harstad kommune om beredskap': ['Harstad kommune'], 'Barne- og familieministeren besøkjer Røde Kors sitt familiesenter': ['Røde Kors'], 'Energiministeren har møte med El og IT Forbundet': ['El og IT Forbundet'], 'Samferdselsministeren møter Kari Nordmann og NAF': ['NAF'], 'Helse- og omsorgsministeren møter Investinor AS': ['Investinor AS'] };
  for (const [t, m] of Object.entries(T)) assert.deepEqual(tolk(t)?.mot, m, t);
  assert.equal(tolk('Statsministeren besøkjer Sørlandet sjukehus').v, 1); assert.equal(tolk('Energiministeren møter KS').v, undefined);
  for (const t of ['Statsministeren møter Kari Nordmann', 'Energiministeren er i Stortinget', 'Utanriksministeren møter Singapore sin utanriksminister', 'Kulturministeren møter Ola Nordmann (også kjent som test1)', 'Energiministeren tar imot Effektstudien']) assert.equal(tolk(t), null, t);
  assert.equal(lesStrom('<item><title>X</title><link>https://www.regjeringen.no/a/id1/</link><pubDate>Mon, 21 Dec 2026 00:00:00 +0100</pubDate></item><item><title>Y</title><link>https://ond.example/id2/</link><pubDate>Mon, 21 Dec 2026 00:00:00 +0100</pubDate></item>').length, 1);
  assert.equal(lesStrom('<item><title>X</title><link>https://www.regjeringen.no/a/id1/</link><pubDate>Mon, 21 Dec 2026 00:00:00 +0100</pubDate></item>')[0].d, '2026-12-21', 'norsk dato');
});
test('fødselsdatoer fra Stortinget: sommertid i år uten sommertid gir ikke dagen før', () => {
  for (const [s, d] of Object.entries({ '-292384800000+0200': '1960-09-26', '52005600000+0200': '1971-08-26', '561765600000+0200': '1987-10-21', '281314800000+0100': '1978-12-01', '461282400000+0200': '1984-08-14' })) assert.equal(fodselsdatoIso(`/Date(${s})/`), d);
  assert.equal(fodselsdatoIso('/Date(281314800000)/'), '1978-12-01'); assert.equal(fodselsdatoIso(null), '');
  const idx = repIndex([{ id: 'X', fornavn: 'Ine Marie', etternavn: 'Test Søreide', fodselsdato: '1976-05-02' }]);
  assert.equal(finnRep(idx, { fornavn: 'Ine Marie', etternavn: 'Søreide', fodselsdato: '1976-05-02' }), 'X'); assert.equal(finnRep(idx, { fornavn: 'Kari', etternavn: 'Søreide', fodselsdato: '1976-05-02' }), undefined); assert.equal(finnRep(idx, { fornavn: 'Ine Marie', etternavn: 'Søreide', fodselsdato: '1976-05-03' }), undefined);
});
test('kontrakter: beløp med for mange nuller regnes ikke med', () => {
  const n = x => kompakt({ 'publication-number': '1-2026', 'publication-date': '2026-01-01Z', 'buyer-name': { eng: ['X kommune'] }, 'winner-name': { eng: ['Test AS'] }, 'result-value-cur-notice': 'NOK', ...x });
  const feil = n({ 'result-value-notice': '9800000000', 'BT-271-Procedure': '9800000', 'estimated-value-lot': ['4400000', '500000'] }); assert.deepEqual([feil.b, feil.x], [0, 1]);
  assert.equal(n({ 'result-value-notice': '9800000000', 'BT-271-Procedure': '9000000000' }).b, 9800000000); assert.equal(n({ 'result-value-notice': '2000000000' }).x, 1, 'milliardbeløp uten kontrolltall'); assert.equal(n({ 'result-value-notice': '20000000' }).b, 20000000);
  assert.deepEqual(summer([feil]).rader[0].slice(5), [0, 0, 0, 1]);
});
test('kontrakter: samme selskap samles, ulike selskaper holdes fra hverandre', () => {
  const T = { 'Atea AS (Hovedenhet)': 'Atea AS', 'NCC NORGE AS (Building)': 'NCC NORGE AS', 'Mesta as': 'Mesta AS', 'Test AS v/ Ola Nordmann': 'Test AS', 'Kinect Energy AS Avd Oslo': 'Kinect Energy AS', 'Oslo kommune v/ Plan- og bygningsetaten': 'Oslo kommune v/ Plan- og bygningsetaten' };
  for (const [a, b] of Object.entries(T)) assert.equal(levNavn(a), b);
  assert.equal(orgnr('NO 958 935 420 MVA'), '958935420'); assert.equal(orgnr('611800513'), '', 'utenlandsk'); assert.equal(orgnr('813428909'), '', 'feil kontrollsiffer');
  const r = (id, v) => ({ id, d: '2026-01-0' + id[0], t: 'T', k: 'X kommune', kn: '', v, b: 1e6 });
  const S = summer([r('1-2026', [['913054210', 'Atea AS']]), r('2-2026', [['', 'ATEA AS']]), r('3-2026', [['913054210', 'Annet Firma AS']]), r('4-2026', [['913054210', 'Atea AS']]), r('5-2026', [['', 'Idé House AS'], ['', 'Ide House AS']])]);
  assert.deepEqual(S.lev.map(l => [l[0], l[1], l[2]]).sort((a, b) => b[2] - a[2]), [['913054210', 'Atea AS', 3], ['', 'Idé House AS', 1], ['', 'Annet Firma AS', 1]].sort((a, b) => b[2] - a[2]));
  assert.equal(S.lev.find(l => /House/.test(l[1]))[3], 1000, 'to skrivemåter er én leverandør');
  const F = summer([...'123456'].map((i) => r(i + '-2026', [[i === '1' ? '958935420' : '913054210', 'Norconsult AS']])), new Map([['958935420', 'Oslo kommune']])); assert.equal(F.lev[0][0], '913054210', 'ett feilført nummer slår ikke det vanlige');
});
