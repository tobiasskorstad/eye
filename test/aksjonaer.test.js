// Aksjonærregisteret: bare politikerne plukkes ut, kobling på navn og fødselsår, og fødselsår/postnummer kommer
// aldri med i resultatet. Også aksjer gjennom selskaper politikeren eier mer enn halvparten av.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extract, columns, makeMatcher } from '../tools/aksjonaer.js';

const head = 'Orgnr;Selskap;Aksjeklasse;Navn aksjonær;Fødselsår/orgnr;Postnr/sted;Antall aksjer;Antall aksjer selskap';
const file = (dir, aar, rows) => { const f = path.join(dir, `aksjonaerer_${aar}.csv`); fs.writeFileSync(f, '﻿' + [head, ...rows].join('\n')); return f; };

test('aksjonær: kolonner og kobling', () => {
  const c = columns(head.split(';'));
  assert.deepEqual([c.orgnr, c.selskap, c.klasse, c.eier, c.id, c.antall, c.total], [0, 1, 2, 3, 4, 6, 7]);
  const m = makeMatcher([{ id: 'MARNIL', navn: 'Marius Arion Nilsen', aar: 1984 }]);
  assert.equal(m('NILSEN MARIUS ARION', 1984)?.id, 'MARNIL');
  assert.equal(m('NILSEN MARIUS ARION', 1985), null, 'feil fødselsår er en annen person');
  assert.equal(m('NILSEN KARI', 1984), null);
});

test('aksjonær: uttrekk, endringer og personvern', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-'));
  const f24 = file(dir, 2024, [
    '923609016;EQUINOR ASA;Ordinære;NILSEN MARIUS ARION;1984;4800 ARENDAL;100;2800000000',
    '999999999;NILSEN HOLDING AS;Ordinære;NILSEN MARIUS ARION;1984;4800 ARENDAL;90;100',
    '911111111;PRIVAT AS;Ordinære;HANSEN KARI;1960;0150 OSLO;50;100',
  ]);
  const f25 = file(dir, 2025, [
    '923609016;EQUINOR ASA;Ordinære;NILSEN MARIUS ARION;1984;4800 ARENDAL;150;2800000000',
    '999999999;NILSEN HOLDING AS;Ordinære;NILSEN MARIUS ARION;1984;4800 ARENDAL;90;100',
    '922222222;KONGSBERG GRUPPEN ASA;Ordinære;NILSEN HOLDING AS;999999999;4800 ARENDAL;500;175000000',
  ]);
  const res = await extract([f24, f25], [{ id: 'MARNIL', navn: 'Marius Arion Nilsen', aar: 1984 }]);
  assert.deepEqual(res.aar, [2024, 2025]);
  const p = res.personer.MARNIL;
  assert.equal(p.aar[2025].find(h => h.nr === '923609016').aksjer, 150);
  assert.equal(p.aar[2024].length, 2);
  assert.equal(p.via['999999999'].aar[2025][0].selskap, 'KONGSBERG GRUPPEN ASA', 'aksjer gjennom eget holdingselskap');
  assert.equal(Object.keys(res.personer).length, 1, 'bare politikere');
  const txt = JSON.stringify(res);
  assert.ok(!/1984|1960|4800|ARENDAL|HANSEN/.test(txt), 'ingen fødselsår, postnummer eller andre personer');
});

test('aksjonær: alle med makt, og bare når vi vet hvem som er hvem', async () => {
  const { personerFra } = await import('../tools/aksjonaer.js');
  const data = {
    reps: [{ id: 'MARNIL', navn: 'Marius Arion Nilsen', fodt: 1984 }],
    pep: {
      regjering: [{ id: 'JGS', navn: 'Jonas Gahr Støre', tittel: 'Statsminister', fodt: 1960 }],
      statssek: [{ navn: 'Per Rådgiver', felt: { aksjer: 'Aksjer i Kongsberg Gruppen ASA' } }, { navn: 'Ola Uten', felt: { aksjer: 'Nei' } }, { navn: 'Tidl Repsen', felt: { aksjer: '100 aksjer i Orkla ASA' } }],
    },
    forrige: { periode: '2021–2025', reps: [{ id: 'TIDREP', navn: 'Tidl Repsen', fodt: 1975 }] },
    staten: { eierskap: { selskaper: [{ navn: 'Statkraft SF', ledere: [{ navn: 'Leder Statsen', rolle: 'Daglig leder', fodt: 1968 }] }] } },
  };
  const dommere = { liste: [{ id: 7, navn: 'Kari Dommer', tittel: 'tingrettsdommer', domstol: 'Oslo tingrett', inv: [{ navn: 'Equinor', nr: '923609016' }] }, { id: 8, navn: 'Uten Investering', inv: [] }] };
  const P = personerFra(data, dommere);
  assert.deepEqual(P.map(p => p.id), ['MARNIL', 'JGS', 'TIDREP', 'leder-leder-statsen', 'ss-per-radgiver', 'ss-tidl-repsen', 'dommer-7']);
  assert.ok(!P.some(p => p.navn === 'Ola Uten' || p.navn === 'Uten Investering'), 'uten oppgitte aksjer kan vi ikke bekrefte hvem som er hvem');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-'));
  const f = file(dir, 2025, [
    // dommeren: to med samme navn, bare den ene eier selskapet dommeren har oppgitt
    '923609016;EQUINOR ASA;Ordinære;DOMMER KARI;1970;0150 OSLO;10;2800000000',
    '933333333;HYTTA AS;Ordinære;DOMMER KARI;1970;0150 OSLO;50;100',
    '944444444;ANNET AS;Ordinære;DOMMER KARI;1985;9000 TROMSØ;5;100',
    // statssekretæren: navn + selskap fra regjeringens register
    '922222222;KONGSBERG GRUPPEN ASA;Ordinære;RÅDGIVER PER;1990;5000 BERGEN;20;175000000',
    '955555555;FREMMED AS;Ordinære;RÅDGIVER PER;1961;7000 TRONDHEIM;20;100',
    // tidligere representant som nå er statssekretær: én person, to roller
    '966666666;ORKLA ASA;Ordinære;REPSEN TIDL;1975;3000 DRAMMEN;100;1000000000',
    // statsministeren: to med navnet og fødselsåret, men bare én har nøyaktig hans tre navn → ham
    '977777777;A AS;Ordinære;STØRE JONAS GAHR;1960;0260 OSLO;1;100',
    '988888888;B AS;Ordinære;STØRE JONAS GAHR PETTER;1960;1300 SANDVIKA;1;100',
    // lederen: samme navn og fødselsår, men to postnumre samme år → to personer
    '911111112;C AS;Ordinære;STATSEN LEDER;1968;0150 OSLO;1;100',
    '911111113;D AS;Ordinære;STATSEN LEDER;1968;9990 BÅTSFJORD;1;100',
    '911111114;E AS;Ordinære;NILSEN MARIUS ARION;1984;4800 ARENDAL;1;100',
  ]);
  const tvil = [], res = await extract([f], P, { tvil });
  const R = res.personer;
  assert.deepEqual(Object.keys(R).sort(), ['JGS', 'MARNIL', 'TIDREP', 'dommer-7', 'ss-per-radgiver']);
  assert.deepEqual(R.JGS.aar[2025].map(h => h.selskap), ['A AS'], 'hele navnet (tre ledd) avgjør');
  assert.deepEqual(R['dommer-7'].aar[2025].map(h => h.selskap), ['EQUINOR ASA', 'HYTTA AS'], 'alle aksjene til riktig dommer, ingen fra navnebroren');
  assert.equal(R['dommer-7'].gruppe, 'Dommere');
  assert.deepEqual(R['ss-per-radgiver'].aar[2025].map(h => h.selskap), ['KONGSBERG GRUPPEN ASA']);
  assert.deepEqual(R.TIDREP.andre, [{ gruppe: 'Statssekretærer og politiske rådgivere', rolle: 'Statssekretær eller politisk rådgiver' }]);
  assert.deepEqual(tvil.map(t => t.id).sort(), ['leder-leder-statsen']);
  const txt = JSON.stringify(res);
  assert.ok(!/1970|1990|1975|1984|0150|BERGEN|TROMSØ|FREMMED|ANNET AS|B AS/.test(txt), 'ingen fødselsår, postnummer eller navnebrødre');
});

test('aksjonær: ledere i børsselskaper og store private eiere fra registeret selv', async () => {
  const { personerFra } = await import('../tools/aksjonaer.js');
  const data = {
    reps: [{ id: 'REPRIK', navn: 'Rik Representant', fodt: 1965 }],
    aksjer: { LIST: { navn: 'Listed ASA', nr: '900000001', notert: true } },
    borsledelse: { liste: { '900000001': [{ navn: 'Sjef Sjefsen', rolle: 'Daglig leder', fodt: 1972 }, { navn: 'Uten År', rolle: 'Styremedlem' }] } },
  };
  const P = personerFra(data, null);
  assert.deepEqual(P.map(p => [p.id, p.gruppe, p.rolle]), [['REPRIK', 'Stortinget', 'Stortingsrepresentant'], ['leder-sjef-sjefsen', 'Ledere og styre i børsselskaper', 'Daglig leder, Listed ASA']]);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ar-'));
  const rows = y => [
    // direkte: 6 % av børsselskapet
    `900000001;LISTED ASA;Ordinære;RIK PER;1960;0150 OSLO;60;1000`,
    `955555555;HYTTE AS;Ordinære;RIK PER;1960;0150 OSLO;50;100`,
    // gjennom holdingselskap: 10 % av børsselskapet, eid 80 % av Kari
    `900000001;LISTED ASA;Ordinære;HOLDING AS;900000002;0250 OSLO;100;1000`,
    `900000002;HOLDING AS;Ordinære;RIKERE KARI;1955;0250 OSLO;80;100`,
    // stort unotert selskap: 100 % eid av MELLOM AS, som er 70 % eid av Ola
    `900000003;STOR FAMILIEBEDRIFT AS;Ordinære;MELLOM AS;900000004;0300 OSLO;1000;1000`,
    `900000004;MELLOM AS;Ordinære;FAMILIE OLA;1950;0300 OSLO;70;100`,
    // barn og småsparere tas ikke med
    `900000001;LISTED ASA;Ordinære;BARN LILLE;2015;0150 OSLO;100;1000`,
    `900000001;LISTED ASA;Ordinære;SPARER SMÅ;1980;5000 BERGEN;10;1000`,
    // kjent person som også er stor eier: én person, to roller
    `900000001;LISTED ASA;Ordinære;REPRESENTANT RIK;1965;7000 TRONDHEIM;70;1000`,
    // lederen
    `900000001;LISTED ASA;Ordinære;SJEFSEN SJEF;1972;1300 SANDVIKA;2;1000`,
    ...(y === 2024 ? [`966666666;SOLGT AS;Ordinære;RIK PER;1960;0150 OSLO;10;100`] : []),
  ];
  const f = [file(dir, 2024, rows(2024)), file(dir, 2025, rows(2025))];
  const res = await extract(f, P, { listed: new Set(['900000001']), large: new Map([['900000003', { navn: 'STOR FAMILIEBEDRIFT AS', ans: 900 }]]) });
  const R = res.personer;
  assert.deepEqual(Object.keys(R).sort(), ['REPRIK', 'eier-kari-rikere', 'eier-ola-familie', 'eier-per-rik', 'leder-sjef-sjefsen']);
  assert.equal(R['eier-per-rik'].navn, 'Per Rik');
  assert.equal(R['eier-per-rik'].gruppe, 'Store private eiere');
  assert.equal(R['eier-per-rik'].rolle, 'Eier 6,0 % av Listed ASA');
  assert.deepEqual(R['eier-per-rik'].aar[2025].map(h => h.selskap), ['LISTED ASA', 'HYTTE AS']);
  assert.deepEqual(R['eier-per-rik'].aar[2024].map(h => h.selskap), ['LISTED ASA', 'HYTTE AS', 'SOLGT AS'], 'alle år, så endringene synes');
  assert.ok(R['eier-per-rik'].via?.['955555555'] == null, 'Hytte AS er bare 50 %, ikke kontroll');
  assert.equal(R['eier-kari-rikere'].rolle, 'Eier 10 % av Listed ASA gjennom Holding AS');
  assert.deepEqual(R['eier-kari-rikere'].via['900000002'].aar[2025].map(h => h.selskap), ['LISTED ASA']);
  assert.equal(R['eier-ola-familie'].rolle, 'Kontrollerer Stor Familiebedrift AS (900 ansatte) gjennom Mellom AS');
  assert.deepEqual(R.REPRIK.andre, [{ gruppe: 'Store private eiere', rolle: 'Eier 7,0 % av Listed ASA' }]);
  assert.equal(R['leder-sjef-sjefsen'].gruppe, 'Ledere og styre i børsselskaper');
  assert.equal(res.grupper['Store private eiere'], 3);
  const txt = JSON.stringify(res);
  assert.ok(!/BARN|SPARER|Sparer|Barn|1960|1955|1950|0150|0250|0300|BERGEN/.test(txt), 'ingen barn, småsparere, fødselsår eller postnummer');
});
