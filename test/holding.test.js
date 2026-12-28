// Eierandeler lest fra fritekst i § 9 i interesseregisteret (samme funksjon som i public/app.js).
// Skrivemåtene er hentet fra registeret. Regelen er: heller ingen andel enn feil andel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const holdingFor = new Function(src.match(/function holdingFor[\s\S]*?\n}\n/)[0] + 'return holdingFor;')();
const v = (t, n, br) => holdingFor(t, n, br)?.v?.replace(/\u00a0/g, ' ') ?? null, via = (t, n, br) => { const x = holdingFor(t, n, br); return x ? `${x.v.replace(/\u00a0/g, ' ')}${x.via ? ' via' : ''}` : null; };

test('andelen står rett etter eller rett før navnet', () => {
  const t1 = 'Torghatten Aqua AS: 300 aksjer Stack By Me AS: 4 500 aksjer Lildog AS: 50 000 aksjer Nordic Semiconductor: 6000 aksjer';
  for (const [t, n, x] of [[t1, 'Stack By Me AS', '4 500 aksjer'], [t1, 'Lildog AS', '50 000 aksjer'], ['Eier selskapet Smite AS 100% Eier privat aksjer i: Vend', 'Smite AS', '100 %'], ['132 aksjer i Telenor ASA.', 'Telenor ASA', '132 aksjer'],
    ['Eier 8 % av aksjene i dansekompaniet Kartellet AS', 'Kartellet AS', '8 %'], ['Orinor AS (0,076 %)', 'Orinor AS', '0,076 %'], ['Øre Vilt SA - 1 andel', 'Øre Vilt SA', '1 andel'], ['Klassekampen AS: 1 aksje', 'Klassekampen AS', '1 aksje'], ['Klassekampen A/S. Eier 1 aksje', 'Klassekampen AS', '1 aksje'],
    ['Raet AS (45 % eierandel, 45 aksjer).', 'Raet AS', '45 %'], ['Berg & Dal Holding AS, eier 50 %', 'Berg & Dal Holding AS', '50 %'], ['(1) aksje i Atna Øl AS (992 851 724)', 'Atna Øl AS', '1 aksje'], ['Aksje i Raumnes AS (Eierandel: mindre enn 1 %)', 'Raumnes AS', 'under 1 %'],
    ['Aksjer i Austevoll Seafood ASA. Eierandel: 1159 aksjer', 'Austevoll Seafood ASA', '1 159 aksjer'], ['Selskapsnavn: NRC Group ASA. Antall aksjer 1200 Ticker', 'NRC Group ASA', '1 200 aksjer'], ['50 pst. av aksjene i Losen Drift A/S', 'Losen Drift AS', '50 %'],
    ['BUTIKKEN I BERGEN AS - 919 672 137 2 aksjer til en verdi', 'BUTIKKEN I BERGEN AS', '2 aksjer'], ['Alna Big Box AS, 2475 aksjer (24,75%)', 'Alna Big Box AS', '24,75 %'], ['Telenor ASA, 43 000 aksjer (0,00%)', 'Telenor ASA', '43 000 aksjer'], ['Elveveien 86 as, 3570 Ål Styreleder og aksjonær (50%)', 'Elveveien 86 as', '50 %']]) assert.equal(v(t, n), x, t);
});

test('ingen gjetning når tallet gjelder noe annet', () => {
  for (const [t, n] of [['Styreleder i Nielsenkaia AS', 'Nielsenkaia AS'], ['Annet selskap: 50 aksjer', 'Lildog AS'], ['Som tidligere rapportert var jeg 100% eier av Thor AS. Jeg overdro selskapet.', 'Thor AS'], ['Eier 50 % av aksjene i My Nordic Travel AS', 'Nordic Travel AS'],
    ['Fjell Epsilon AS (100%).', 'Fjell AS'], ['Fjell AS eier 38,56 % av aksjene i Dal AS', 'Fjell AS'], ['I tillegg eier Fjell AS 85% av selskapet Dal AS.', 'Fjell AS'], ['Scatec ASA. Antall aksjer 70 (min 16 år gamle sønn som eier de)', 'Scatec ASA'], ['Fjell ASA 20 aksjer', 'Fjell AS']]) assert.equal(v(t, n), null, `${n} i «${t}»`);
});

test('aksjer som eies av et annet selskap, vises ikke som personens egne', () => {
  const t = 'Vår AS: Eies 100 pst. av Kari Testmann. Selskapet eier 5000 aksjer i Nordic Semiconductor, 500 aksjer i Aker og 20000 aksjer i Borr drilling. Konge Kenny as eies 100 pst av Vår AS.';
  assert.equal(via(t, 'Vår AS'), '100 %'); assert.equal(via(t, 'Konge Kenny AS'), '100 % via'); assert.equal(via(t, 'Aker ASA'), '500 aksjer via'); assert.equal(via(t, 'Borr Drilling Ltd'), '20 000 aksjer via');
  const u = 'Fjell Epsilon AS (100%). Selskapet investerer i fond.|Storstein AS (100% sammen med nærstående). Selskapet er et holdingselskap som eier 13,30% av aksjene i familievirksomheten Fjell AS. Justert for Fjell AS egne aksjer er eiersatsen 13,75%.|Fjell Beta AS (100%).|Fjell Beta AS eier 38,56 % av aksjene i familievirksomheten Fjell AS. I tillegg eier selskapet aksjer i følgende selskap (per 30.11.2026):|Eden PLC, 47500 aksjer (0,01%)|Fjell AS er morselskap med de heleide datterselskapene Fjell Eiendom AS og Fjell Vekst AS. I tillegg eier Fjell AS 85% av selskapet Seabulk AS og 68,64% av aksjefondet Fjell Capital AS. Porteføljen oppgis i henhold til § 9 her (per 30.11.2026):|Aksjer:|Boks AS, 2475 aksjer (24,75%)|Cyto ASA, 3631 aksjer (1,5%)|Cyto ASA - 100 799 pref. aksjer (7,12%)';
  const flat = u.replace(/\|/g, ' '), br = [...u.matchAll(/\|/g)].map(m => m.index + 1);
  for (const [n, x] of Object.entries({ 'Fjell AS': '13,3 % og 38,56 % via', 'Fjell Epsilon AS': '100 %', 'Fjell Beta AS': '100 %', 'Storstein AS': '100 %', 'Fjell Eiendom AS': '100 % via', 'Fjell Vekst AS': '100 % via', 'Seabulk AS': '85 % via', 'Fjell Capital AS': '68,64 % via', 'Boks AS': '24,75 % via', 'Cyto ASA': '1,5 % og 7,12 % via' })) { assert.equal(via(flat, n, br), x, n); assert.equal(via(flat, n), x, n + ' uten linjeskift'); }
  assert.equal(holdingFor(flat, 'Storstein AS', br).med, true);
  assert.equal(via('Eier 100% av TheHe AS - som igjen eier 50% av Krydder Kommunikasjon AS 450 aksjer i Norwegian Air Shuttle', 'Krydder Kommunikasjon AS'), '50 % via'); assert.equal(via('Valder Holding AS , 100 % aksjeeier Møre AS , 50% aksjeeier gjennom selskapet Valder Holding AS', 'Møre AS'), '50 % via');
  assert.equal(via('Aksjer i: Anthope AS, 33 pst. - 132 av 400 aksjer, som eier aksjer i følgende selskaper: SPAREBANK 1 SMN, 1440 aksjer. Sparebanken Møre, 2560 aksjer.', 'Sparebanken Møre'), '2 560 aksjer via');
});
