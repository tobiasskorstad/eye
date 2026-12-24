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
test('temasøk: sammensatte ord treffer, korte ord bare alene', () => {
  assert.ok(temaRe('skatt').test('Petroleumsskatt')); assert.ok(!temaRe('tog').test('fotografi')); assert.ok(temaRe('tog').test('Flere tog i nord')); assert.equal(temaRe(' '), null);
});
test('klikk-merkene i appen finnes ikke fra før på selve siden', () => {
  const rot = [...html.match(/<html[^>]*>/)[0].matchAll(/data-[a-z]+/g)].map(m => m[0]);
  for (const r of rot) assert.ok(!src.includes(`closest('[${r}]')`), `${r} står på <html> og ville truffet hele siden`);
});
