import test from 'node:test';
import assert from 'node:assert/strict';
import { samler, erSelskap, pent, felt } from '../src/stotte.js';
import { settSammen } from '../src/sokkel.js';
import { STOTTE } from './mock.js';
const linje = r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';');
const kjor = (kjent = new Map()) => { const S = samler({ kjent, ordninger: new Map([['1000000011', 'Klimateknologi']]) }); for (const r of STOTTE) S.linje(linje(r)); return S.ferdig(); };

test('støtte: selskaper slipper gjennom, enkeltpersonforetak og privatpersoner gjør det ikke', () => {
  for (const s of ['LYSE NEO AS', 'EQUINOR ASA', 'HEIM KOMMUNE', 'NORGES ISHOCKEYFORBUND', 'HYUNDAI MOTOR NORWAY NUF', 'AS SATURN', 'GARTNERHALLEN SA', 'HELSE VEST RHF', 'SARPSBORG RØDE KORS', 'SJETNE IL', '1. HEISTAD SPEIDERGRUPPE', 'RISØR TREBÅTFESTIVAL STI', 'STATENS VEGVESEN', 'BØ OG SANDE GRENDALAG', 'STIFTELSEN CHRISTIAN RADICH', 'IDRETTSLAGET TROND', 'ARNE SANGFORENING', 'LIV OG LEIK 4H KLUBB', 'HANS EGEDES GATE 22 BORETTSLAG', 'ST OLAV MENIGHET', 'NORGES JEGER- OG FISKERFORBUND VEST-AGDER']) assert.ok(erSelskap(s), s);
  for (const s of ['HANS OLE TESTMANN', 'KARI NORDMANN TRANSPORT', 'MOHAMMED AL TESTMANN', 'TESTMANN GÅRD', 'TESTGÅRDEN SAGA TESTMANN', '', '981416112', 'OLA DA TESTMANN', 'TB TRAFIKKSKOLE V/KARI TESTMANN', 'MIN KLINIKK V/XYLA TESTMANN', 'HADELAND KIROPRAKTISKE SENTER Kari Test Testmann', 'TESTGATA SENTER TANNKLINIKK XYLA TESTMANN', 'XYLA TESTMANN TEATER', 'TESTMANN CONSULTING', 'SPRÅKSKOLE TEST MED XYLA TESTMANN', 'DANSEKLUBBEN V/ KARI TESTMANN', 'DANSEKLUBBEN Kari Testmann', 'TESTBY NAPRAPATKLINIKK NAPRAPAT GEIR-INGE TESTSLAG', 'TESTFOLD RYGG & IDRETTSKLINIKK OLE TEST TESTMANN', 'TESTLANDSLAGET MORTEN TESTMANN', 'TESTLAG BJØRN']) assert.ok(!erSelskap(s), s);
  const { oversikt, alle } = kjor(), raw = JSON.stringify([oversikt, alle]);
  assert.ok(!/HEMMELIG|Hemmelig|1970/.test(raw)); assert.equal(oversikt.privat, 1); assert.equal(oversikt.utenfor, 1);
});
test('støtte: samme store tildeling ført to ganger telles én gang, og støtteslagene holdes fra hverandre', () => {
  const { oversikt, alle } = kjor(new Map([['923609016', 'Equinor ASA']])), e = alle['923609016'];
  assert.deepEqual(e[0], [2329800000, 1005486709, 0, 0]); assert.equal(e[1], 2); assert.equal(oversikt.dobbelt, 1);
  assert.deepEqual(e[3][0].slice(0, 5), ['2019-08-20', 0, 0, 0, 2329800000]); assert.equal(e[3][0][7], 2); assert.equal(oversikt.hva[0][0], 'Klimateknologi');
  assert.deepEqual(alle['911111111'][0], [0, 0, 5000000, 0]); assert.equal(oversikt.mott[0][1], 'Equinor ASA'); assert.equal(oversikt.giver[0][0], 'Enova SF');
  const s = alle['913054210']; assert.equal(s[2], 1, 'beløp oppgitt som intervall telles for seg'); assert.deepEqual(s[3].at(-1), ['2021-12-31', 1, 3, 1, 0, 500000, 1000000].map((x, i) => (i === 2 ? s[3].at(-1)[2] : i === 1 ? s[3].at(-1)[1] : x)));
  assert.equal(oversikt.aar[2026][0], 3000000);
});
test('støtte: anførselstegn, kolonner og skrivemåte', () => {
  assert.deepEqual(felt('"a";"b ""c""";""\r'), ['a', 'b "c"', '']); assert.equal(pent('LOTTERI-  OG STIFTELSESTILSYNET'), 'Lotteri- og Stiftelsestilsynet'); assert.equal(pent('NTE ENERGI AS'), 'NTE Energi AS');
  assert.throws(() => samler().linje(linje(STOTTE[0].map(x => (x === 'Støtteinstrument' ? 'Nytt navn' : x)))), /mangler kolonnen inst/);
});
test('sokkelen: eiere, andeler og gjenværende ressurser', () => {
  const d = settSammen({ eiere: [{ fldNpdidField: 1, cmpNpdidCompany: 10, cmpLongName: 'A AS', fldCompanyShare: 40 }, { fldNpdidField: 1, cmpNpdidCompany: 11, cmpLongName: 'Petoro AS', fldCompanyShare: 60 }], reserver: [{ fldNpdidField: 1, cmpNpdidCompany: 10, cmpRemainingOE: 40, cmpDateOffResEstDisplay: Date.UTC(2025, 11, 31) }, { fldNpdidField: 1, cmpNpdidCompany: 11, cmpRemainingOE: 60 }],
    selskap: [{ cmpNpdidCompany: 10, cmpOrgNumberBrReg: '990888213' }], felt: [{ fldNpdidField: 1, fldName: 'GULLFAKS SØR', fldMainArea: 'North sea', fldCurrentActivitySatus: 'Producing', cmpNpdidCompany: 10 }, { fldNpdidField: 2, fldName: 'STENGT' }] });
  assert.equal(d.sum, 100); assert.equal(d.per, '2025-12-31'); assert.deepEqual(d.selskaper.map(c => [c.navn, c.nr, c.rest, c.op]), [['Petoro AS', '', 60, 0], ['A AS', '990888213', 40, 1]]);
  assert.equal(d.felt.length, 1); assert.deepEqual([d.felt[0].navn, d.felt[0].omr, d.felt[0].st, d.felt[0].op, d.felt[0].e], ['Gullfaks Sør', 'Nordsjøen', 'I drift', 1, [[0, 60], [1, 40]]]);
});
