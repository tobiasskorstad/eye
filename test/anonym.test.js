// Nettstedet skal ikke røpe hvem som drifter det eller hvor koden ligger. Kontakt går til adressen i content/kontakt.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rot = new URL('..', import.meta.url).pathname;
test('anonymt: ingen GitHub-lenker eller kontonavn i det som publiseres', () => {
  const ut = fs.mkdtempSync(path.join(os.tmpdir(), 'anonym-')), inn = path.join(ut, 'eye.json');
  fs.writeFileSync(inn, JSON.stringify({ hentet: '2026-12-26T00:00:00Z', reps: Array.from({ length: 160 }, (_, i) => ({ id: 'R' + i, h: 'R' + i, navn: 'Test ' + i, parti: 'A', aksjer: [], roller: [] })), parti: { A: 'Arbeiderpartiet' } }));
  execFileSync(process.execPath, [path.join(rot, 'tools/pages.js'), inn, path.join(ut, 'site')], { env: { ...process.env, SITE_URL: 'https://eksempel.no', KONTAKT_EPOST: 'hei@eksempel.no' } });
  const L = fs.readdirSync(path.join(ut, 'site'), { recursive: true }).filter(f => /\.(html|js|css|xml|txt|ics|json|csv)$/.test(f));
  assert.ok(L.length > 5);
  for (const f of L) { const t = fs.readFileSync(path.join(ut, 'site', f), 'utf8'); assert.ok(!/github|tobias\W?skorstad/i.test(t), f); }
  assert.match(fs.readFileSync(path.join(ut, 'site/.well-known/security.txt'), 'utf8'), /^Contact: mailto:hei@eksempel\.no/);
  assert.match(fs.readFileSync(path.join(ut, 'site/alle/index.html'), 'utf8'), /href="mailto:hei@eksempel\.no\?subject=Feil/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(ut, 'site/data.json'), 'utf8')).kontakt.epost, 'hei@eksempel.no');
  fs.rmSync(ut, { recursive: true });
});
test('anonymt: brukeragenten røper ikke kontoen', async () => {
  const { config } = await import('../src/config.js');
  assert.doesNotMatch(config.userAgent, /github|skorstad/i);
});
