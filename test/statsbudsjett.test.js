// Statsbudsjettet er skrevet av fra Stortinget. Kolonnene må stemme på krona med sumlinjen i kilden.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const B = JSON.parse(await fs.readFile(new URL('../content/statsbudsjett.json', import.meta.url), 'utf8'));
const sum = f => B.rammer.reduce((a, r) => a + f(r), 0);

test('statsbudsjettet: alle kolonner stemmer med sumlinjen i kilden', () => {
  assert.equal(B.rammer.length, 22);
  assert.equal(sum(r => r.forslag), B.sum.forslag);
  assert.equal(sum(r => r.vedtatt), B.sum.vedtatt);
  for (const p of B.partier) assert.equal(sum(r => r.alt[p]), B.sum.alt[p], p);
});
test('statsbudsjettet: formål og inntekter går opp i totalen (avrunding)', () => {
  for (const k of ['utgifter', 'inntekter']) assert.ok(Math.abs(B[k].reduce((a, x) => a + x[1], 0) - B.hovedtall.utgifterUtenOlje) < 0.3, k);
});
test('statsbudsjettet: alle partier får samme oppsett, og alt har kilde', () => {
  for (const r of B.rammer) assert.deepEqual(Object.keys(r.alt), B.partier);
  for (const u of [...Object.values(B.kilder).map(k => k.url), ...B.tidslinje.map(t => t.u)]) assert.match(u, /^https:\/\//);
});
