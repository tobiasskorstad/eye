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

const F = JSON.parse(await fs.readFile(new URL('../content/budsjett-forklart.json', import.meta.url), 'utf8'));
test('budsjettforklaringer: hver linje på siden har sin egen side', () => {
  for (const r of B.rammer) assert.ok(Object.values(F.sider).some(s => s.type === 'ramme' && s.ref === r.nr && s.navn === r.navn), r.navn);
  for (const [n] of [...B.utgifter, ...B.inntekter]) assert.ok(F.sider[F.lenker[n]], n);
  for (const s of Object.values(F.sider)) if (s.type !== 'ramme') assert.ok(B[s.type === 'utgift' ? 'utgifter' : 'inntekter'].some(x => x[0] === s.ref), s.ref);
});
test('budsjettforklaringer: alle har tekst til begge grupper, og forslag, avtale og satser har kilde', () => {
  const rel = ['mediene', 'dommere', 'havbruk', 'oljefondet', 'staten', 'svingdora'];
  for (const [k, s] of Object.entries(F.sider)) {
    assert.ok(s.hva && s.folk.length && s.makt.length, k);
    for (const x of [...s.folk, ...s.makt]) { if (x.s) assert.match(F.kilder[x.k]?.url || '', /^https:\/\//, `${k}: ${x.t}`); else assert.ok(!/\d[\d ,]*(milliard|million)/.test(x.t), `beløp uten kilde i ${k}: ${x.t}`); }
    for (const r of s.se || []) assert.ok(F.sider[r] || rel.includes(r), `${k}: ${r}`);
  }
});
test('skattekalkulatoren regner riktig', async () => {
  const src = await fs.readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('function lonnsskatt'), src.indexOf('const calcHtml'));
  const { l, f } = new Function(code + ';return { l: lonnsskatt, f: formuesskatt }')();
  assert.equal(l(99650, F.skatt[2027]), 0, 'under frikortgrensen');
  // 650 000: (650000-99550-121155)*22 % + 95900*1,7 % + 318950*4 % + 7,5 %
  assert.equal(Math.round(l(650000, F.skatt[2027])), Math.round(94444.9 + 1630.3 + 12758 + 48750));
  assert.equal(f(1990000, F.skatt[2027]), 0);
  assert.equal(Math.round(f(31500000, F.skatt[2027])), 195100 + 110000);
});
test('budsjettsøket finner hverdagsord', async () => {
  const src = await fs.readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('const BORD ='), src.indexOf('// «For deg»'));
  const find = new Function('BF', code + ';return { budgetSearch, BORD }')(() => F);
  for (const k of Object.keys(find.BORD)) assert.ok(F.sider[k], `ukjent side i BORD: ${k}`);
  for (const [q, k] of [['tannlege', 'helse'], ['barnehage', 'kommunene'], ['buss', 'samferdsel'], ['Forsvar', 'forsvar'], ['nav', 'arbeid-sosial']]) assert.equal(find.budgetSearch(q)[0]?.k, k, q);
  assert.equal(find.budgetSearch('xyzq').length, 0);
});
