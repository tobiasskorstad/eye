// Pro-verktøyene og grupperingen i kartet (samme funksjoner som i public/app.js), på en liten oppdiktet graf.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const fn = n => src.match(new RegExp(`function ${n}\\([\\s\\S]*?\\n}\\n`))[0], konst = n => src.match(new RegExp(`const ${n} = [\\s\\S]*?;\\n`))[0];
const F = new Function(`${konst('KT')}${konst('KWEAK')}${konst('coKey')}${konst('nameKey')}const KPERS = t => KT[t][2] === 'p';${fn('checkList')}${fn('meetings')}${fn('watchDiff')}return { checkList, meetings, watchDiff };`)();
const N = (key, t, navn, x = {}) => ({ key, t, navn, deg: 1, ...x });
const a = N('p-1', 'pol', 'Kari Anne Nordmann'), b = N('m-2', 'ins', 'Ola Hansen'), b2 = N('m-3', 'ins', 'Ola Hansen'), c = N('c-1', 'sel', 'Prøve ASA', { nr: '123456789' }), st = N('x-staten', 'stat', 'Staten'), q = N('q-X', 'parti', 'Partiet');
const E = [[a, c, 'eide'], [b, c, 'leder'], [st, c, 'stat'], [a, q, 'parti'], [b, q, 'parti']].map(([x, y, k]) => ({ a: x, b: y, k, label: '', w: 1 }));
const nodes = new Map([a, b, b2, c, st, q].map(n => [n.key, n])), adj = new Map([...nodes.keys()].map(k => [k, E.filter(e => e.a.key === k || e.b.key === k)])), g = { nodes, adj, edges: E };

test('sjekk en liste: sikre, mulige og manglende treff', () => {
  const r = F.checkList(g, 'Kari Anne Nordmann\nNordmann, Kari Anne\nKari Nordmann\n123 456 789\nPrøve\nOla Hansen\nIngen Finnes\n');
  assert.deepEqual(r.map(x => x.s), ['sikker', 'sikker', 'mulig', 'sikker', 'sikker', 'mulig', '']);
  assert.equal(r[5].hits.length, 2, 'to med samme navn er aldri et sikkert treff');
  assert.equal(r[3].hits[0], c);
});
test('sjekk en liste: høyst 300 navn, duplikater fjernes', () => {
  assert.equal(F.checkList(g, 'Ola Hansen\nOla Hansen').length, 1);
  assert.equal(F.checkList(g, [...Array(400)].map((_, i) => 'Navn Nr' + i).join('\n')).length, 300);
});
test('møteplasser: selskap teller, felles parti gjør ikke', () => {
  const m = F.meetings(g, [a, b]);
  assert.deepEqual(m.at.map(([n]) => n.key), ['c-1']); assert.equal(m.dir.length, 0);
  assert.equal(F.meetings(g, [a, c]).dir.length, 1);
});
test('vaktliste: nytt, borte og endret', () => {
  const d = F.watchDiff({ 'a|c|eide|5': 'eide 5', 'b|c|leder|x': 'leder' }, { 'a|c|eide|7': 'eide 7', 'd|c|eide|1': 'eide 1' });
  assert.deepEqual(d.nye, ['eide 7', 'eide 1']); assert.deepEqual(d.borte, ['leder'], 'en endret kobling meldes ikke som borte');
});
