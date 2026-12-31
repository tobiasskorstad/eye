// Pro-verktøyene og grupperingen i kartet (samme funksjoner som i public/app.js), på en liten oppdiktet graf.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const fn = n => src.match(new RegExp(`function ${n}\\([\\s\\S]*?\\n}\\n`))[0], konst = n => src.match(new RegExp(`const ${n} = [\\s\\S]*?;\\n`))[0];
const F = new Function(`${konst('KT')}${konst('KWEAK')}${konst('coKey')}${konst('nameKey')}const KPERS = t => KT[t][2] === 'p';${src.match(/function kortSel[^\n]*\n/)[0]}${fn('checkList')}${fn('meetings')}${fn('watchDiff')}return { checkList, meetings, watchDiff };`)();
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

/* ---------- anbud, innsideradar, pengespor og veien inn ---------- */
const lin = n => src.match(new RegExp(`(?:^|\\n)((?:async )?function ${n}\\([^\\n]*)\\n`))[1], P2 = new Function(`const DAY = 864e5, nf = String;${konst('KT')}${konst('KWEAK')}${konst('KSTRUCT')}${konst('nameKey')}${konst('anbRe')}${konst('anbBransje')}${konst('anbEn')}${konst('anbUt')}${konst('plussMnd')}${konst('ANBSTOPP')}${konst('anbOrd')}${konst('LOST')}${konst('eierKant')}${konst('pstAv')}${konst('parseBelop')}const KPERS = t => KT[t][2] === 'p';${lin('anbTreff')}\n${fn('anbBrief')}${fn('anbForrige')}${fn('innsideRadar')}${fn('pengeBand')}${fn('kNaer')}return { anbBransje, anbBrief, anbForrige, innsideRadar, pengeBand, kNaer, parseBelop };`)();
const B = JSON.parse(fs.readFileSync(new URL('../content/bransjer.json', import.meta.url), 'utf8')).bransjer;
const KN = { kjop: [['958935420', 'Oslo kommune'], ['', 'Statsbygg']], lev: [['1', 'Rent AS'], ['2', 'Vask AS']], rader: [['3-2026', '2026-05-01', 'Renhold av skoler', 0, [0], 5000, 0, 0], ['2-2025', '2025-03-01', 'Vaskeritjenester', 1, [1], 9000, 0, 0], ['1-2024', '2024-02-01', 'Nytt rådhus', 0, [1], 90000, 0, 0]] };
const AN = { bransjer: B, cpv: { '2-2025': '98310000', '3-2026': '90911200' }, slutt: { '3-2026': ['2027-05-01', 1, 2], '2-2025': ['2030-01-01', 0, 0], '1-2024': ['2026-01-01', 0, 0] }, bud: { '3-2026': 1 }, aapne: [{ id: '9-2026', t: 'Rengjøring av skolebygg, renhold', k: 'Oslo kommune', kn: '958935420', c: '90911200', f: '2027-01-10' }, { id: '8-2026', t: 'Renhold', k: 'Statsbygg', kn: '', c: '', f: '2026-01-01' }] };
AN.kjNr = new Map([['958935420', 0]]); AN.kjNavn = new Map([['oslo kommune', 0], ['statsbygg', 1]]); AN.hos = new Map([[0, [KN.rader[0], KN.rader[2]]], [1, [KN.rader[1]]]]);
test('anbud: markedet for en bransje finner åpne anbud, kontrakter som går ut, og hvem som vinner', () => {
  const b = P2.anbBrief(AN, KN, 'renhold', '2026-12-29');
  assert.deepEqual(b.apne.map(x => x.id), ['9-2026'], 'utløpte frister er ikke med'); assert.deepEqual(b.R.map(r => r[0]), ['3-2026', '2-2025'], 'varekoden for vaskeri hører til renhold, rådhuset gjør ikke'); assert.deepEqual(b.snart.map(x => x.r[0]), ['3-2026']); assert.equal(b.lite.length, 1); assert.equal(b.sum, 14000);
  assert.equal(P2.anbBransje(B, 'IT').navn, 'IT og programvare'); assert.equal(P2.anbBransje(B, 'tolk').navn, 'Tolk og oversettelse'); assert.equal(P2.anbBransje(B, 'ufo'), null);
  assert.equal(P2.anbBrief(AN, KN, 'oslo kommune', '2026-12-29').R.length, 2, 'søk på oppdragsgiver');
  const EN = { ...KN, rader: [['5-2026', '2026-05-01', 'New nursing home in Bodø', 0, [0], 1, 0, 0]] }; assert.equal(P2.anbBrief({ ...AN, engelsk: { sykehjem: 'nursing home' } }, EN, 'sykehjem', '2026-12-29').R.length, 1, 'norske ord finner engelske titler');
});
test('anbud: forrige kontrakt vises bare når den ligner nok', () => {
  assert.equal(P2.anbForrige(AN, KN, AN.aapne[0])[0], '3-2026'); assert.equal(P2.anbForrige(AN, KN, { t: 'Kjøp av busser', k: 'Oslo kommune', kn: '958935420', c: '34121000' }), null); assert.equal(P2.anbForrige(AN, KN, { t: 'Renhold', k: 'Ukjent', kn: '', c: '' }), null);
  // Ekte tilfelle: renhold av et bygg der kraftselskapet leverte fjernvarme. Bygget og sykehuset er felles, men ikke varen.
  const K3 = { kjop: [['1', 'Sykehusinnkjøp HF']], rader: [['7-2026', '2026-06-01', 'District heating Life Science Building, Oslo University Hospital', 0, [0], 9, 0, 0], ['6-2026', '2026-05-01', 'Framework agreement for laundry services', 0, [0], 9, 1, 0]] }, A3 = { cpv: { '7-2026': '09323000', '6-2026': '90919000' }, kjNr: new Map([['1', 0]]), kjNavn: new Map(), hos: new Map([[0, K3.rader]]) }, N3 = { t: 'Daily cleaning the Life Science Building, Oslo University Hospital.', k: 'Sykehusinnkjøp HF', kn: '1', c: '90910000' };
  assert.equal(P2.anbForrige(A3, K3, N3), null, 'samme bygg er ikke nok'); assert.equal(P2.anbForrige(A3, K3, { ...N3, t: 'Framework agreement for cleaning services' }), null, 'vanlige engelske ord teller ikke');
  const K5 = { kjop: [['1', 'Sykehusinnkjøp HF']], rader: [['9-2026', '2026-06-01', 'Cleaning Vestre Viken', 0, [0], 9, 0, 0]] }, A5 = { ...A3, cpv: { '9-2026': '90910000' }, hos: new Map([[0, K5.rader]]) }, N5 = { ...N3, id: 'ny' };
  assert.equal(P2.anbForrige(A5, K5, N5)[0], '9-2026'); assert.equal(P2.anbForrige({ ...A5, sted: { ny: [0], '9-2026': [3] } }, K5, N5), null, 'et annet fylke er en annen avtale'); assert.equal(P2.anbForrige({ ...A5, sted: { ny: [0] } }, K5, N5)[0], '9-2026', 'ukjent sted utelukker ikke');
  const K4 = { kjop: [['1', 'Bodø kommune']], rader: [['8-2026', '2026-06-01', 'Rehabilitation of Aspåsen bridge', 0, [0], 9, 0, 0]] }; assert.equal(P2.anbForrige({ ...A3, cpv: { '8-2026': '45221000' }, hos: new Map([[0, K4.rader]]) }, K4, { t: 'Rehabilitation of Aspåsen bridge, phase 2', k: 'Bodø kommune', kn: '1', c: '45221000' }), null, 'et byggeprosjekt har ingen forrige avtale');
});
test('innsideradar: samme handel meldt for to telles én gang, og selskapets program er ikke med', () => {
  const st = P2.innsideRadar([{ sel: 'H ASA', d: '2026-12-01', k: 'K', ver: 5, navn: 'Per Evindssøn Ås' }, { sel: 'H ASA', d: '2026-12-02', k: 'K', ver: 7, navn: 'Per Eivindssøn Ås' }, { sel: 'H ASA', d: '2026-12-03', k: 'K', ver: 9, navn: 'Pia Ås' }, { sel: 'H ASA', d: '2026-12-04', k: 'K', ver: 3, via: 'Nord En AS' }, { sel: 'H ASA', d: '2026-12-05', k: 'K', ver: 4, via: 'Nord To AS' }], '2026-11-01');
  assert.equal(st[0].nK, 4, 'ulik stavemåte av mellomnavn er én person, ulike selskaper er to');
  const r = P2.innsideRadar([{ sel: 'X ASA', d: '2026-12-01', k: 'K', ver: 100, navn: 'A' }, { sel: 'X ASA', d: '2026-12-01', k: 'K', ver: 100, navn: 'B' }, { sel: 'X ASA', d: '2026-12-02', k: 'A', ver: 9e9 }, { sel: 'X ASA', d: '2020-01-01', k: 'K', ver: 5, navn: 'C' }, { sel: 'X ASA', d: '2026-12-03', k: 'S', ver: 40, navn: 'A' }], '2026-11-01')[0];
  assert.deepEqual([r.sumK, r.sumS, r.nK, r.nS, r.rader.length], [100, 40, 2, 1, 2]);
});
test('funn: ett fra hvert tema før neste runde', () => {
  assert.deepEqual(new Function(`${src.match(/const spredt = [^\n]*/)[0]}; return spredt`)()([{ g: 'A', id: 1 }, { g: 'A', id: 2 }, { g: 'B', id: 3 }, { g: 'A', id: 4 }, { g: 'C', id: 5 }]).map(f => f.id), [1, 3, 5, 2, 4]);
});
test('tilbudsark og konkurrentark: hvem som sitter, hvem som pleier å vinne, og hva det koster', () => {
  const P3 = new Function(`${konst('coKey')}${konst('nameKey')}${konst('anbUt')}${konst('plussMnd')}${fn('tilbudBrief')}${fn('konkBrief')}return { tilbudBrief, konkBrief, anbUt };`)();
  const rad = (id, d, kj, lev, v, u = 0) => [id, d, 'Cleaning', kj, lev, v, 0, u], K = { kjop: [['1', 'Moss kommune'], ['2', 'Statsbygg']], lev: [['a', 'A AS'], ['b', 'B AS'], ['c', 'C AS']], rader: [rad('1-2026', '2026-01-01', 0, [0], 10), rad('2-2026', '2026-02-01', 1, [1], 20), rad('3-2026', '2026-03-01', 1, [1], 30), rad('4-2026', '2026-04-01', 1, [0, 1], 40), rad('5-2026', '2026-05-01', 0, [2], 50), rad('6-2026', '2026-06-01', 1, [2], 9999)] };
  const A = { cpv: { '1-2026': '90910000', '2-2026': '90910000', '3-2026': '90911000', '4-2026': '90919000', '5-2026': '90910000', '6-2026': '45000000' }, slutt: { '1-2026': ['2027-03-01', 0, 0], '5-2026': ['2031-01-01', 0, 0] }, bud: { '1-2026': 1, '2-2026': 3, '3-2026': 5, '4-2026': 2, '5-2026': 4 }, kjNr: new Map([['1', 0], ['2', 1]]), kjNavn: new Map(), hos: new Map() }; for (const r of K.rader) A.hos.set(r[3], [...(A.hos.get(r[3]) || []), r]);
  const b = P3.tilbudBrief(A, K, { id: 'x', k: 'Moss kommune', kn: '1', c: '90910000' }, '2026-12-30');
  assert.equal(b.lik.length, 5, 'bygg er ikke renhold'); assert.equal(b.verdi[1], 30); assert.deepEqual([b.bud.snitt, b.bud.en], [3, 1]); assert.equal(b.lev[0].i, 0, 'en som har vunnet hos kunden før, står foran'); assert.deepEqual(b.snart.map(x => x.r[0]), ['1-2026']);
  assert.ok(!P3.tilbudBrief(A, K, { id: '1-2026', k: '', kn: '1', c: '90910000', ki: 0 }, '2026-12-30').lik.some(r => r[0] === '1-2026'), 'kontrakten sammenlignes ikke med seg selv');
  assert.deepEqual(P3.tilbudBrief(A, K, { id: 'x', k: 'Ukjent', kn: '', c: '' }, '2026-12-30').lik, []);
  const ut = (c, t, ramme = 0) => P3.anbUt({ cpv: { x: c }, slutt: { x: ['2027-07-01', 0, 0] } }, ['x', '', t, 0, [0], 1, ramme]);
  assert.equal(ut('45233100', 'E6 Ranheim-Sveberg'), null, 'en vei bygges én gang'); assert.ok(ut('45000000', 'Framework agreement carpentry', 1)); assert.ok(ut('45233141', 'Operation and maintenance of county roads')); assert.ok(ut('90910000', 'Cleaning'));
  const k = P3.konkBrief(A, K, 1, '2026-12-30'); assert.equal(k.R.length, 3); assert.deepEqual([k.kj[0].n, k.kj[0].sum], [3, 50], 'delte avtaler teller i antall, ikke i beløp'); assert.deepEqual(k.mot.map(x => x[0]).sort(), [0, 2]); assert.equal(k.bud, null, 'for få tall til et snitt');
});
test('pengespor: bare eiere med minst fem prosent får bidragene sine vist, og beløp leses riktig', () => {
  const s = N('c-9', 'sel', 'Selskap AS'), e1 = N('r-1', 'rik', 'Stor Eier'), e2 = N('r-2', 'rik', 'Liten Eier'), p = N('q-H', 'parti', 'H'), L = [{ a: e1, b: s, k: 'eide', label: '40 %', w: 3 }, { a: e2, b: s, k: 'eide', label: '2,5 %', w: 2 }, { a: e1, b: p, k: 'bidrag', label: '1,5 mill. kr (2023–2025)', w: 3 }, { a: e2, b: p, k: 'bidrag', label: '200 000 kr (2025)', w: 2 }], G2 = { nodes: new Map([s, e1, e2, p].map(n => [n.key, n])), adj: new Map([s, e1, e2, p].map(n => [n.key, L.filter(e => e.a === n || e.b === n)])) }, r = P2.pengeBand(G2, s);
  assert.deepEqual(r.eiere.map(x => x.o.navn), ['Stor Eier', 'Liten Eier']); assert.deepEqual(r.gaver.map(x => x.fra.navn), ['Stor Eier']); assert.equal(P2.parseBelop('1,5 mill. kr (2023–2025)'), 15e5); assert.equal(P2.parseBelop('200\u00a0000 kr (2025)'), 200000);
});
test('veien inn: går gjennom styrer framfor en liten aksjepost', () => {
  const m = N('p-m', 'pol', 'Mål'), k = N('i-k', 'ins', 'Kontakt'), x = N('c-x', 'sel', 'X AS', { deg: 2 }), y = N('c-y', 'sel', 'Y ASA', { deg: 2 }), L = [{ a: m, b: y, k: 'eide', w: 1 }, { a: k, b: y, k: 'leder', w: 2 }, { a: m, b: x, k: 'rolle', w: 2 }, { a: k, b: x, k: 'leder', w: 2 }], G3 = { nodes: new Map([m, k, x, y].map(n => [n.key, n])), adj: new Map([m, k, x, y].map(n => [n.key, L.filter(e => e.a === n || e.b === n)])) };
  assert.deepEqual(P2.kNaer(G3, 'p-m').vei('i-k').map(e => e.k), ['leder', 'rolle']); assert.equal(P2.kNaer(G3, 'p-m').vei('finnes-ikke'), null);
  // Ekte tilfelle: Mowi og Vestre har begge fått støtte fra Enova. Det gjør ikke Mowi til en vei inn til eieren av Vestre
  const mo = N('c-m', 'sel', 'Mowi ASA', { deg: 2 }), en = N('d-e', 'stat', 'Enova SF', { deg: 9 }), ve = N('c-v', 'sel', 'Vestre AS', { deg: 2 }), M = [{ a: en, b: mo, k: 'tilsk', w: 1 }, { a: en, b: ve, k: 'tilsk', w: 1 }, { a: m, b: ve, k: 'eide', w: 4 }, { a: en, b: mo, k: 'kontrakt', w: 1 }, { a: en, b: ve, k: 'kontrakt', w: 1 }], G4 = { nodes: new Map([mo, en, ve, m].map(n => [n.key, n])), adj: new Map([mo, en, ve, m].map(n => [n.key, M.filter(e => e.a === n || e.b === n)])) };
  assert.equal(P2.kNaer(G4, 'p-m').vei('c-m'), null); assert.equal(P2.kNaer(G4, 'd-e').vei('c-m').length, 1, 'en leverandør er en vei inn til kjøperen selv');
});
test('møtebrief: deltakerne leses ut av en møteinnkalling', () => {
  const les = new Function(`${konst('nameKey')}${konst('IKKEDELTAKER')}${konst('POSTFELLES')}${fn('deltakere')}return deltakere;`)(), q = t => les(t).map(x => x.q);
  assert.deepEqual(q('Til: Nordmann, Kari Anne <kari@stortinget.no>; Hansen, Ola <ola@prove.no>; Per Vik <per@gmail.com>'), ['Kari Anne Nordmann', 'Ola Hansen', 'Prove', 'Per Vik'], 'etternavnet kan stå først, og Stortinget og Gmail er ikke firmaer');
  assert.deepEqual(q('Kari Nordmann, Ola Hansen, Prøve ASA, DNB Bank ASA'), ['Kari Nordmann', 'Ola Hansen', 'Prøve ASA', 'DNB Bank ASA']);
  assert.deepEqual(q('1. Kari Nordmann (FrP)\n• Ola Hansen, konsernsjef\nMøterom 4\nSelskapet, AS'), ['Kari Nordmann', 'Ola Hansen', 'Selskapet, AS'], 'titler, partier i parentes og møterom er ikke deltakere');
  assert.deepEqual(les('ola.hansen@prove.no').map(x => [x.q, x.fra]), [['Ola Hansen', 'post'], ['Prove', 'post']]);
  assert.deepEqual(q('Kari Nordmann, konsernsjef DNB; Ola Hansen, leder i Prøvelaget'), ['Kari Nordmann', 'DNB', 'Ola Hansen', 'Prøvelaget']);
  assert.deepEqual(les('Nordmann, Ola')[0].alt, ['Nordmann', 'Ola']);
  assert.equal(les([...Array(90)].map((_, i) => 'Navn Nr' + i).join('\n')).length, 60);
});
test('sjekk en liste: forkortelser, børskoder og statsforetak uten SF', () => {
  const L = [N('c-1', 'sel', 'Næringslivets hovedorganisasjon (NHO)'), N('c-2', 'sel', 'DNB Bank ASA', { tick: 'DNB' }), N('c-3', 'sel', 'Statnett SF'), N('c-4', 'sel', 'DNB', { deg: 0 }), N('c-5', 'sel', 'Statnett AS', { deg: 0 })], g2 = { nodes: new Map(L.map(n => [n.key, n])), adj: new Map(), edges: [] };
  assert.deepEqual(F.checkList(g2, 'NHO\nDNB\nStatnett\nnho\nXYZ\nStatnett AS').map(r => r.hits[0]?.key || ''), ['c-1', 'c-2', 'c-3', '', '', 'c-5'], 'uten selskapsform velges det mest koblede');
});
