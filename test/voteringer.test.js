import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { summarize } from '../src/votes.js';
import { medSak } from '../src/auto.js';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const temaTxt = new Function(`${src.match(/const andList = .*\n/)[0]}${src.match(/function temaTxt\([\s\S]*?\n}\n/)[0]}return temaTxt;`)();
const v = (id, sak, tittel, res) => ({ id, sak, tittel, tid: '/Date(1797605749007+0100)/', tema: 'x', vedtatt: true, for: 1, mot: 1, borte: 0, res });

test('en votering over flere saker telles én gang', () => {
  const felles = [['a', 'A', 'for'], ['h', 'H', 'mot']], egen = [['a', 'A', 'for'], ['h', 'H', 'for']];
  const s = summarize([v(1, 10, 'Endringer under Forsvarsdepartementet', felles), v(1, 11, 'Endringer under Energidepartementet', felles), v(1, 12, 'Ny saldering', felles), v(2, 13, 'Annen sak', egen)]);
  assert.equal(s.antall, 2);
  assert.equal(s.enighet.A.H, 50, 'ikke 25 %');
  assert.deepEqual(s.oppmote.a, { n: 2, borte: 0 });
  assert.equal(s.voteringer[0].tittel, 'Ny saldering'); assert.equal(s.voteringer[0].sak, 12);
  assert.equal(s.voteringer[0].flere.length, 2); assert.equal(s.voteringer[1].flere, undefined);
  assert.equal(medSak(s.voteringer[0], /forsvar/i).sak, 10);
  assert.equal(medSak(s.voteringer[1], /forsvar/i), null);
});
test('Stortingets korttekster skrives om, andre står urørt', () => {
  assert.equal(temaTxt('Stor bokstav A, B, C, D, D, D, E, F, G, G, H, H, I, I, J, J, J, J, J, K, K, L, L, M, M, N, N, N, O, O, O, O, P, P og Q.'), 'Forslaget fra komiteen, 17 deler (A til Q)');
  assert.equal(temaTxt('Stor bokstav B.'), 'Forslaget fra komiteen, del B');
  assert.equal(temaTxt('romertallene I, II og III.'), 'Forslaget fra komiteen, del I, II og III');
  assert.equal(temaTxt('Tilrådingen'), 'Forslaget fra komiteen');
  assert.equal(temaTxt('Innstillingens tilråding'), 'Forslaget fra komiteen');
  assert.equal(temaTxt('Forslag nr. 2 på vegne av FrP.'), 'Forslag nr. 2 på vegne av FrP.');
});
