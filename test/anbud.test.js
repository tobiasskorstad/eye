// Åpne anbud og kontrakter som går ut (Pro). Skrivemåtene er de TED bruker i søke-API-et.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { konkurranse, sluttdato, samleAnbud, iBransje, anbudKalendere, fylkene, prisvekt, overskrift, FYLKER } from '../src/anbud.js';
import { varighet, cpvKode, antallTilbud, tidFelt, kjopVis, rydd } from '../src/kontrakter.js';

const { bransjer, grupper } = JSON.parse(fs.readFileSync(new URL('../content/bransjer.json', import.meta.url), 'utf8'));
const K = x => konkurranse({ 'publication-number': '1-2026', 'publication-date': '2026-12-01+01:00', 'title-proc': { nor: ['Renhold av skoler'] }, 'buyer-name': { nor: ['Oslo kommune v/ Kari Nordmann'] }, 'buyer-identifier': ['958935420'], 'deadline-receipt-tender-date-lot': ['2027-01-10+01:00', '2027-01-15+01:00'], ...x });

test('anbud: varighet, varekode og antall tilbud leses på alle formene TED bruker', () => {
  assert.equal(varighet(['48'], ['MONTH']), 48); assert.equal(varighet([2, 4], ['YEAR', 'YEAR']), 48); assert.equal(varighet([{ value: '24', unit: 'MONTH' }]), 24); assert.equal(varighet(['730'], ['DAY']), 24);
  assert.equal(varighet(['9999'], ['MONTH']), 0, 'skrivefeil'); assert.equal(varighet(null), 0);
  assert.equal(cpvKode(['45343000', '50700000', '50700000']), '50700000'); assert.equal(cpvKode(undefined), '');
  assert.equal(antallTilbud(['tenders', 't-sme', 'tenders'], [3, 2, 4]), 3.5); assert.equal(antallTilbud(['tenders'], [1, 2]), 0, 'uklart hva tallene gjelder');
});
test('anbud: en konkurranse leses uten kontaktperson, og beløp bare i kroner', () => {
  const k = K({ 'estimated-value-proc': 12e6, 'estimated-value-cur-proc': 'NOK', 'document-url-lot': ['javascript:alert(1)', 'https://eks.example/1'] });
  assert.equal(k.k, 'Oslo kommune'); assert.equal(k.f, '2027-01-15'); assert.equal(k.b, 12e6); assert.equal(k.u, 'https://eks.example/1');
  assert.equal(K({ 'estimated-value-proc': 12e6, 'estimated-value-cur-proc': 'EUR' }).b, 0); assert.equal(K({ 'estimated-value-proc': 12e6 }).b, 0);
  assert.equal(konkurranse({ 'publication-number': 'x' }), null);
});
test('anbud: sluttdatoen er den oppgitte, ellers regnet ut fra varigheten', () => {
  assert.deepEqual(sluttdato({ d: '2025-01-10', e: '2027-03-01' }), { d: '2027-03-01', b: 0, f: 0 });
  assert.deepEqual(sluttdato({ d: '2025-01-10', kd: '2025-01-05', fo: 0 }, { m: 24, fo: 2 }), { d: '2027-01-05', b: 1, f: 2 });
  assert.equal(sluttdato({ d: '2025-01-10' }, null), null, 'vi gjetter ikke'); assert.equal(sluttdato({ d: '2025-01-10', e: '2024-01-01' }), null, 'slutt før start er feil');
});
test('anbud: vinner og konkurranse kobles, og avgjorte konkurranser er ikke åpne', () => {
  const C = [K({ 'publication-number': '1-2026', 'procedure-identifier': 'a', 'duration-period-value-lot': ['36'], 'duration-period-unit-lot': ['MONTH'] }), K({ 'publication-number': '2-2026', 'procedure-identifier': 'b' }), K({ 'publication-number': '3-2026', 'publication-date': '2026-12-10Z', 'procedure-identifier': 'b', 'deadline-receipt-tender-date-lot': ['2027-02-01Z'] }), K({ 'publication-number': '4-2026', 'procedure-identifier': 'c', 'deadline-receipt-tender-date-lot': ['2026-12-05Z'] })];
  const S = samleAnbud(C, { '9-2026': { d: '2026-12-20', p: 'a', c: '90911200', nt: 1 } }, '2026-12-29');
  assert.deepEqual(S.aapne.map(x => [x.id, x.f]), [['3-2026', '2027-02-01']], 'bare den nyeste kunngjøringen av en åpen konkurranse');
  assert.deepEqual(S.slutt['9-2026'], ['2029-12-20', 1, 0]); assert.equal(S.cpv['9-2026'], '90911200'); assert.equal(S.bud['9-2026'], 1);
});
test('anbud: bransjene treffer på varekode og på ord, og får hver sin kalender', () => {
  const b = n => bransjer.find(x => x.navn === n);
  assert.ok(iBransje(b('Renhold'), 'Avtale', '90911200')); assert.ok(iBransje(b('Renhold'), 'Renholdstjenester', '')); assert.ok(!iBransje(b('Datautstyr og nettverk'), 'Spcialt utstyr', '')); assert.ok(iBransje(b('Datautstyr og nettverk'), 'Kjøp av PC og skjermer', ''));
  assert.equal(new Set(bransjer.map(x => x.navn)).size, bransjer.length); for (const x of bransjer) for (const k of x.cpv) assert.ok(/^\d{2,4}$/.test(k) && grupper[k.slice(0, 2)], `${x.navn} ${k}`);
  const kal = anbudKalendere({ bransjer, hentet: '2026-12-29T03:00:00.000Z', aapne: [{ id: '3-2026', f: '2027-02-01', t: 'Renhold, vask; skoler', k: 'Oslo kommune', c: '' }] }), r = kal.find(x => x.navn === 'Renhold');
  assert.equal(r.fil, 'kalender/anbud-renhold.ics'); assert.equal(r.n, 1); assert.match(r.ics, /DTSTART;VALUE=DATE:20270201\r\nDTEND;VALUE=DATE:20270202/); assert.match(r.ics, /SUMMARY:Tilbudsfrist: Renhold\\, vask\\; skoler/); assert.ok(r.ics.endsWith('END:VCALENDAR\r\n'));
});
test('anbud: tomme felt tar ikke plass', () => assert.deepEqual(tidFelt({}), {}));
test('anbud: navn på oppdragsgivere skrives som vanlige navn', () => {
  assert.equal(kjopVis('SYKEHUSINNKJØP HF'), 'Sykehusinnkjøp HF'); assert.equal(kjopVis('Møre og Romsdal Fylkeskommune'), 'Møre og Romsdal fylkeskommune'); assert.equal(kjopVis('Oslo kommune v/ Økonomi- Og Forvaltningsetaten'), 'Oslo kommune v/ Økonomi- og Forvaltningsetaten'); assert.equal(kjopVis('Direktoratet For Forvaltning Og Økonomistyring'), 'Direktoratet for Forvaltning og Økonomistyring'); assert.equal(rydd('Berg &amp;amp; Dal AS'), 'Berg & Dal AS');
  const r = n => bransjer.find(x => x.navn === 'Renhold') && iBransje(bransjer.find(x => x.navn === 'Renhold'), 'x', n); assert.ok(r('98310000') && r('90919000')); assert.ok(!r('98371100') && !r('90922000'), 'bårebiler og skadedyr er ikke renhold');
});
test('anbud: sted og prisvekt leses, og er tomme når kunngjøringen ikke er klar', () => {
  const f = n => fylkene(n).map(i => FYLKER[i]);
  assert.deepEqual(f({ 'place-of-performance': ['NOR', 'NO0A1'] }), ['Rogaland']); assert.deepEqual(f({ 'place-of-performance': ['NO0A', 'NO0A2'] }), ['Vestland'], 'fylket går foran landsdelen');
  assert.deepEqual(f({ 'place-of-performance': ['NO082'] }), ['Østfold', 'Akershus', 'Buskerud'], 'gamle Viken'); assert.deepEqual(f({ 'place-of-performance': ['NOR'] }), []); assert.deepEqual(f({ 'place-of-performance': ['SE110'] }), []);
  assert.deepEqual(f({ 'place-of-performance': ['NOR'], 'buyer-name': { eng: ['Bodø municipality'] }, 'buyer-country-sub': ['NO071'] }), ['Nordland']); assert.deepEqual(f({ 'buyer-name': { eng: ['Statsbygg'] }, 'buyer-country-sub': ['NO081'] }), [], 'en statlig etat i Oslo kjøper for hele landet');
  const v = (t, n) => prisvekt({ 'award-criterion-type-lot': t, 'award-criterion-number-lot': n });
  assert.equal(v(['price', 'quality'], ['40', '60']), 40); assert.equal(v(['cost', 'quality', 'quality', 'price', 'quality'], ['30', '50', '20', '30', '70']), 30, 'to deler med samme vekt'); assert.equal(v(['price', 'quality', 'price', 'quality'], ['30', '70', '50', '50']), null, 'delene vektes ulikt'); assert.equal(v(['price', 'quality'], ['1', '2']), null, 'rangering, ikke prosent'); assert.equal(v(['price'], []), null);
});
test('anbud: norsk overskrift med den mest presise varegruppen', async () => {
  const { grupper } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../content/bransjer.json', import.meta.url), 'utf8'));
  assert.equal(overskrift(grupper, '98310000', 'Moss kommune', 'Laundry'), 'Vaskeri for Moss kommune'); assert.equal(overskrift(grupper, '90910000', 'X', 'y'), 'Renhold for X'); assert.equal(overskrift(grupper, '', 'X', 'Title'), 'Title'); assert.equal(overskrift(grupper, '45214200', 'X', 'y'), 'Skole- og barnehagebygg for X');
});
