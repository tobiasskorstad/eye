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
test('struktur: lenkene i topp og bunn finnes, både i appen og på sidene uten JavaScript', async () => {
  const { topp, bunn } = await import('../tools/seo.js');
  const bunnApp = html.slice(html.indexOf('<footer>'));
  for (const [hvor, t] of [['appen', bunnApp], ['statisk', topp('../') + bunn('../')]]) {
    const L = [...t.matchAll(/href="(?:\.\.\/)*#([a-z]+)"/g)].map(m => m[1]); assert.ok(L.length > 8, hvor);
    for (const h of L) assert.ok(h === 'sok' || HASHVIEW[h], `${hvor}: #${h}`);
  }
  assert.ok(app.includes("h === 'sok'"), 'søkeknappen på sidene uten JavaScript åpner søket');
});
test('struktur: menyen markerer bare lenker i temaene', () => {
  // «Sist besøkt» ligger også i #mainnav, men har ikke noe tema rundt seg
  assert.ok(!/querySelectorAll\('#mainnav a'\)/.test(app));
});
test('struktur: ikonene i app.webmanifest finnes og har riktig størrelse', () => {
  const m = JSON.parse(fs.readFileSync(new URL('../public/app.webmanifest', import.meta.url), 'utf8')); assert.ok(m.icons.length >= 2);
  const mål = f => { const b = fs.readFileSync(new URL('../public/' + f, import.meta.url)); assert.equal(b.toString('latin1', 1, 4), 'PNG', f); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const i of m.icons) assert.equal(mål(i.src), i.sizes, i.src);
  assert.equal(mål('og.png'), '1200x630'); assert.equal(mål('ikon-180.png'), '180x180');
});
test('struktur: Signaler ligger under Dagens funn, og gamle lenker virker', () => {
  assert.ok(!html.includes('v-puls') && /if \(h === 'puls'\) \{ location\.replace\('#funn'\)/.test(app));
  const lister = [...app.slice(app.indexOf('async function funnMer('), app.indexOf('sjekk en liste ----')).matchAll(/^    \['([a-z]+)', '/gm)].map(m => m[1]); assert.equal(lister.length, 7);
  for (const [, l] of app.matchAll(/'#funn-([a-z]+)'/g)) assert.ok(lister.includes(l), `#funn-${l}`);
});
