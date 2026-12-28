// Bistanden: Norads fil leses avtale for avtale, summene blir riktige, og privatpersoner vises aldri med navn.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { noradXml } from './mock.js';
import { navneformer, velgEnhet, skillNorske, avtale, settSammen, formal, gruppe, partnerNavn, erPerson, giverNavn, bitFor, FORMAL, GRUPPE } from '../src/bistand.js';

const lest = noradXml().split('</iati-activity>').filter(x => /<iati-activity[\s>]/.test(x)).map(x => avtale(x.slice(x.search(/<iati-activity[\s>]/)), { fra: 2015, til: 2031 }));
const A = lest.filter(Boolean), { oversikt: B, om } = settSammen(A, { siste: 2025 }), rad = id => B.rader.find(r => r[0] === id), F = i => FORMAL[i][0];

test('hver avtale får land, formål, mottaker og beløp per år', () => {
  assert.equal(lest.length, 6); assert.equal(A.length, 5, 'avtaler uten beløp i årene vi viser, er ikke med');
  assert.deepEqual(B.aar, [2023, 2024, 2025], '2022 er ikke fullstendig i filen og vises ikke'); assert.deepEqual(B.fram, [2026, 2027]);
  const u = rad('UKR-22/0012'); assert.equal(u[1], 'Ukraine Relief & Recovery Trust Fund'); assert.equal(u[2], 'UA'); assert.deepEqual(u[8], [2e6, 2e6, 2.4e6, 1e6], 'beløpene står i tusen kroner'); assert.equal(u[6], -1, 'samme part to ganger er én part');
  assert.equal(B.part[u[5]][0], 'Verdensbanken (IBRD)'); assert.equal(GRUPPE[B.part[u[5]][1]][0], 'bank');
  const m = rad('MWI-23/0001'); assert.equal(B.part[m[5]][0], 'Kirkens Nødhjelp'); assert.equal(B.part[m[6]][0], 'Malawi Ministry of Health'); assert.equal(B.giver[m[7]], 'Norske ambassader'); assert.deepEqual(m[8], [40000, 50000, 60000, 0, 20000]);
  assert.equal(B.tot[2025], 2.4e6 + 60000 + 5e5 + 7e5 + 250); assert.equal(om['MWI-23/0001'], 'Training of nurses.'); assert.ok(!om['QZA-22/0100'], 'beskrivelser som bare gjentar tittelen, lagres ikke');
});

test('formål og mottakere kommer i riktig gruppe', () => {
  assert.equal(F(rad('JD2025-3')[4]), 'flyktninger'); assert.equal(F(rad('QZA-22/0100')[4]), 'kjerne', 'kjernestøtte har ikke noe formål');
  for (const [k, f] of [['72010', 'nodhjelp'], ['31220', 'klima'], ['31120', 'mat'], ['15160', 'styresett'], ['15220', 'fred'], ['23210', 'energi'], ['25010', 'naeringsliv'], ['91010', 'admin'], ['43071', 'mat'], ['43010', 'flere'], ['99810', 'uspes'], ['', 'uspes']]) assert.equal(F(formal(k)), f, k);
  for (const [k, g] of [['41114', 'fn'], ['44001', 'bank'], ['46015', 'bank'], ['42000', 'multi'], ['47122', 'multi'], ['11000', 'offentlig'], ['12000', 'mottaker'], ['22000', 'norsk'], ['21016', 'annen'], ['23000', 'annen'], ['51000', 'forskning'], ['60000', 'privat']]) assert.equal(GRUPPE[gruppe(k)][0], g, k);
  assert.deepEqual(partnerNavn('JD', '11000'), ['Justisdepartementet', 'JD']); assert.deepEqual(partnerNavn('AID - Action in Development', '23000'), ['Action in Development (AID)', 'AID - Action in Development'], 'norske forkortelser gjelder bare norske etater');
  assert.deepEqual(partnerNavn('Government of INDONESIA', '12000'), ['Myndighetene i Indonesia', 'Government of INDONESIA']); assert.equal(partnerNavn('Government of Atlantis', '12000')[0], 'Government of Atlantis');
  assert.equal(giverNavn('Norwegian Ministry of Climate and Environment'), 'Klima- og miljødepartementet');
});

test('privatpersoner vises aldri med navn', () => {
  assert.equal(B.part[rad('QZA-24/0009')[5]][0], 'Enkeltperson (navn vises ikke)'); assert.equal(B.personer, 1); assert.ok(!JSON.stringify([B, om]).includes('Testmannsen'));
  assert.ok(erPerson('Dr. John Phiri', '60000')); for (const n of ['Music Crossroads Malawi', 'Redd Barna', 'Norad', 'Utviklingsfondet', 'Nordic Consulting Group']) assert.ok(!erPerson(n, n === 'Redd Barna' ? '22000' : '60000'), n);
  const d = avtale('<iati-activity><iati-identifier>NO-BRC-971277882-FK-JPO-1</iati-identifier><title><narrative>JPO</narrative></title><description><narrative>JPO Kari Nordmann at UNDP</narrative></description><default-aid-type code="D01"/><budget><period-start iso-date="2025-01-01"/><value currency="NOK">1000000</value></budget>', { fra: 2015, til: 2031 });
  assert.equal(d.om, '', 'beskrivelser av personell i utlandet kan ha navn');
});

test('avtaleparten avgjøres mot Norads egne tall', () => {
  const X = [{ id: 'a', t: 'x', om: '', land: 'MW', sek: '12220', kjerne: false, giver: 'Norad', aar: { 2025: 5e8 }, part: [{ navn: 'Lokal klinikk', kanal: '23000' }, { navn: 'Redd Barna', kanal: '22000' }] }];
  const k = { aar: 2025, grupper: { fn: 0, norsk: 500, annen: 0, mottaker: 0 } }, y = settSammen(X, { siste: 2025, kontroll: k }).oversikt;
  assert.equal(y.ord, 1); assert.equal(y.part[y.rader[0][5]][0], 'Redd Barna'); assert.equal(settSammen(X, { siste: 2025, kontroll: { aar: 2025, grupper: { annen: 500 } } }).oversikt.ord, 0);
});

test('fast innhold: norske navn på alle formål, og Norads tall per land', () => {
  const C = JSON.parse(fs.readFileSync(new URL('../content/bistand.json', import.meta.url), 'utf8'));
  assert.ok(Object.keys(C.sektorer).length > 280); for (const [k, v] of Object.entries(C.sektorer)) assert.match(k + v, /^\d{5}\p{Lu}/u, k);
  assert.ok(C.siden1960.land.TZ === 21700 && C.siden1960.sum === 941000); for (const c of [...Object.keys(C.siden1960.land), ...Object.keys(C.kontroll.land)]) assert.match(c, /^[A-Z]{2}$/);
  const sum = Object.values(C.siden1960.land).reduce((a, b) => a + b, 0); assert.ok(sum > 350000 && sum < C.siden1960.sum, 'summen per land er mindre enn alt, fordi mye ikke er ført på land');
});

test('beskrivelsene ligger der appen leter, og Krim er en del av Ukraina i verdenskartet', () => {
  const js = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), bit = new Function(js.match(/const bitFor = [^\n]+/)[0] + ' return bitFor;')();
  for (const id of ['UKR-22/0012', 'QZA-17/0224', 'FK-JPO-24/00286', 'ÆØÅ']) assert.equal(bit(id), bitFor(id));
  const V = JSON.parse(fs.readFileSync(new URL('../public/verden.json', import.meta.url), 'utf8')); for (const c of ['UA', 'PS', 'XK', 'SS', 'MW', 'NO']) assert.ok(V.land[c] && V.midt[c], c); assert.ok((V.land.UA.match(/M/g) || []).length >= 2, 'Krim er egen flate i Ukraina');
});

test('samme organisasjon kjennes igjen i Enhetsregisteret, og utenlandske stiftelser regnes ikke som norske', () => {
  const e = (navn, nr, ansatte, kode = 'FLI') => ({ navn, organisasjonsnummer: nr, antallAnsatte: ansatte, organisasjonsform: { kode } });
  const KN = [e('NTL AVD 14083 NTL KIRKENS NØDHJELP', '2'), e('KIRKENS NØDHJELP/ NORWEGIAN CHURCH AID', '1', 153), e('KIRKENS SOS', '3', 113)];
  assert.equal(velgEnhet('Kirkens Nødhjelp', KN).organisasjonsnummer, '1'); assert.equal(velgEnhet('Redd Barna Norge', [e('REDD BARNA', '4', 200), e('REDD BARNA LILLEHAMMER', '5')]).organisasjonsnummer, '4');
  assert.equal(velgEnhet('Global Fund', [e('GLOBAL FUND CONSULT', '6', 9)]), undefined); assert.equal(velgEnhet('Digni', [e('DIGNI', '7', 0, 'ENK')]), undefined, 'enkeltpersonforetak er ikke organisasjonen');
  assert.equal(velgEnhet('Caritas Norge', [e('CARITAS NORGE STI', '8', 30), e('CARITAS ARENDAL', '9')]).organisasjonsnummer, '8'); assert.equal(velgEnhet('NTNU - Norges teknisk-naturvitenskapelige universitet', [e('NORGES TEKNISK-NATURVITENSKAPELIGE UNIVERSITET NTNU', '10', 9000, 'ORGL')]).organisasjonsnummer, '10');
  assert.deepEqual(partnerNavn('Ministry of Finance', '11000'), ['Finansdepartementet', 'Ministry of Finance']); assert.equal(partnerNavn('Ministry of Finance', '12000')[0], 'Ministry of Finance', 'finansdepartementet i mottakerlandet'); assert.equal(GRUPPE[gruppe('13000')][0], 'annen');
  assert.ok(navneformer('UiO - Universitetet i Oslo').includes('UNIVERSITETET I OSLO')); assert.deepEqual(partnerNavn('UiO - Universitetet i Oslo'), ['Universitetet i Oslo (UiO)', 'UiO - Universitetet i Oslo']); assert.equal(partnerNavn('Funbio - Fundo Brasileiro')[0], 'Funbio - Fundo Brasileiro');
  const n = GRUPPE.findIndex(g => g[0] === 'norsk'), a = GRUPPE.findIndex(g => g[0] === 'annen'), B = { part: [['Gordon and Betty Moore Foundation', n, '', ''], ['CARE Norge', n, '', ''], ['Digni', n, '979456452', ''], ['Forut', n, '', '']] };
  assert.deepEqual(skillNorske(B, { norske: ['FORUT'] }), [0]); assert.deepEqual(B.part.map(p => p[1]), [a, n, n, n]);
});
test('gruppen følger pengene, og store mottakere er ikke enkeltpersoner', () => {
  const a = (id, navn, kanal, kr) => ({ id, t: id, om: '', land: 'r998', sek: '43010', kjerne: false, giver: 'Norad', aar: { 2025: kr }, part: [{ navn, kanal }] });
  const { oversikt: O } = settSammen([a('1', 'Global Vekst', '21000', 1e6), a('2', 'Global Vekst', '47000', 9e6), a('3', 'EC - European Commission', '21000', 5e6), a('4', 'Vest Finans', '60000', 150e6), a('5', 'Undefined', '', 1e6)], { siste: 2025 }), g = Object.fromEntries(O.part.map(p => [p[0], GRUPPE[p[1]][0]]));
  assert.deepEqual(g, { 'Global Vekst': 'multi', 'EU-kommisjonen': 'multi', 'Vest Finans': 'privat', 'Ikke oppgitt av Norad': 'privat' });
});
