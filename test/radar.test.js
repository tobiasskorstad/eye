import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRadar, interests, coBase } from '../src/radar.js';
import { compactSak } from '../src/votes.js';
import { programOrgs, orgName } from '../src/horinger.js';

const reps = [
  { id: 'AA', navn: 'Anne A', parti: 'H', kom: ['FINANS'], reg: { 9: 'Eier privat aksjer i: Equinor, Mowi ASA 200 aksjer' } },
  { id: 'BB', navn: 'Bjørn B', parti: 'A', kom: ['NÆRING'], reg: {} },
  { id: 'CC', navn: 'Cecilie C', parti: 'SV', kom: ['HELSE'], reg: {} },
];
const trades = [{ rep: 'BB', d: '2026-11-10', k: 'K', sel: 'Mowi', ant: 100, ver: 20000 }, { rep: 'CC', d: '2026-01-01', k: 'S', sel: 'Kongsberg Gruppen', ant: 10, ver: 3000 }];
const cos = [{ nr: '999999999', navn: 'Laksefjord AS', nar: 'Akvakultur i hav og kyst', roles: { CC: ['Styreleder'] }, decl: [] }];
const aksjer = { MOWI: { tick: 'MOWI', navn: 'Mowi ASA', bransje: ['seafood'] }, EQNR: { tick: 'EQNR', navn: 'Equinor ASA', om: 'Equinor is an international energy company' }, KOG: { tick: 'KOG', navn: 'Kongsberg Gruppen ASA' } };

test('interesser: handler, eierskap i fritekst og verv slås sammen per selskap', () => {
  const m = interests({ reps, trades, cos, aksjer });
  assert.equal(coBase('Mowi ASA'), 'Mowi');
  assert.ok(m.get('AA').get('equinor').eier);
  assert.ok(m.get('AA').get('mowi').eier);
  assert.equal(m.get('BB').get('mowi').handler.length, 1);
  assert.deepEqual(m.get('CC').get('laksefjord').roller, ['Styreleder']);
  assert.deepEqual(m.get('BB').get('mowi').sektorer, ['sjomat']);
});

test('radar: navnetreff, bransjetreff, komité, saksordfører, stemmer og dager fra votering', () => {
  const saker = [
    compactSak({ id: 1, status: 1, korttittel: 'Endringer i petroleumsskatten for Equinor', komite: { id: 'FINANS', navn: 'Finanskomiteen' }, emne_liste: [], saksordfoerer_liste: [] }),
    compactSak({ id: 2, status: 7, korttittel: 'Representantforslag om oppdrett av laks', komite: { id: 'NÆRING', navn: 'Næringskomiteen' }, saksordfoerer_liste: [{ id: 'CC' }] }),
    compactSak({ id: 3, status: 1, korttittel: 'Statsbudsjettet 2027 – havbruk og fiskeri', komite: { id: 'NÆRING' } }),
    compactSak({ id: 4, status: 1, korttittel: 'Kongsberg kommune – grensejustering', komite: { id: 'KOMMFORV' } }),
  ];
  const stemmer = [{ sak: 2, d: '2026-11-20', tema: 'Forslag 1', vedtatt: false, res: [['BB', 'A', 'mot'], ['AA', 'H', 'for']] }];
  const R = buildRadar({ saker, stemmer, reps, trades, cos, aksjer, today: '2026-12-01' });
  const s1 = R.saker.find(s => s.id === 1), s2 = R.saker.find(s => s.id === 2);
  assert.deepEqual(s1.grunn.navn, ['Equinor']);
  assert.equal(s1.pers[0].id, 'AA'); assert.deepEqual(s1.pers[0].roller, ['kom']);
  assert.equal(s2.status, 'til behandling');
  assert.deepEqual(s2.grunn.sektorer, ['sjomat']);
  const bb = s2.pers.find(p => p.id === 'BB'), cc = s2.pers.find(p => p.id === 'CC'), aa = s2.pers.find(p => p.id === 'AA');
  assert.deepEqual(bb.st, { for: 0, mot: 1, borte: 0 });
  assert.equal(bb.int[0].handler[0].dager, 10); assert.equal(bb.naer, 10);
  assert.ok(cc.roller.includes('ord')); assert.equal(cc.int[0].sel, 'Laksefjord');
  assert.ok(aa.int.some(i => i.sel === 'Mowi'));
  assert.equal(s2.nær, 1);
  // Brede budsjettsaker gir ikke bransjetreff, og stedsnavn alene gir ikke selskapstreff
  assert.ok(!R.saker.some(s => s.id === 3));
  assert.ok(!R.saker.some(s => s.id === 4));
});

test('høringer: bare organisasjoner, ikke personnavn', () => {
  assert.equal(orgName('NÆRINGSLIVETS HOVEDORGANISASJON (NHO)'), 'Næringslivets hovedorganisasjon (NHO)');
  assert.equal(orgName('STATKRAFT AS'), 'Statkraft AS');
  const d = { horingsprogram_liste: [{ horingsprogram_element_liste: [{ tekst: 'mandag 20. oktober' }, { tekst: 'Felles høring med 3 instanser' }, { tekst: 'NÆRINGSLIVETS HOVEDORGANISASJON (NHO);Anne Test, viseadm. direktør' }, { tekst: 'NORGES BONDELAG;Per Test' }, { tekst: 'KARI NORDMANN' }, { tekst: 'BELLONA' }, { tekst: 'NHO;Ny person' }] }] };
  assert.deepEqual(programOrgs(d), ['Næringslivets hovedorganisasjon (NHO)', 'Norges bondelag', 'Bellona', 'NHO']);
});
