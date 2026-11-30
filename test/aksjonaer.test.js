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
