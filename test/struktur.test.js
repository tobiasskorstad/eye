// Menyen, fanene og samlesidene bygges fra OMR i app.js. Testen passer på at ingen side faller ut når noe flyttes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const hent = (navn, slutt) => { const i = app.indexOf(`const ${navn} = `); return new Function(`${app.slice(i, app.indexOf(slutt, i) + slutt.length)}\nreturn ${navn};`)(); };
const OMR = hent('OMR', '\n];'), HASHVIEW = hent('HASHVIEW', '};');
const sider = OMR.flatMap(t => t.emner.flatMap(e => e[1].map(x => x[0])));

test('struktur: alle sider ligger i ett emne, og bare ett', () => {
  assert.deepEqual(sider.filter((x, i) => sider.indexOf(x) !== i), []);
  const uten = ['oversikt', 'kart', 'om', 'ansvar', 'personvern', 'konto', ...OMR.map(t => t.id)];
  assert.deepEqual(Object.keys(HASHVIEW).filter(h => !sider.includes(h) && !uten.includes(h)), []);
  assert.deepEqual([...sider, ...OMR.map(t => t.id)].filter(h => !HASHVIEW[h]), []);
});
test('struktur: hver side på samlesiden har en forklaring, og menyen er kort', () => {
  for (const t of OMR.filter(x => x.id !== 'pro')) for (const [emne, L] of t.emner) for (const [h, navn, om] of L) assert.ok(navn && om?.endsWith('.'), `${t.id}/${emne}/${h}`);
  assert.ok(OMR.length <= 5 && OMR.every(t => t.emner.length <= 6 && t.emner.every(e => e[1].length <= 5)));
});
test('struktur: menyen uten JavaScript og alle visninger finnes', () => {
  for (const t of OMR) assert.ok(html.includes(`<a href="#${t.id}">${t.navn}</a>`), t.id);
  for (const [v] of Object.values(HASHVIEW)) assert.ok(html.includes(`id="v-${v}"`), v);
});
