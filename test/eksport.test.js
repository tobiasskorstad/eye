// Åpne data (CSV) og RSS: formler i regneark stoppes, fødselsdatoer og fritekst som ikke er et navn kommer ikke med, RSS er gyldig.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildExports, cell, csv } from '../tools/eksport.js';

test('CSV: semikolon, anførselstegn og vern mot formler', () => {
  assert.equal(cell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(cell('+47 123'), "'+47 123");
  assert.equal(cell(-5), '-5', 'negative tall er tall, ikke formler');
  assert.equal(cell(1.5), '1,5');
  assert.equal(cell('A;B'), '"A;B"');
  assert.ok(csv(['a'], [['b']]).startsWith('﻿a\r\nb'));
});

test('eksport: personvern og gyldig RSS', async () => {
  const out = await fs.mkdtemp(path.join(os.tmpdir(), 'eks-'));
  const today = new Date().toISOString().slice(0, 10);
  const data = {
    hentet: new Date().toISOString(), parti: { H: 'Høyre' },
    reps: [{ id: 'ABC', navn: 'Ola Nordmann', parti: 'H', fylke: 'Oslo', fodt: 1970 }],
    trades: [{ rep: 'ABC', d: today, k: 'K', sel: 'Equinor <ASA> & co', ant: 10, ver: 3000 }],
    flagging: [{ d: today, sel: 'X ASA', eier: 'Kari Privat', pst: 5.1 }, { d: today, sel: 'X ASA', eier: 'Storfond AS', pst: 6.2 }, { d: today, sel: 'X ASA', eier: 'Ms. Chhorn have today been transferred to Ms', pst: 5 }],
    cos: [], innside: [], staten: { karantene: { vedtak: [{ d: today, navn: 'Per Person', til: 'rådgiver i Y AS', karantene: 6, url: 'https://karantenenemnda.no/v1' }] } },
  };
  const r = await buildExports({ data, out, site: 'https://eks.no', lenker: { '#rep-ABC': 'stortinget/ola-nordmann/' } });
  const eiere = await fs.readFile(path.join(out, 'data/store-eiere.csv'), 'utf8');
  assert.ok(eiere.includes('Storfond AS') && eiere.includes('Kari Privat'), 'store eiere er med, også personer (minst 5 % av et børsselskap)');
  assert.ok(!eiere.includes('Chhorn'), 'fritekst som ikke er et navn, utelates');
  const all = (await Promise.all(r.filer.map(f => fs.readFile(path.join(out, f.fil), 'utf8')))).join('\n');
  assert.ok(!/1970/.test(all), 'fødselsår skal ikke i eksporten');
  const rss = await fs.readFile(path.join(out, 'feed.xml'), 'utf8');
  assert.ok(rss.includes('<link>https://eks.no/stortinget/ola-nordmann/</link>'), 'lenker til den statiske siden');
  assert.ok(rss.includes('Equinor &lt;ASA&gt; &amp; co'), 'tekst escapes i XML');
  assert.ok(rss.includes('Svingdøra: Per Person går til rådgiver i Y AS'));
  assert.equal(r.rss, 2);
});
