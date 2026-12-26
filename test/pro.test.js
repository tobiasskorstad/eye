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
test('selskapsnavn: AS-er og andre org.nr. kobles ikke til børsselskaper som ligner', () => {
  const stocks = new Map([['ShaMaran Petroleum Ltd.', ''], ['Pareto Bank ASA', '910000001'], ['Orkla ASA', '910747711'], ['Kongsberg Gruppen ASA', '943753709'], ['Kongsberg Automotive ASA', '942593821'], ['Yara International ASA', '986228608']].map(([navn, nr], i) => ['k' + i, { k: 'k' + i, navn, nr }]));
  const f = new Function('stocks', 'D', `const SBN = new Map();${konst('coKey')}${konst('coWords')}${fn('stockByName')}return stockByName;`)(stocks, {});
  for (const [n, nr] of [['SHAMA AS', '882788172'], ['Pareto AS', '987654321'], ['Orkla Eiendom AS'], ['Orkla ASA', '111111111'], ['Kongsberg']]) assert.equal(f(n, nr), null, n);
  for (const [n, nr, e] of [['Yara', '', 'Yara International ASA'], ['Orkla', '', 'Orkla ASA'], ['ORKLA ASA', '910747711', 'Orkla ASA'], ['Kongsberg Gruppen', '', 'Kongsberg Gruppen ASA'], ['Et gammelt navn', '910747711', 'Orkla ASA']]) assert.equal(f(n, nr)?.navn, e, n);
});
test('ingen faste id-er brukes to ganger', () => {
  const alt = src + fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), n = {};
  for (const [, id] of alt.matchAll(/\bid="([A-Za-z][\w-]*)"/g)) n[id] = (n[id] || 0) + 1;
  assert.deepEqual(Object.keys(n).filter(k => n[k] > 1), []);
});

test('selskapsoppslag: org.nr. vises bare der nummeret finnes', () => {
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), r = app.slice(app.indexOf('async function renderOrg(nr)'), app.indexOf('function closeSearch()'));
  assert.equal(app.split('${org(nr)}</h1>').length, r.split('${org(nr)}</h1>').length, 'org(nr) brukt utenfor renderOrg gir feil på siden');
});
