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

/* Presisjon: tittlene under er ekte saker som ga feil treff på siden 23.12.2026 */
const sak = (id, korttittel, tittel, x = {}) => compactSak({ id, status: 1, korttittel, tittel, komite: { id: 'K' }, emne_liste: [], saksordfoerer_liste: [], ...x });
const folk2 = [{ id: 'MK', navn: 'Mímir Kristjánsson', parti: 'R', kom: ['K'], reg: {} }, { id: 'VV', navn: 'Kari Valderhaug', parti: 'A', kom: ['K'], reg: {} }, { id: 'DD', navn: 'Dag D', parti: 'H', kom: ['K'], reg: {} }];
const alt = [['1', 'Mímir Kristjánsson', ''], ['2', 'Valderhaug AS', ''], ['3', 'Prøvebanken AS', 'Bankvirksomhet, sparebank'], ['4', 'Kraftverket AS', 'Produksjon av elektrisitet fra vannkraft'], ['5', 'Hytte AS', 'Utleie av egen fast eiendom'], ['6', 'Oljeservice AS', 'Utvinning av råolje'], ['7', 'Skipet AS', 'Rederi'], ['8', 'Kontroll AS', '']].map(([n, navn, nar]) => ({ nr: '90000000' + n, navn, nar, roles: { DD: ['Styreleder'] }, decl: [] }));
const kjor = saker => buildRadar({ saker, reps: folk2, cos: alt, today: '2026-12-23' }).saker;

test('presisjon: forslagsstillere og personnavn er ikke selskaper', () => {
  assert.equal(kjor([sak(1, 'Representantforslag om å bekjempe bostedsløshet blant barnefamilier', 'Representantforslag fra stortingsrepresentantene Mímir Kristjánsson, Kari Valderhaug og Dag D om å bekjempe bostedsløshet blant barnefamilier')]).length, 0);
  assert.equal(kjor([sak(1, 'Interpellasjon fra Valderhaug og Mímir Kristjánsson')]).length, 0);
  assert.deepEqual(kjor([sak(1, 'Statens kjøp av Valderhaug AS')])[0].grunn.navn, ['Valderhaug'], 'med selskapsform er det selskapet');
});
test('presisjon: vanlige ord er ikke selskapsnavn', () => {
  assert.equal(kjor([sak(1, 'Kontroll av ordningen')]).length, 0);
  assert.equal(kjor([sak(1, 'Bedre kontroll over eksporten')]).length, 0);
});
test('presisjon: bransjen må være det saken gjelder', () => {
  const sek = t => kjor([sak(1, t)])[0]?.grunn.sektorer || [];
  assert.deepEqual(sek('Representantforslag om å styrke private barnehagers rettssikkerhet gjennom endringer i finansieringsforskriften'), []);
  assert.deepEqual(sek('Endringer i regnskapsloven mv. (forenkling)'), []);
  assert.deepEqual(sek('Ikrafttredelse og kraftige kutt i flyktningstrømmen'), []);
  assert.deepEqual(sek('Tilfeldige utgifter og inntekter, finansadministrasjon, utbytte, 90-poster, Statens pensjonsfond utland'), []);
  assert.deepEqual(sek('Skatter og avgifter 2027'), []); assert.deepEqual(sek('Skatte- og avgiftsinntekter 2027'), []);
  assert.deepEqual(sek('Endringer i verdipapirfondloven (adgang til å inngå inntektsdelingsavtaler)'), ['finans']);
  assert.deepEqual(sek('Representantforslag om å sikre videre drift av gasskraftverket i Hammerfest').sort(), ['kraft', 'olje']);
  assert.deepEqual(sek('Representantforslag om å skattelegge ekstraordinære overskudd i olje- og gasselskaper'), ['olje']);
  assert.deepEqual(sek('Representantforslag om midlertidig stans av økt strømforbruk til datasentre (S-delen)'), ['kraft']);
});
test('S-delen og L-delen vises som én sak med alle voteringene', () => {
  const s = [sak(1, 'Petroleumsskattelovgivningen – teknisk revisjon (S-delen)'), sak(2, 'Petroleumsskattelovgivningen – teknisk revisjon (L-delen)')];
  const R = buildRadar({ saker: s, reps: folk2, cos: alt, stemmer: [{ sak: 1, d: '2026-12-14', res: [['DD', 'H', 'for']] }, { sak: 2, d: '2026-12-08', res: [['DD', 'H', 'mot']] }], today: '2026-12-23' }).saker;
  assert.equal(R.length, 1); assert.equal(R[0].t, 'Petroleumsskattelovgivningen – teknisk revisjon'); assert.equal(R[0].voteringer, 2);
  assert.deepEqual(R[0].pers.find(p => p.id === 'DD').st, { for: 1, mot: 1, borte: 0 });
});
test('selskapets bransje: fiskeolje er ikke oljebransjen, og et investeringsselskap er ikke en bank', () => {
  const sek = om => interests({ reps: folk2, cos: [{ nr: '1', navn: 'X AS', nar: om, roles: { DD: ['Styreleder'] }, decl: [] }] }).get('DD').get('x').sektorer;
  assert.deepEqual(sek('Salmon farming, fishmeal and fish oil'), ['sjomat']);
  assert.deepEqual(sek('Porteføljeinvesteringer i verdipapirer'), []);
  assert.deepEqual(sek('Online marketplaces for jobs, cars and real estate classifieds'), []);
  assert.deepEqual(sek('An international oil and gas company'), ['olje']);
  assert.equal(interests({ reps: folk2, trades: [{ rep: 'DD', d: '2026-01-01', k: 'K', sel: 'TELENOR ASA' }] }).get('DD').get('telenor').navn, 'Telenor');
});
