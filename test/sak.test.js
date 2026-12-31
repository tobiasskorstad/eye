import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sakarkiv } from '../src/votes.js';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const del = src.slice(src.indexOf('const TEMA = {'), src.indexOf("const TEMAL = "));
const { sakBrief, temaRe } = new Function(`${del}return { sakBrief, temaRe };`)();
const t = '/Date(1797605749007+0100)/', A = sakarkiv({
  saker: [{ id: 1, status: 1, korttittel: 'Representantforslag om lavere nettleie', sist_oppdatert_dato: t, komite: { id: 'E', navn: 'Energikomiteen' }, saksordfoerer_liste: [{ id: 'a' }], emne_liste: [] },
    { id: 2, status: 2, korttittel: 'Endringer i energiloven', sist_oppdatert_dato: t, komite: { id: 'E', navn: 'Energikomiteen' }, emne_liste: [{ navn: 'Strømforsyning' }] },
    { id: 3, status: 2, korttittel: 'Endringer i barnehageloven', sist_oppdatert_dato: t }, { id: 4, status: 2, korttittel: 'Muntlig spørretime om strøm', sist_oppdatert_dato: t }],
  stemmer: [{ sak: 1, d: '2026-12-18', tema: 'Tilrådingen', vedtatt: true, res: [['a', 'A', 'for'], ['b', 'H', 'mot']] }, { sak: 2, d: '2026-12-18', tema: 'Tilrådingen', vedtatt: true, res: [['a', 'A', 'for'], ['b', 'H', 'mot']] }] },
  [{ fra: 'a', til: 'energiministeren', d: '2026-11-01', t: 'S', id: 9, tit: 'Strømprisene i vinter' }, { fra: 'b', til: 'energiministeren', d: '2026-11-02', t: 'S', id: 8, tit: 'Skolemat' }]);

test('hvem avgjør: saker, komité, spørsmål og stemmer om temaet', () => {
  const b = sakBrief(A, 'strøm og kraft');
  assert.deepEqual(b.apne.map(s => s.id), [2]); assert.deepEqual(b.ferdig.map(s => s.id), [1]);
  assert.deepEqual([b.kom[0].navn, b.kom[0].apne, b.kom[0].n], ['Energikomiteen', 1, 2]);
  assert.deepEqual(b.tell, [['a', 1]]);
  assert.equal(b.vot.length, 1, 'samme votering over to saker telles én gang'); assert.deepEqual(b.parti, { A: { n: 1, vant: 1 }, H: { n: 1, vant: 0 } });
});
test('hvem avgjør: statsbudsjettet teller ikke i stemmer og komité for andre temaer', () => {
  const v = (id, tit) => ({ id, t: tit, e: ['Bolig'], k: /budsjett/.test(tit) ? 'Finanskomiteen' : 'Kommunalkomiteen', d: '2026-12-0' + id, s: 1, v: [['2026-12-0' + id, 'x', 1, 5, 4, { A: 'F', H: 'M' }]] }), X = { saker: [v(9, 'Statsbudsjettet 2027 (kapitler fordelt til utdanningskomiteen)'), v(2, 'Endringer i boliglova'), v(8, 'Endringar i statsbudsjettet 2026')], sp: [], til: [] };
  const b = sakBrief(X, 'bolig'); assert.equal(b.vot.length, 1); assert.deepEqual(b.kom.map(k => k.navn), ['Kommunalkomiteen']); assert.equal(b.ferdig[0].id, 2, 'saken som handler om temaet står først'); assert.equal(b.ferdig.length, 3, 'budsjettsakene er fortsatt med i listen');
  assert.equal(sakBrief(X, 'statsbudsjett').vot.length, 2);
});
test('temasøk: sammensatte ord treffer, korte ord bare alene', () => {
  assert.ok(temaRe('skatt').test('Petroleumsskatt')); assert.ok(!temaRe('tog').test('fotografi')); assert.ok(temaRe('tog').test('Flere tog i nord')); assert.equal(temaRe(' '), null);
});
test('klikk-merkene i appen finnes ikke fra før på selve siden', () => {
  const rot = [...html.match(/<html[^>]*>/)[0].matchAll(/data-[a-z]+/g)].map(m => m[0]);
  for (const r of rot) assert.ok(!src.includes(`closest('[${r}]')`), `${r} står på <html> og ville truffet hele siden`);
});
const F = new Function(`const cut = (s, n) => s.length > n ? s.slice(0, n) : s, nf = String, pl = (n, a, b) => n + ' ' + (n === 1 ? a : b);${src.slice(src.indexOf('function snakkMed('), src.indexOf('const avvLi ='))}return { snakkMed, allianser, paaVeiOpp };`)();
test('avvikere: bare når partiet er klart samlet, og samme votering én gang', async () => {
  const { avvikere } = await import('../src/votes.js');
  const res = [...'abcd'].map(x => [x, 'A', 'for']).concat([['e', 'A', 'mot'], ['h', 'H', 'for'], ['i', 'H', 'mot']]);
  assert.deepEqual(avvikere([{ id: 1, sak: 5, d: '2026-12-01', tema: 'x', res }, { id: 1, sak: 6, d: '2026-12-01', tema: 'x', res }]), [['e', 5, '2026-12-01', 'x', 'M']]);
});
test('snakk med: saksordføreren først, med grunner', () => {
  const b = sakBrief(A, 'strøm og kraft'); b.apne[0].o = ['z']; b.apne[0].ki = 'E';
  const L = F.snakkMed(b, A, [{ id: 'a', navn: 'A A', kom: [] }, { id: 'z', navn: 'Z Z', kom: ['E'] }, { id: 'q', navn: 'Q Q', kom: [] }]);
  assert.deepEqual(L.map(x => x.r.id), ['z', 'a']); assert.match(L[0].g[0], /^saksordfører for «Endringer i energiloven»/);
});
test('på vei opp: nytt ord fra flere representanter, vanlige ord hoppes over', () => {
  const sp = (r, d, t, i) => [r, d, 0, 'S', i, t], L = [sp('a', '2026-12-01', 'Skabb på sykehjem', 1), sp('b', '2026-12-02', 'Utbrudd av skabb', 2), sp('c', '2026-12-03', 'Skabb i skolen', 3), sp('d', '2026-12-04', 'Regjeringens tiltak mot skabb', 4), sp('a', '2026-09-20', 'Bompenger', 5), ...['a', 'b', 'c', 'd'].map((x, i) => sp(x, '2026-12-0' + (i + 5), ['Generelt om ukrainske forhold', 'Hva har det generelt vist', 'Fullmakten generelt', 'Ukrainske saker generelt'][i], 20 + i))];
  assert.deepEqual(F.paaVeiOpp({ sp: L }).map(o => o.w), ['skabb']);
});
test('uvanlige allianser: bare når avviket er stort og det er nok voteringer', () => {
  const vot = Array.from({ length: 10 }, (_, i) => ({ v: ['', '', 1, 1, 1, { A: 'F', FrP: i < 9 ? 'F' : 'M', H: i % 2 ? 'F' : 'M' }] }));
  assert.deepEqual(F.allianser({ vot }, { A: { FrP: 53, H: 50 }, FrP: { H: 45 } }).map(x => [x.a, x.b, x.her]), [['A', 'FrP', 90]]);
});
test('ukesbrev: samme temasøk som i appen, bare når noe har skjedd, og trygg HTML', async () => {
  const { ordRe, ukesbrev, isoUke } = await import('../src/tema.js');
  for (const q of ['skatt', 'tog', 'plan- og bygningslov, bolig', 'ki']) assert.equal(ordRe(q).source, temaRe(q).source);
  const arkiv = { saker: [{ id: 1, t: 'Forslag om <b>nettleie</b>', d: '2026-12-20', s: 0, k: 'Energikomiteen' }], sp: [['a', '2026-12-21', 0, 'S', 9, 'Nettleie i nord']] };
  const x = ukesbrev({ arkiv, temaer: [{ tema: 'strøm', ord: 'nettleie' }], navn: { a: 'Kari (H)' }, fra: '2026-12-15', site: 'https://x.no/' });
  assert.match(x.html, /&lt;b&gt;nettleie/); assert.match(x.html, /Kari \(H\): Nettleie i nord/); assert.match(x.html, /Slå det av/);
  assert.equal(ukesbrev({ arkiv, temaer: [{ tema: 'strøm', ord: 'nettleie' }], fra: '2026-12-25', site: '' }), null);
  const pv = { horinger: [{ id: 7, sk: 1, st: 'Aktiv', d: '2027-01-05T12:00', fi: '2027-01-05T12:00', fm: '', saker: [1], t: 'Endringer', k: 'Energikomiteen' }] };
  const y = ukesbrev({ arkiv, paavirkning: pv, naa: '2026-12-26T00:00', temaer: [{ tema: 'strøm', ord: 'nettleie' }], fra: '2026-12-25', site: 'https://x.no/' });
  assert.match(y.html, /05\.01\. kl\. 12\.00: <a href="https:\/\/x\.no\/#innspill-7">Endringer/);
  assert.equal(isoUke(new Date('2026-12-28')), '2026-53'); assert.equal(isoUke(new Date('2027-01-04')), '2027-01');
});
test('store kjøp: samme handel meldt for to personer telles én gang, flere kjøp summeres', () => {
  const f = new Function(`${src.slice(src.indexOf('function storeKjop('), src.indexOf('/** Listene bak dagens funn'))}return storeKjop;`)();
  const r = f([{ sel: 'S', d: '1', ver: 9e6, navn: 'A' }, { sel: 'S', d: '1', ver: 9e6, navn: 'B' }, { sel: 'P', d: '1', ver: 3e6, navn: 'C' }, { sel: 'P', d: '2', ver: 4e6, navn: 'C' }]);
  assert.deepEqual(r.map(x => [x.hvem.join('+'), x.ver, x.n]), [['A+B', 9e6, 1], ['C', 7e6, 2]]);
});
