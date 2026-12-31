// Maktkartet – ingen rammeverk. All tekst fra data går gjennom esc(), alle lenker gjennom url().
'use strict';
const COL = { R: '#8a1020', SV: '#d6336c', MDG: '#58a72a', A: '#e1202d', Sp: '#0f7a3c', KrF: '#e0a800', V: '#0b8f86', H: '#1d6ee0', FrP: '#0a2c66' };
const ORDER = ['R', 'SV', 'MDG', 'A', 'Sp', 'KrF', 'V', 'H', 'FrP'];
const FORM = { AS: 'Aksjeselskap', ASA: 'Allmennaksjeselskap', ENK: 'Enkeltpersonforetak', FLI: 'Forening/lag', STI: 'Stiftelse', SA: 'Samvirkeforetak', ANS: 'Ansvarlig selskap', DA: 'Delt ansvar', IKS: 'Interkommunalt selskap', FKF: 'Fylkeskommunalt foretak', KF: 'Kommunalt foretak', PK: 'Pensjonskasse' };
const PARA = { 2: 'Styreverv mv.', 3: 'Selvstendig næring', 4: 'Lønnet stilling', 5: 'Tidligere arbeidsgiver', 6: 'Framtidig arbeidsgiver', 7: 'Økonomisk støtte', 8: 'Eiendom i næring', 9: 'Selskapsinteresser', '9a': 'Gjeld', 10: 'Utenlandsreiser', 11: 'Gaver', 15: 'Andre forhold' };
const PARA_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '9a', '10', '11', '15'];
const QTYPE = { S: 'Skriftlig spørsmål', M: 'Spørretimen', I: 'Interpellasjon' };

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Bare http(s)-lenker slipper gjennom (stopper javascript:/data:-lenker fra RSS og skrapede kilder).
const url = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? esc(x.href) : '#'; } catch { return '#'; } };
const num = n => Number.isFinite(+n) ? +n : 0;
// Skjermen er mørk: de mørkeste partifargene løftes litt så setene og prikkene synes, uten å bytte farge.
const COLD = { R: '#b8283c', SV: '#e2508a', MDG: '#6cbf3a', A: '#ef3b45', Sp: '#1f9a52', KrF: '#f0b81a', V: '#14b0a5', H: '#4f93ff', FrP: '#2c57b5' };
const col = p => COLD[p] || (/^#[0-9a-f]{6}$/i.test(COL[p]) ? COL[p] : '#7a8496');
const dot = p => `<span class="dot" style="background:${col(p)}"></span>`;
const nf = n => Number(n).toLocaleString('nb-NO');
const sdate = d => d ? new Date(d).toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', day: '2-digit', month: '2-digit', year: '2-digit' }) : '–';
const date = (d, long) => d ? new Date(d).toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', day: 'numeric', month: long ? 'long' : 'short', year: 'numeric' }) : '–';
const org = nr => String(nr).replace(/\D/g, '').replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
const hid = id => String(id).replace(/[^\wÅØÆåøæ]/g, '').replace(/Å/g, 'AA').replace(/Ø/g, 'OE').replace(/Æ/g, 'AE');
const trade = k => k === 'K' ? '<span class="k">Kjøp</span>' : k === 'S' ? '<span class="s">Salg</span>' : 'Uspesifisert';
const flag = f => (f || '').includes('K') ? 'Konkurs' : (f || '').includes('V') ? 'Under avvikling' : '';
// Tre måter å kjøre på: én HTML-fil (EYE_DATA), statisk nettsted (data.json) eller Node-server (/api).
// Uten server går selskapssøk rett mot Brønnøysunds åpne API fra nettleseren.
let SERVER = false;
const BRREG = 'https://data.brreg.no/enhetsregisteret/api/';
const tc = s => String(s || '').toLowerCase().replace(/(^|[\s\-/(])([a-zæøå])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(As|Asa|Sa|Da|Ans|Iks|Fkf|Kf)$/, m => m.toUpperCase());
const brSum = e => ({ nr: String(e.organisasjonsnummer).replace(/\D/g, ''), navn: tc(e.navn), form: e.organisasjonsform?.kode || '', formNavn: e.organisasjonsform?.beskrivelse || '',
  kommune: tc(e.forretningsadresse?.kommune || e.postadresse?.kommune || ''), nar: e.naeringskode1?.beskrivelse || '', ans: e.harRegistrertAntallAnsatte ? num(e.antallAnsatte) : -1,
  ar: String(e.stiftelsesdato || e.registreringsdatoEnhetsregisteret || '').slice(0, 4), flag: (e.konkurs ? 'K' : '') + (e.underAvvikling || e.underTvangsavviklingEllerTvangsopplosning ? 'V' : '') });
async function brGet(p) { if (!/^(enheter|underenheter)(\/\d{9}(\/roller)?|\?size=15&navn=[^/#]*)$/.test(p)) throw new Error('ugyldig oppslag'); const r = await fetch(BRREG + p, { headers: { accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 404) return null; if (!r.ok) throw new Error('Brønnøysund svarte ikke – prøv igjen'); return r.json(); }
async function brSearch(q) {
  const nr = q.replace(/\s/g, '');
  if (/^\d{9}$/.test(nr)) { const e = await brGet('enheter/' + nr); return e ? [brSum(e)] : []; }
  return ((await brGet('enheter?size=15&navn=' + encodeURIComponent(q)))?._embedded?.enheter || []).map(brSum);
}
async function brEnhet(nr) {
  if (!/^\d{9}$/.test(nr)) return null;
  const e = await brGet('enheter/' + nr) || await brGet('underenheter/' + nr); if (!e) return null;
  const roller = await brGet('enheter/' + nr + '/roller').catch(() => null), m = new Map();
  for (const g of roller?.rollegrupper || []) for (const r of g.roller || []) {
    if (!r.person || r.avregistrert) continue; // fødselsdato i svaret brukes ikke
    const navn = [r.person.navn?.fornavn, r.person.navn?.mellomnavn, r.person.navn?.etternavn].filter(Boolean).join(' '), rolle = r.type?.beskrivelse || '';
    const x = m.get(navn); x ? (x.rolle.split(', ').includes(rolle) || (x.rolle += ', ' + rolle)) : m.set(navn, { navn, rolle });
  }
  const known = byNr[brSum(e).nr];
  return { ...brSum(e), personer: [...m.values()].map(p => ({ ...p, rep: known?.ids.find(id => byId[id].navn.toLowerCase() === p.navn.toLowerCase()) })), politikere: (known?.ids || []).map(id => ({ id })) };
}

const PFIX = { Ap: 'A', Frp: 'FrP', Høyre: 'H' }, pp = p => PFIX[p] || p;
let D, reps, byId, byH, cos, byNr, trades, P, holdings = [], govs = [], govById = {}, govByH = {}, insiders = new Map(), stocks = new Map(), owners = new Map();

/* ---------- data ---------- */
async function load() {
  if (window.EYE_DATA) return window.EYE_DATA;
  // Bygget legger adressen med versjonsnummer i <head>, så nettleseren henter filen med én gang og kan gjenbruke den
  const pre = document.querySelector('link[rel=preload][as=fetch]')?.getAttribute('href'), s = await (/^data\.json\?v=[\w-]+$/.test(pre || '') ? fetch(pre) : fetch('data.json', { cache: 'no-cache' })).catch(() => null);
  if (s?.ok) return s.json();
  SERVER = true;
  for (let i = 0; i < 40; i++) {
    const r = await fetch('/api/data');
    if (r.ok) return r.json();
    if (r.status !== 503) throw new Error('HTTP ' + r.status);
    $('repsLede').textContent = 'Dataene hentes for første gang. Det tar noen minutter …';
    await new Promise(s => setTimeout(s, 15000));
  }
  throw new Error('tidsavbrudd');
}
/** Rollene i børsmeldingene står ofte på engelsk. De vanligste vises på norsk, resten slik de står. */
const ROLLER = [[/^(?:vice|deputy) chair/i, 'nestleder i styret'], [/^chair(?:man|person|woman)?(?: of the board.*)?$/i, 'styreleder'], [/^(?:(?:independent|non-executive) )?(?:board member|member of the board.*|director)$/i, 'styremedlem'], [/^(?:ceo|chief executive officer|president and ceo)$/i, 'konsernsjef'], [/^(?:cfo|chief financial officer)$/i, 'finansdirektør'], [/^(?:coo|chief operating officer)$/i, 'driftsdirektør'], [/^(?:cto|chief technology officer)$/i, 'teknologidirektør'], [/^managing director$/i, 'administrerende direktør'], [/^general counsel$/i, 'juridisk direktør'], [/^(?:evp|executive vice president)$/i, 'konserndirektør'], [/^deputy employee representative/i, 'varamedlem for de ansatte'], [/^employee representative/i, 'ansattrepresentant']];
const rolleNo = r => { const t = String(r || '').trim(), m = ROLLER.find(([re]) => re.test(t)); return m ? m[1] : r; };
function prepare(d) {
  D = d;
  reps = D.reps.map(r => ({ ...r, parti: String(r.parti).replace(/[^\wÅØÆåøæ]/g, ''), h: hid(r.id), reg: r.reg || {}, cos: [], trades: [] }));
  byId = Object.fromEntries(reps.map(r => [r.id, r]));
  byH = Object.fromEntries(reps.map(r => [r.h, r]));
  const gov = Object.fromEntries((D.pep?.regjering || []).map(g => [g.id, { navn: g.navn, parti: pp(g.parti), rolle: g.tittel, trades: [] }]));
  const tidl = Object.fromEntries((D.tidligere || []).map(p => [p.id, { ...p, parti: pp(p.parti), tidligere: true, trades: [] }]));
  trades = [...D.trades.map(t => ({ ...t, r: t.tid ? tidl[t.tid] : byId[t.rep] })), ...(D.pep?.trades || []).map(t => ({ ...t, r: gov[t.pep] }))].filter(t => t.r).sort((a, b) => b.d.localeCompare(a.d));
  const NONE = /^(nei|ingen|har ingen|jeg har ingen|-|x)\b/i;
  holdings = [
    ...reps.map(r => ({ navn: r.navn, h: r.h, rid: r.id, parti: r.parti, gruppe: 'Stortinget', rolle: r.vara ? 'Vararepresentant' : 'Stortingsrepresentant', tekst: r.reg?.['9'] || '' })),
    ...(D.pep?.regjering || []).map(g => ({ navn: g.navn, g: hid(g.id), gid: g.id, parti: pp(g.parti), gruppe: 'Regjeringen', rolle: g.tittel, tekst: g.reg ? g.reg['9'] || '' : '', mangler: !g.reg })),
    ...(D.pep?.statssek || []).map(s => ({ navn: s.navn, parti: pp(s.parti), gruppe: 'Statssekretærer og politiske rådgivere', rolle: 'Statssekretær eller politisk rådgiver', tekst: s.felt?.aksjer || '' })),
  ].map(x => ({ ...x, eier: !!x.tekst && !NONE.test(x.tekst.trim()) }));
  trades.forEach(t => t.r.trades.push(t));
  govs = (D.pep?.regjering || []).map(g => ({ ...g, parti: pp(g.parti), trades: gov[g.id].trades }));
  govById = Object.fromEntries(govs.map(g => [g.id, g])); govByH = Object.fromEntries(govs.map(g => [hid(g.id), g]));
  for (const x of D.innside || []) if (x.rolle) x.rolle = rolleNo(x.rolle);
  insiders = new Map(); stocks = new Map(); owners = new Map(); SBN.clear(); G = null; EVENTS = null;
  // Aksjer: alle selskaper med innsidehandel eller flaggemeldinger, pluss beskrivelsen fra byggeren
  const stockOf = x => { const k = slug(x.tick || x.sel); if (!k) return null; let st = stocks.get(k);
    if (!st) { const a = D.aksjer?.[x.tick || x.sel] || {}; st = { k, tick: x.tick || null, navn: x.sel, om: a.om || null, omDato: a.omDato, omU: a.omU, ins: [], flag: [], pol: [] }; stocks.set(k, st); }
    return st; };
  for (const [key, a] of Object.entries(D.aksjer || {})) { const st = stockOf({ tick: a.tick, sel: a.navn }); if (st) Object.assign(st, { notert: !!a.notert || !!st.notert, marked: a.marked, web: a.web, stiftet: a.stiftet, bransje: a.bransje, wdesc: a.wdesc, om: st.om || a.om, omDato: st.omDato || a.omDato, omU: st.omU || a.omU }); }
  for (const x of D.innside || []) stockOf(x)?.ins.push(x);
  for (const f of D.flagging || []) { stockOf(f)?.flag.push(f); if (f.eier) { const k = slug(f.eier); const o = owners.get(k) || { s: k, navn: f.eier, list: [] }; o.list.push(f); owners.set(k, o); } }
  for (const t of trades) { const st = stockByName(t.sel); if (st) st.pol.push(t); }
  for (const x of D.innside || []) if (x.navn) { const k = slug(x.navn); if (!k) continue; const e = insiders.get(k) || { s: k, navn: x.navn, list: [], pol: x.pol }; e.list.push(x); insiders.set(k, e); }
  cos = D.cos.map(c => ({ ...c, ids: [...new Set([...(c.decl || []), ...Object.keys(c.roles || {})])].filter(i => byId[i]) }));
  cos.forEach(c => c.ids.forEach(i => byId[i].cos.push(c)));
  byNr = Object.fromEntries(cos.map(c => [c.nr, c]));
  P = D.partier || null;
  reps.forEach(r => r.key = (r.navn + ' ' + r.fylke + ' ' + r.parti).toLowerCase());
  cos.forEach(c => c.key = (c.navn + ' ' + c.nr).toLowerCase());
}

/* ---------- visninger og faner ---------- */
const VIEWS = ['home', 'tema', 'pro', 'idag', 'funn', 'anbud', 'veien', 'penger', 'kjop', 'frister', 'innspill', 'lobby', 'lobbyorg', 'sak', 'rapport', 'brief', 'sjekk', 'vakt', 'radar', 'kart', 'nytt', 'eiendom', 'aksjonaerer', 'makt', 'questions', 'money', 'listed', 'short', 'sea', 'stotte', 'olje', 'kontrakter', 'bistand', 'bland', 'bmott', 'bavt', 'bdet', 'etater', 'moter', 'partistyrer', 'judges', 'judge', 'gov', 'minister', 'person', 'stock', 'owner', 'owners', 'flagging', 'insider', 'holdings', 'konto', 'personvern', 'reps', 'rep', 'votes', 'agree', 'parties', 'party', 'promises', 'news', 'dummies', 'trades', 'cos', 'org', 'facts', 'om', 'fund', 'budget', 'budgetitem', 'fundinv', 'fundex', 'ansvar', 'state', 'ftf', 'door', 'media'];
/** Alt på nettstedet, samlet i fem temaer. Hvert tema har emner, og hvert emne har én eller flere sider. Menyen, fanene, samlesidene og forsiden bygges herfra.
 *  Side: [adresse, navn på fanen, hva du finner der, tall med ord]. Tallet vises på samlesiden når det finnes. */
const OMR = [
  { id: 'folk', navn: 'Folk med makt', lede: 'Hvem som bestemmer i Norge, hva de eier, og hvem som prøver å påvirke dem.', emner: [
    ['Stortinget', [
      ['stortinget', 'Representanter', 'Verv, selskaper og aksjer for hver representant.', () => pl(reps.length, 'person', 'personer')],
      ['sporsmal', 'Spørsmål', 'Hva de spør regjeringen om.', () => tallOrd(reps.reduce((a, r) => a + num(r.q), 0), 'spørsmål')],
      ['voteringer', 'Voteringer', 'Hva partiene stemte i hver sak.', () => tallOrd(D.stemmer?.antall, 'voteringer')],
      ['enighet', 'Hvem stemmer likt', 'Hvor ofte partiene er enige.']]],
    ['Regjeringen', [
      ['regjeringen', 'Statsrådene', 'Statsrådene og statssekretærene, og hva de eier.', () => pl(govs.length, 'statsråd', 'statsråder')],
      ['etater', 'Ledere i staten', 'Hvem som leder departementene og etatene.', () => tallOrd(D.styring?.etater?.length, 'etater')]]],
    ['Partiene', [
      ['partier', 'Oversikt', 'Hva de vil, og hvordan de ligger an.', () => tallOrd(P && Object.keys(P.partier).length, 'partier')],
      ['partistyrer', 'Styrene', 'Hvem som styrer hvert parti.'],
      ['partipenger', 'Pengene', 'Hvem som gir penger til partiene.'],
      ['lofter', 'Løftene', 'Hva regjeringen lovet, og hva som er gjort.', () => tallOrd(D.lofter?.regjering?.lofter?.length, 'løfter')],
      ['nyheter', 'Nyhetene', 'Siste saker om hvert parti.']]],
    ['Dommerne', [['dommere', 'Dommere', 'Dommernes aksjer, verv og oppdrag ved siden av jobben.', () => tallOrd(D.dommereAntall, 'dommere')]]],
    ['Aksjer og verv', [
      ['handler', 'Aksjehandler', 'Aksjene politikerne har kjøpt og solgt.', () => tallOrd(D.trades?.length, 'handler')],
      ['aksjeposter', 'Oppgitte aksjer', 'Det politikerne selv har oppgitt at de eier.', () => tallOrd(holdings.filter(x => x.eier).length, 'personer')],
      ['aksjonaerer', 'Aksjer per 31.12', 'Hva folk med makt eide ved årsskiftet, fra Aksjonærregisteret.'],
      ['eiendom', 'Eiendom', 'Næringseiendom politikerne har oppgitt.'],
      ['selskaper', 'Selskaper', 'Selskapene politikerne eier eller har verv i.', () => tallOrd(cos.length, 'selskaper')]]],
    ['Påvirkning', [
      ['lobby', 'Innspill til Stortinget', 'Organisasjonene som møter på høring og sender innspill.', () => tallOrd(D.paavInfo?.org, 'organisasjoner')],
      ['moter', 'Møter med statsråder', 'Hvem statsrådene møter og besøker.', () => tallOrd(D.moter?.moter?.length, 'møter')],
      ['svingdora', 'Svingdøra', 'Når politikere går til nye jobber, og karantenene.', () => tallOrd(D.staten?.karantene?.vedtak?.length, 'vedtak')]]],
  ] },
  { id: 'naeringsliv', navn: 'Næringslivet', lede: 'Hvem som eier de store selskapene, hvem som handler aksjene, og hvem som eier havet, oljen og avisene.', emner: [
    ['Børsen', [
      ['eiere', 'Oversikt', 'De største kjøpene, salgene og eierne akkurat nå.'],
      ['borsselskaper', 'Selskapene', 'Alle selskapene på Oslo Børs.', () => tallOrd([...stocks.values()].filter(x => x.notert).length, 'selskaper')],
      ['innside', 'Innsidehandler', 'Når ledelsen kjøper og selger aksjer i eget selskap.', () => tallOrd(D.innside?.length, 'handler')],
      ['storeeiere', 'Store eiere', 'Hvem som har kjøpt seg opp eller ned.', () => tallOrd(D.flagging?.length, 'meldinger')],
      ['short', 'Shortsalg', 'Hvem som tjener på at kursen faller.', () => tallOrd(SHORT().filter(x => x.pst > 0).length, 'selskaper')]]],
    ['Olje, fisk og havbruk', [
      ['oljefeltene', 'Olje og gass', 'Hvem som eier hvert felt, og hva som er igjen.', () => tallOrd(D.sokkel?.felt?.length, 'felt')],
      ['havbruk', 'Havbruk og fiske', 'De største oppdretterne og fiskebåtrederne.']]],
    ['Mediene', [['mediene', 'Mediene', 'Hvem som eier avisene, og hvem som får støtte.', () => tallOrd(D.medier?.aviser?.length, 'aviser')]]],
  ] },
  { id: 'statspenger', navn: 'Statens penger', lede: 'Hvor pengene kommer fra, hva de brukes på, og hvem som får dem.', emner: [
    ['Statsbudsjettet', [['statsbudsjettet', 'Statsbudsjettet', 'Hva staten bruker penger på, og hva partiene ville endret.']]],
    ['Støtte og kontrakter', [
      ['stotte', 'Støtte til bedrifter', 'Hvem som får tilskudd, lån og skattelettelser.', () => tallOrd(D.stotteInfo?.mottakere, 'mottakere')],
      ['kontrakter', 'Offentlige kontrakter', 'Hvem stat og kommune kjøper fra.', () => tallOrd(D.kontraktInfo?.n, 'kontrakter')]]],
    ['Bistand', [
      ['bistand', 'Oversikt', 'Hvor mye Norge gir, og hvor pengene tar veien.', () => D.bistandInfo ? money2(D.bistandInfo.sum * 1000) : ''],
      ['bistandland', 'Landene', 'Hva hvert land får, og hva det går til.', () => tallOrd(D.bistandInfo?.land, 'land')],
      ['bistandmottakere', 'Mottakerne', 'Organisasjonene som får pengene.', () => tallOrd(D.bistandInfo?.mottakere, 'mottakere')],
      ['bistandavtaler', 'Avtalene', 'Søk i hver eneste avtale.', () => tallOrd(D.bistandInfo?.n, 'avtaler')]]],
    ['Fondene', [
      ['oljefondet', 'Oljefondet', 'Hvor stort det er, og hvor mye som brukes.', () => D.oljefondet?.verdi?.[1] ? `${nf(D.oljefondet.verdi[1])} mrd. kr` : ''],
      ['fondinvesteringer', 'Investeringene', 'Selskapene oljefondet eier.', () => tallOrd(D.oljefondet?.antall?.aksjer, 'selskaper')],
      ['fondutelukket', 'Utelukket', 'Selskapene oljefondet ikke får eie, og hvorfor.'],
      ['folketrygdfondet', 'Folketrygdfondet', 'Statens sparepenger i Norge og Norden.']]],
    ['Statens selskaper', [['staten', 'Statens selskaper', 'Selskapene staten eier, og hvem som leder dem.', () => tallOrd(D.staten?.eierskap?.selskaper?.length, 'selskaper')]]],
  ] },
  { id: 'forsta', navn: 'Forstå politikken', lede: 'De store sakene forklart enkelt, og tall du kan bruke når noen påstår noe.', emner: [
    ['Politikk forklart', [['forklart', 'Politikk forklart', 'Sak for sak, og hvilke partier du er enig med.', () => tallOrd(D.dummies?.tema?.length, 'saker')]]],
    ['Faktasjekk', [['faktasjekk', 'Faktasjekk', 'Sjekk påstander mot SSB, Norges Bank og Faktisk.no.', () => tallOrd(D.faktasjekk?.sjekker?.length, 'faktasjekker')]]],
    ['Siste hendelser', [['nytt', 'Siste hendelser', 'Alt nytt fra registrene, samlet i én liste.']]],
  ] },
  { id: 'pro', navn: 'Pro', emner: [
    ['Min dag', [['idag', 'Min dag'], ['funn', 'Dagens funn'], ['vakt', 'Vaktliste']]],
    ['Vinn kontrakter', [['anbud', 'Anbud og kontrakter'], ['veien', 'Veien inn']]],
    ['Følg pengene', [['penger', 'Pengesporet'], ['kjop', 'Innsideradaren']]],
    ['Påvirk en sak', [['sak', 'Hvem avgjør saken?'], ['frister', 'Frister og høringer']]],
    ['Undersøk noen', [['brief', 'Møtebrief'], ['rapport', 'Bakgrunnsrapport'], ['sjekk', 'Sjekk en liste'], ['radar', 'Habilitetsradaren']]],
  ] },
];
const tallOrd = (n, ord) => n > 1 ? `${nf(n)} ${ord}` : '';
/** Side → [tema, emne]. */
const EMNE = new Map(OMR.flatMap(t => t.emner.flatMap(e => e[1].map(x => [x[0], [t, e]]))));
const synlig = h => h !== 'aksjonaerer' || ARmeta();
const emneHref = e => '#' + e[1][0][0];
/** Sidemenyen: temaene, med emnene under. Temaet du er i, står åpent; de andre åpner du selv, og valget huskes. Sidene i et emne er faner øverst på siden. */
const MENY = 'eye-meny', menyOpen = () => new Set([store.get(MENY) || []].flat().filter(x => typeof x === 'string')), menyLukket = new Set();
function menySett(ns, on) { const b = ns.querySelector('.ntb'); if (!b) return; b.setAttribute('aria-expanded', String(on)); b.setAttribute('aria-label', `${on ? 'Skjul' : 'Vis'} sidene under ${ns.querySelector('.nt').textContent}`); ns.querySelector('.nsub').hidden = !on; }
function sideNav() {
  const nav = $('mainnav'); if (!nav || nav.dataset.ok) return;
  const rad = (h, l) => `<div class="ns"><a class="nt" href="#${h}">${esc(l)}</a></div>`;
  nav.innerHTML = rad('oversikt', 'Forsiden') + rad('kart', 'Kartet') + OMR.map(t => `<div class="ns" data-t="${t.id}"><div class="nth"><a class="nt" href="#${t.id}">${esc(t.navn)}</a><button type="button" class="ntb" aria-controls="ns-${t.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></div><div class="nsub" id="ns-${t.id}">${t.emner.map(e => `<a href="${emneHref(e)}" data-e="${esc(e[0])}">${esc(e[0])}</a>`).join('')}</div></div>`).join('') + '<div class="sist" id="sist" hidden></div>';
  nav.addEventListener('click', e => { const b = e.target.closest('.ntb'); if (!b) return; const ns = b.closest('.ns'), on = b.getAttribute('aria-expanded') !== 'true', S = menyOpen(); on ? (S.add(ns.dataset.t), menyLukket.delete(ns.dataset.t)) : (S.delete(ns.dataset.t), menyLukket.add(ns.dataset.t)); store.set(MENY, S.size ? [...S] : null); menySett(ns, on); });
  nav.dataset.ok = '1';
  // Mobil og nettbrett: menyen er en skuff som glir inn fra venstre
  const open = on => { document.body.classList.toggle('mopen', on); $('scrim').hidden = !on; $('menuBtn').setAttribute('aria-expanded', String(on)); if (on) $('side').querySelector('[aria-current=page]')?.focus({ preventScroll: true }); else if ($('side').contains(document.activeElement)) $('menuBtn').focus({ preventScroll: true }); };
  $('menuBtn').addEventListener('click', () => open(!document.body.classList.contains('mopen')));
  $('sideClose').addEventListener('click', () => open(false));
  $('scrim').addEventListener('click', () => open(false));
  $('side').addEventListener('click', e => { if (e.target.closest('a[href]') && document.body.classList.contains('mopen')) open(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('mopen')) open(false); });
}
/** Samleside for et tema: hvert emne med sidene sine, hva du finner der og hvor mye det er. */
function temaView(id) {
  const t = OMR.find(x => x.id === id);
  $('v-tema').innerHTML = `<h1>${esc(t.navn)}</h1><p class="lede">${esc(t.lede)}</p><div class="emner">${t.emner.map(([navn, sider]) => `<section><h2><a href="#${sider[0][0]}">${esc(navn)}</a></h2><ul>${sider.filter(([h]) => synlig(h)).map(([h, l, om, tall]) => `<li><a href="#${h}">${sider.length > 1 ? `<b>${esc(l)}</b>` : ''}<span>${esc(om)}</span></a>${(x => x ? `<span class="n">${esc(x)}</span>` : '')(tall && safe(tall, ''))}</li>`).join('')}</ul></section>`).join('')}</div>`;
}
/** Personvernerklæringen skal si hvem som er ansvarlig og hvordan du når dem (personvernforordningen artikkel 13 og 14). */
function personvernKontakt() { const K = D.kontakt || {}; $('pvAnsvar').innerHTML = `Behandlingsansvarlig er ${K.ansvarlig ? esc(K.ansvarlig) : 'eieren av Maktkartet'}. ${epost() ? `Kontakt: <a href="mailto:${esc(epost())}">${esc(epost())}</a>.` : 'Kontakt: se <a href="#ansvar">Ansvar og retting</a>.'}`; }
const HASHVIEW = { folk: ['tema', 'folk'], naeringsliv: ['tema', 'naeringsliv'], statspenger: ['tema', 'statspenger'], forsta: ['tema', 'forsta'], oversikt: ['home', 'ov'], pro: ['pro', 'ra'], idag: ['idag', 'ra'], funn: ['funn', 'ra'], anbud: ['anbud', 'ra'], veien: ['veien', 'ra'], penger: ['penger', 'ra'], kjop: ['kjop', 'ra'], sak: ['sak', 'ra'], brief: ['brief', 'ra'], frister: ['frister', 'ra'], lobby: ['lobby', 'st'], rapport: ['rapport', 'ra'], sjekk: ['sjekk', 'ra'], vakt: ['vakt', 'ra'], radar: ['radar', 'ra'], kart: ['kart', 'ka'], nytt: ['nytt', 'ov'], eiendom: ['eiendom', 'pe'], aksjonaerer: ['aksjonaerer', 'pe'], dommere: ['judges', 'do'], regjeringen: ['gov', 'rg'], stortinget: ['reps', 'st'], sporsmal: ['questions', 'st'], voteringer: ['votes', 'st'], enighet: ['agree', 'st'], partier: ['parties', 'pa'], partipenger: ['money', 'pa'], borsselskaper: ['listed', 'ei'], short: ['short', 'ei'], havbruk: ['sea', 'ei'], oljefeltene: ['olje', 'ei'], stotte: ['stotte', 'of'], kontrakter: ['kontrakter', 'of'], bistand: ['bistand', 'of'], bistandland: ['bland', 'of'], bistandmottakere: ['bmott', 'of'], bistandavtaler: ['bavt', 'of'], etater: ['etater', 'rg'], moter: ['moter', 'rg'], partistyrer: ['partistyrer', 'pa'], lofter: ['promises', 'pa'], nyheter: ['news', 'pa'], handler: ['trades', 'pe'], aksjeposter: ['holdings', 'pe'], innside: ['insider', 'ei'], eiere: ['owners', 'ei'], storeeiere: ['flagging', 'ei'], selskaper: ['cos', 'pe'], faktasjekk: ['facts', 'fa'], forklart: ['dummies', 'du'], om: ['om', 'om'], statsbudsjettet: ['budget', 'of'], oljefondet: ['fund', 'of'], fondinvesteringer: ['fundinv', 'of'], fondutelukket: ['fundex', 'of'], konto: ['konto', 'ko'], personvern: ['personvern', 'ko'], ansvar: ['ansvar', 'om'], staten: ['state', 'of'], folketrygdfondet: ['ftf', 'of'], svingdora: ['door', 'rg'], mediene: ['media', 'ei'] };
function show(v, sec, sub) {
  document.documentElement.dataset.sek = sec || 'ov';
  document.documentElement.dataset.v = v;
  for (const x of VIEWS) $('v-' + x).hidden = x !== v;
  safe(sideNav);
  const [tema, emne] = EMNE.get(sub) || [], her = decodeURIComponent(location.hash.slice(1)).replace(/^funn-.*/, 'funn') || 'oversikt', id = v === 'tema' ? sec : v === 'pro' ? 'pro' : v === 'home' ? 'oversikt' : v === 'kart' ? 'kart' : '';
  for (const a of document.querySelectorAll('#mainnav .ns a')) { const on = a.dataset.e ? a.dataset.e === emne?.[0] : a.getAttribute('href').slice(1) === id; on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); a.closest('.ns').classList.toggle('on', on || (!!a.dataset.e && a.closest('.ns').classList.contains('on'))); }
  { const S = menyOpen(), nå = tema?.id || (v === 'tema' ? sec : v === 'pro' ? 'pro' : ''); if (nå !== show.tema) { show.tema = nå; menyLukket.clear(); } for (const ns of document.querySelectorAll('#mainnav .ns[data-t]')) menySett(ns, !menyLukket.has(ns.dataset.t) && (ns.dataset.t === nå || S.has(ns.dataset.t))); sistVis(); }
  // Faner mellom sidene i emnet. Profiler har egen tilbakelenke og trenger dem ikke.
  const faner = emne && emne[1].some(([h]) => h === her) ? emne[1].filter(([h]) => synlig(h) || h === sub) : [];
  $('subnav').innerHTML = faner.length > 1 ? `<div>${faner.map(([h, l]) => `<a href="#${h}"${h === sub ? ' aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</div>` : '';
  // Aktiv fane skal alltid synes på mobil, der fanene kan rulles sidelengs
  const cur = document.querySelector('#subnav [aria-current]'), nav = $('subnav').firstElementChild;
  if (cur && nav && $('subnav').scrollWidth > $('subnav').clientWidth) $('subnav').scrollLeft = cur.offsetLeft - ($('subnav').clientWidth - cur.offsetWidth) / 2;
  safe(rulWire);
  // Valgt punkt i sidemenyen skal synes også når menyen er lang
  const sc = document.querySelector('#mainnav [aria-current]'), side = $('side');
  if (sc && side) { const r = sc.getBoundingClientRect(), b = side.getBoundingClientRect(); if (r.bottom > b.bottom - 60 || r.top < b.top) side.scrollTop += r.top - b.top - b.height / 3; }
  document.querySelector('.top')?.classList.remove('hide');
}
/** Rader som kan rulles sidelengs: viser en myk kant bare på siden der det er mer å se. */
function rulWire() {
  for (const el of document.querySelectorAll('#subnav,.view:not([hidden]) .tabs,.view:not([hidden]) .btabs')) {
    const sjekk = () => { const r = el.scrollWidth - el.clientWidth; el.classList.toggle('rul', r > 2); el.classList.toggle('mv', el.scrollLeft > 4); el.classList.toggle('mh', el.scrollLeft < r - 4); };
    if (!el.dataset.rul) { el.dataset.rul = '1'; el.addEventListener('scroll', sjekk, { passive: true }); addEventListener('resize', sjekk, { passive: true }); }
    sjekk();
  }
}
// Mobil: toppen glir bort når du blar ned og kommer tilbake når du blar opp, så innholdet får plass.
{ let last = 0; addEventListener('scroll', () => { const y = scrollY, top = document.querySelector('.top'); if (!top || !matchMedia('(max-width:720px)').matches) return; if (y > last + 6 && y > 140 && !top.contains(document.activeElement)) top.classList.add('hide'); else if (y < last - 6 || y < 140) top.classList.remove('hide'); last = y; }, { passive: true }); }
try { history.scrollRestoration = 'manual'; } catch { }
const saveY = () => { try { history.replaceState({ ...(history.state || {}), y: Math.round(scrollY) }, ''); } catch { } };
addEventListener('click', e => { if (e.target.closest('a[href^="#"],tr[data-go]')) saveY(); }, { capture: true });
{ let t = 0; addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(saveY, 150); }, { passive: true }); }

/* ---------- lange lister: de første 10–20 radene, resten med «Vis flere» ---------- */
const FOLD = { step: 25, n: new Map(), get first() { return matchMedia('(min-width:900px)').matches ? 20 : 10; } };
/** Skjuler rader etter grensen. Rekkefølgen i tabellen gjelder, så sortering og filtre virker på hele listen. */
function foldTable(tb) {
  const view = tb.closest('.view'), tab = tb.tagName === 'TBODY', wrap = tab ? tb.closest('.tw') || tb.closest('table') : tb; if (!view || tb.closest('.kterm,details,.nofold')) return;
  const key = tb.id || (tab && tb.parentElement.id) || `${view.id}:${tab ? 't' : 'l'}${[...view.querySelectorAll(tab ? 'tbody' : LISTER)].indexOf(tb)}`, rows = [...(tab ? tb.rows : tb.children)];
  let bar = wrap.nextElementSibling?.classList.contains('foldbar') ? wrap.nextElementSibling : null;
  const lim = rows.length <= FOLD.first * 1.5 ? Infinity : FOLD.n.get(key) || FOLD.first;
  rows.forEach((r, i) => r.classList.toggle('fold', i >= lim));
  if (rows.length <= lim) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('p'); bar.className = 'foldbar'; wrap.after(bar); }
  const mer = Math.min(FOLD.step, rows.length - lim), alle = rows.length - lim > FOLD.step;
  bar.innerHTML = `<button type="button" class="ghost" data-fold="more">Vis ${nf(mer)} til</button>${alle ? ` <button type="button" class="linkbtn" data-fold="all">Vis alle ${nf(rows.length)}</button>` : ''} <span class="meta">Viser ${nf(lim)} av ${nf(rows.length)}</span>`;
  bar.onclick = e => { const b = e.target.closest('[data-fold]'); if (!b) return; FOLD.n.set(key, b.dataset.fold === 'all' ? Infinity : lim + FOLD.step); foldTable(tb); const r = rows[lim], f = r?.querySelector('a,button'); f?.focus({ preventScroll: true }); };
}
const LISTER = 'ul.feed,ul.news,ul.ev,ul.rapl';
if (typeof MutationObserver !== 'undefined') {
  const todo = new Set(); let on = 0;
  const run = () => { on = 0; for (const tb of todo) if (tb.isConnected) safe(() => foldTable(tb)); todo.clear(); };
  new MutationObserver(L => { for (const m of L) { if (m.target.matches(`tbody,${LISTER}`)) todo.add(m.target); else for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches(`tbody,${LISTER}`)) todo.add(n); else for (const t of n.querySelectorAll(`tbody,${LISTER}`)) todo.add(t); } }
    if (todo.size && !on) { on = 1; queueMicrotask(run); } }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
}
/** Lange kildeavsnitt nederst på siden: kilden står, resten ligger under «Om tallene». */
function kildeFold() {
  for (const p of document.querySelectorAll('.view:not([hidden]) > p.meta')) {
    if (p.dataset.k || !/^\s*Kilde/.test(p.textContent) || p.textContent.length < 240) continue; p.dataset.k = '1';
    const L = [...p.childNodes], i = L.findIndex(n => n.nodeType === 3 && /\.\s+(?=[A-ZÆØÅ])/.test(n.data)); if (i < 0) continue;
    const m = /\.\s+(?=[A-ZÆØÅ])/.exec(L[i].data), rest = L[i].splitText(m.index + 1), d = document.createElement('details'), q = document.createElement('p');
    d.className = 'omtall'; d.innerHTML = '<summary>Om tallene</summary>'; q.className = 'meta'; q.append(rest, ...L.slice(i + 1)); d.append(q); p.after(d);
  }
}
/** «På denne siden» på lange sider som ikke har det fra før. */
function autoToc() {
  const v = document.querySelector('.view:not([hidden])'); if (!v || /^v-(home|tema|kart|radar|pro|sak|brief|rapport|sjekk|vakt|budget|budgetitem|dummies)$/.test(v.id) || ACCV.has(v.id) || v.querySelector('.toc:not(.auto)')) return;
  v.querySelector('.toc.auto')?.remove();
  const hs = [...v.querySelectorAll('h2')].filter(h => h.offsetParent && !h.closest('.kort,details,aside')); if (hs.length < 5 || v.scrollHeight < 2.5 * innerHeight) return;
  hs.forEach((h, i) => { if (!h.id) h.id = `${v.id}-h${i}`; });
  const at = v.querySelector('.kort') || v.querySelector('.lede') || v.querySelector('h1'); if (!at) return;
  at.insertAdjacentHTML('afterend', toc(hs.map(h => [h.id, esc([...h.childNodes].filter(n => n.nodeType === 3 || !n.matches?.('button,a,.term')).map(n => n.textContent).join('').trim())])).replace('class="toc"', 'class="toc auto"'));
}

/* ---------- profilsider: overskriftene viser hva som finnes, innholdet kommer når du trykker ---------- */
const ACCV = new Set(['v-rep', 'v-minister', 'v-person', 'v-stock', 'v-owner', 'v-org', 'v-makt', 'v-judge', 'v-party', 'v-om', 'v-bdet', 'v-bistand']);
// Seksjonene du har åpnet, står åpne også på neste side, så to politikere kan sammenlignes
const ACC = new Map();
const accSet = (b, on) => { b.classList.toggle('shut', !on); b.querySelector('.accb')?.setAttribute('aria-expanded', String(on)); };
function accBlock(b, first) {
  const bh = b.querySelector(':scope > .bh'), h = bh?.querySelector('h2'); if (!h || b.classList.contains('acc')) return;
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'accb';
  btn.append(...[...h.childNodes].filter(n => !n.classList?.contains('term'))); h.prepend(btn);
  // Aksjehandler og innsidere har både en oppsummering og alle handlene. De skal ikke legges sammen.
  const T = [...b.querySelectorAll('tbody')].map(t => t.rows.length), n = (b.id === 's-tr' ? Math.max(0, ...T) : b.id === 'a-ins' ? T[0] : T.reduce((a, x) => a + x, 0)) || b.querySelectorAll('dl.reg dt').length;
  const hoved = b.dataset.sum || (n && !/\(\d/.test(btn.textContent) ? nf(n) : ''); if (hoved) btn.insertAdjacentHTML('beforeend', ` <span class="meta">${esc(hoved)}</span>`);
  b.classList.add('acc'); accSet(b, ACC.get(b.id) ?? (first || b.dataset.open === '1'));
}
function accAll() {
  const v = document.querySelector('.view:not([hidden])'); if (!v || !ACCV.has(v.id)) return;
  for (const g of v.querySelectorAll('.bgr')) g.hidden = !g.querySelector('.block');
  const L = [...v.querySelectorAll('.block')].filter(b => !b.parentElement.closest('.block'));
  if (L.length < 3) return;
  L.forEach((b, i) => accBlock(b, i === 0 && !v.querySelector('.block.acc:not(.shut)')));
}
addEventListener('click', e => { const t = e.target.closest?.('.accb'); if (!t) return; const b = t.closest('.block'), on = b.classList.contains('shut'); accSet(b, on); if (b.id) ACC.set(b.id, on); });
if (typeof MutationObserver !== 'undefined') { let on = 0; new MutationObserver(L => { if (on || !L.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches('.block') || n.querySelector('.block'))))) return; on = 1; queueMicrotask(() => { on = 0; safe(accAll); safe(kildeFold); }); }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true }); }

/* ---------- sorterbare tabeller: klikk på en kolonneoverskrift ---------- */
const MND = { jan: 1, feb: 2, mar: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, des: 12 };
/** Verdien i en celle som tall eller dato når det går, ellers tekst. */
function cellVal(td) {
  const t = (td?.dataset.v ?? (td?.querySelector('a') || td)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const d = t.match(/^(\d{1,2})\.\s*([a-zæøå]{3})[a-zæøå]*\.?\s+(\d{4})/i);
  if (d && MND[d[2].toLowerCase()]) return { n: Number(d[3]) * 1e4 + MND[d[2].toLowerCase()] * 100 + Number(d[1]) };
  const n = t.replace(/[\s  ]/g, '').replace(/(kr|%|mrd\.?|mill\.?)$/i, '').replace(',', '.');
  if (/^[-–]$/.test(t) || t === '') return { n: null };
  if (/^-?\d+(\.\d+)?$/.test(n)) return { n: Number(n) };
  return { s: t };
}
/** Gjør overskriftene i tabeller med minst fem rader klikkbare (og nåbare med tastatur). */
function sortableTables() {
  for (const th of document.querySelectorAll('.view:not([hidden]) .tw table thead th')) {
    const tb = th.closest('table').tBodies[0];
    if (th.dataset.sort || !tb || tb.rows.length < 5 || !th.textContent.trim()) continue;
    th.dataset.sort = '1'; th.tabIndex = 0; th.setAttribute('aria-sort', 'none'); th.title = 'Sorter';
  }
}
function sortBy(th) {
  const table = th.closest('table'), tb = table.tBodies[0], i = [...th.parentNode.children].indexOf(th);
  const rows = [...tb.rows].filter(r => r.cells.length > i && !r.querySelector('[colspan]'));
  const rest = [...tb.rows].filter(r => !rows.includes(r));
  const vals = new Map(rows.map(r => [r, cellVal(r.cells[i])]));
  const num = rows.every(r => vals.get(r).s == null);
  const dir = th.getAttribute('aria-sort') === (num ? 'descending' : 'ascending') ? (num ? 'ascending' : 'descending') : (num ? 'descending' : 'ascending');
  const k = dir === 'ascending' ? 1 : -1;
  rows.sort((a, b) => { const x = vals.get(a), y = vals.get(b); if (num) return x.n == null ? 1 : y.n == null ? -1 : (x.n - y.n) * k; return String(x.s ?? x.n ?? '').localeCompare(String(y.s ?? y.n ?? ''), 'nb', { numeric: true }) * k; });
  tb.append(...rows, ...rest);
  for (const h of th.parentNode.children) if (h.dataset.sort) h.setAttribute('aria-sort', 'none');
  th.setAttribute('aria-sort', dir);
}

/* ---------- sist besøkt (bare i din egen nettleser) ---------- */
const VISIT_RE = /^#(rep|statsrad|dommer|makt|org|aksje|person|eier|parti|budsjett)-/;
function rememberVisit() {
  const h = location.hash, t = document.title.replace(/ – Maktkartet$/, '');
  if (!VISIT_RE.test(h) || !t || /^Maktkartet/.test(t)) return;
  const L = (store.get('eye-sist') || []).filter(x => x.h !== h);
  store.set('eye-sist', [{ h, t: t.slice(0, 80) }, ...L].slice(0, 6)); sistVis();
}
const sistListe = () => (store.get('eye-sist') || []).filter(x => x && VISIT_RE.test(x.h) && typeof x.t === 'string');
/** «Sist besøkt» nederst i sidemenyen. Ligger bare i nettleseren din. */
function sistVis() { const b = $('sist'); if (!b) return; const L = sistListe().filter(x => x.h !== location.hash).slice(0, 5); b.hidden = !L.length; b.innerHTML = L.length ? `<h2>Sist besøkt <button type="button" data-glem>Tøm</button></h2>${L.map(x => `<a href="${hashLink(x.h)}">${esc(x.t)}</a>`).join('')}` : ''; }
/** «2023–2025», eller bare «2025» når det er samme år. */
const fraTil = (a, b) => a === b ? `${a}` : `${a}–${b}`;
/** «a, b og c» eller «a, b eller c». */
const orList = (xs, og = 'eller') => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${og} ${xs.at(-1)}`;
function route() {
  let h = decodeURIComponent(location.hash.slice(1)) || 'oversikt', m; const sok = h === 'sok'; // #sok: forsiden med søket åpent
  if (sok) { h = 'oversikt'; history.replaceState(history.state, '', '#oversikt'); setTimeout(() => $('gq').focus(), 60); }
  closeSearch();
  if ((m = h.match(/^rep-(\w+)$/)) && byH[m[1]]) { renderRep(byH[m[1]]); show('rep', 'st', 'stortinget'); }
  else if ((m = h.match(/^parti-(\w+)$/)) && P?.partier[m[1]]) { renderParty(m[1]); show('party', 'pa', 'partier'); }
  else if ((m = h.match(/^org-(\d{9})$/))) { renderOrg(m[1]); show('org', 'pe', 'selskaper'); }
  else if ((m = h.match(/^statsrad-(\w+)$/)) && govByH[m[1]]) { renderMinister(govByH[m[1]]); show('minister', 'rg', 'regjeringen'); }
  else if ((m = h.match(/^person-([a-z0-9-]+)$/)) && insiders.has(m[1])) { renderPerson(insiders.get(m[1])); show('person', 'ei', 'eiere'); }
  else if ((m = h.match(/^aksje-([a-z0-9-]+)$/)) && stocks.has(m[1])) { renderStock(stocks.get(m[1])); show('stock', 'ei', 'borsselskaper'); }
  else if ((m = h.match(/^eier-([a-z0-9-]+)$/)) && owners.has(m[1])) { renderOwner(owners.get(m[1])); show('owner', 'ei', 'storeeiere'); }
  else if ((m = h.match(/^statsbudsjettet-([a-z]+)$/)) && D.statsbudsjett && BTABS.some(t => t[0] === m[1])) { budgetView(m[1]); show('budget', 'of', 'statsbudsjettet'); }
  else if ((m = h.match(/^budsjett-([a-z0-9-]+)$/)) && D.statsbudsjett && BF().sider[m[1]]) { budgetItem(m[1]); show('budgetitem', 'of', 'statsbudsjettet'); }
  else if ((m = h.match(/^dommer-(\d+)$/))) { renderJudge(m[1]); show('judge', 'do', 'dommere'); }
  else if ((m = h.match(/^makt-([A-Za-z0-9-]+)$/)) && (AR()?.personer?.[m[1]] || (D.aksjonaerMeta && !AR()))) { if (AR()) renderMakt(m[1]); else { $('v-makt').innerHTML = '<p class="meta">Henter aksjene fra Aksjonærregisteret …</p>'; loadAR().then(a => { if (decodeURIComponent(location.hash.slice(1)) === h) { if (a?.personer?.[m[1]]) renderMakt(m[1]); else location.hash = 'aksjonaerer'; } }); } show('makt', 'pe', 'aksjonaerer'); }
  else if ((m = h.match(/^radar-(\w+)$/)) && byH[m[1]]) { radarWire(); radarView(byH[m[1]].id); show('radar', 'ra', 'radar'); document.title = 'Habilitetsradaren – Maktkartet'; }
  else if ((m = h.match(/^anbud-(.{2,120})$/))) { anbudView(m[1]); show('anbud', 'ra', 'anbud'); }
  else if ((m = h.match(/^tilbud-(\d{1,9}-\d{4})$/))) { tilbudView(m[1]); show('anbud', 'ra', 'anbud'); }
  else if ((m = h.match(/^konkurrent-([a-z0-9-]{2,70})$/))) { konkurrentView(m[1]); show('anbud', 'ra', 'anbud'); }
  else if (h === 'puls' || (m = h.match(/^funn-([a-z]{3,12})$/))) { if (h === 'puls') { location.replace('#funn'); return; } funnView(m[1]); show('funn', 'ra', 'funn'); }
  else if ((m = h.match(/^penger-(\d{9})$/))) { pengeView(m[1]); show('penger', 'ra', 'penger'); }
  else if ((m = h.match(/^veien-([\wÅØÆåøæ-]+)$/))) { veienView(m[1]); show('veien', 'ra', 'veien'); }
  else if ((m = h.match(/^sak-(.{2,120})$/))) { sakView(m[1]); show('sak', 'ra', 'sak'); }
  else if ((m = h.match(/^innspill-(\d{1,12})$/))) { innspillView(m[1]); show('innspill', 'ra', 'frister'); }
  else if ((m = h.match(/^lobby-([a-z0-9-]+)$/))) { lobbyOrg(m[1]); show('lobbyorg', 'st', 'lobby'); }
  else if ((m = h.match(/^(land|mottaker|formal)-([A-Za-z0-9-]{2,70})$/))) { bisDetalj(m[1], m[2]); show('bdet', 'of', { land: 'bistandland', mottaker: 'bistandmottakere', formal: 'bistand' }[m[1]]); }
  else if ((m = h.match(/^rapport-([\wÅØÆåøæ-]+)$/))) { rapportView(m[1]); show('rapport', 'ra', 'rapport'); }
  else if ((m = h.match(/^kart-([\wÅØÆåøæ~-]+)$/))) { kartView(m[1]); show('kart', 'ka', h); }
  else { const [v, s] = Object.hasOwn(HASHVIEW, h) ? HASHVIEW[h] : HASHVIEW.oversikt; if (v === 'tema') temaView(s); if (v === 'personvern') personvernKontakt(); if (v === 'konto') kontoView(); if (v === 'judges') judgesView(); if (v.startsWith('fund')) fundView(v); if (v === 'ansvar') ansvarView(); if (v === 'state') stateView(); if (v === 'ftf') ftfView(); if (v === 'budget') budgetView(); if (v === 'door') doorView(); if (v === 'media') mediaView(); if (v === 'kart') kartView(); if (v === 'radar') { radarWire(); radarView(''); } if (v === 'nytt') nyttView(); if (v === 'pro') proView(); if (v === 'idag') idagView(); if (v === 'funn') funnView(); if (v === 'anbud') anbudView(''); if (v === 'veien') veienView(''); if (v === 'penger') pengeView(''); if (v === 'kjop') kjopView(); if (v === 'sak') sakView(''); if (v === 'brief') briefView(); if (v === 'frister') fristerView(); if (v === 'lobby') lobbyView(); if (v === 'stotte') stotteView(); if (v === 'kontrakter') kontraktView(); if (h.startsWith('bistand')) bisTegn(); if (v === 'etater') safe(etatView); if (v === 'moter') safe(moteView); if (v === 'partistyrer') safe(partistyreView); if (v === 'olje') safe(oljeView); if (v === 'rapport') rapportView(); if (v === 'sjekk') sjekkView(); if (v === 'vakt') vaktView(); if (v === 'eiendom') safe(eiendomView); if (v === 'aksjonaerer') safe(aksjonaerView); if (v === 'home' && $('homeRecent')) $('homeRecent').innerHTML = safe(recentHtml); show(v, s, Object.hasOwn(HASHVIEW, h) ? h : 'oversikt'); document.title = { pro: 'Pro – Maktkartet', brief: 'Møtebrief – Maktkartet', funn: 'Dagens funn – Maktkartet', idag: 'Min dag – Maktkartet', anbud: 'Anbud og kontrakter – Maktkartet', veien: 'Veien inn – Maktkartet', frister: 'Frister og høringer – Maktkartet', lobby: 'Hvem påvirker Stortinget? – Maktkartet', stotte: 'Støtte til bedrifter – Maktkartet', kontrakter: 'Offentlige kontrakter – Maktkartet', bistand: 'Hvor går bistanden? – Maktkartet', bistandland: 'Bistand til hvert land – Maktkartet', bistandmottakere: 'Hvem får bistanden? – Maktkartet', bistandavtaler: 'Alle bistandsavtalene – Maktkartet', etater: 'Hvem leder staten? – Maktkartet', moter: 'Hvem statsrådene møter – Maktkartet', partistyrer: 'Hvem styrer partiene? – Maktkartet', olje: 'Hvem eier oljen og gassen? – Maktkartet', dommere: 'Dommere – Maktkartet', judges: 'Dommere – Maktkartet', fundinv: 'Oljefondets investeringer – Maktkartet', fundex: 'Selskaper oljefondet ikke eier – Maktkartet', rapport: 'Bakgrunnsrapport – Maktkartet', sjekk: 'Sjekk en liste – Maktkartet', vakt: 'Vaktliste – Maktkartet' }[v] || (v !== 'home' && $('v-' + v).querySelector('h1')?.textContent.trim() ? `${$('v-' + v).querySelector('h1').textContent.replace(/\?$/, '').trim()} – Maktkartet` : 'Maktkartet – makt og penger i Norge'); if (v === 'radar') document.title = 'Habilitetsradaren – Maktkartet'; if (v === 'kart') document.title = 'Kartet – Maktkartet'; }
  // Tilbake og fram i nettleseren: tilbake til samme sted på siden. Nye sider starter øverst.
  // Inne i kartet (ny prikk eller ny vei) blir du stående der du er
  safe(accAll); safe(fyllActs); safe(kildeFold); safe(autoToc); safe(proWire); safe(paavWire); safe(stotteWire); safe(bisWire);
  const y = history.state?.y ?? (['#kart', '#statsbudsjettet'].some(p => location.hash.startsWith(p) && (route.last || '').startsWith(p)) ? scrollY : 0);
  route.last = location.hash;
  scrollTo(0, y);
  if (y) setTimeout(() => { if (Math.abs(scrollY - y) > 4 && history.state?.y === y) scrollTo(0, y); }, 350);
  setTimeout(() => { safe(sortableTables); safe(rememberVisit); safe(kildeFold); }, 600);
  // Tabeller som må rulles sidelengs skal kunne nås med tastatur
  setTimeout(() => document.querySelectorAll('.view:not([hidden]) .tw').forEach(el => { if (el.scrollWidth > el.clientWidth + 2 && !el.hasAttribute('tabindex')) { el.tabIndex = 0; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Tabell som kan rulles sidelengs'); } }), 300);
  // «Meld feil» gjelder siden du står på
  const here = shareUrl() || location.href;
  $('meldFeil').href = meldLenke(document.querySelector('.view:not([hidden]) h1')?.textContent, here);
}
/** Kontaktadressen (content/kontakt.json), eller null. */
const epost = () => /^[^@\s<>"]+@[\w.-]+\.[a-z]{2,}$/i.test(D?.kontakt?.epost || '') ? D.kontakt.epost : null;
/** «Meld feil»: ferdig utfylt e-post om siden du står på. Uten kontaktadresse går lenken til Ansvar og retting. */
const meldLenke = (side, url) => epost() ? `mailto:${epost().split('@').map(encodeURIComponent).join('@')}?subject=${encodeURIComponent('Feil på Maktkartet: ' + (side || 'forsiden'))}&body=${encodeURIComponent(`Side: ${url || location.href}\n\nHva er feil, og hva burde det stått?\n\n\nKilde, hvis du har en:\n`)}` : '#ansvar';
/** Fast adresse til den statiske siden for det du ser på (for deling og søkemotorer). */
function shareUrl(h = location.hash) { const p = D?.lenker?.[decodeURIComponent(h)]; return p ? `${D.site || location.origin + location.pathname.replace(/[^/]*$/, '')}/${p}`.replace(/([^:])\/\//g, '$1/') : null; }

/* ---------- statens selskaper, Folketrygdfondet og svingdøra ---------- */
const ST = () => D.staten || {};
const stateIdx = (() => { let m = null; return () => m ||= { nr: new Map((ST().eierskap?.selskaper || []).map(s => [s.nr, s])), key: new Map((ST().eierskap?.selskaper || []).map(s => [coKey(s.navn), s])) }; })();
const ftfIdx = (() => { let m = null; return () => m ||= new Map((ST().ftf?.aksjer || []).map(x => [coKey(x.navn), x])); })();
const stateFor = (navn, nr) => (nr && stateIdx().nr.get(String(nr).replace(/\s/g, ''))) || stateIdx().key.get(coKey(navn)) || null;
const ftfFor = navn => ftfIdx().get(coKey(navn)) || ftfIdx().get(coKey(String(navn).replace(/\b(bank|forsikring)\b/i, ''))) || null;
const pctx = x => x == null ? '–' : fmtNum(x, x < 10 ? 2 : 1) + '\u00a0%';
/** Offentlig eierskap i et selskap: staten direkte og Folketrygdfondet. */
function pubOwnBlock(navn, nr) {
  const s = stateFor(navn, nr), f = ftfFor(navn); if (!s && !f) return '';
  return su(sec('a-pub', 'Offentlig eierskap', `<ul class="feed">${s ? `<li><div class="grow"><b>Staten eier ${pctx(s.andel)}</b><div class="meta">Forvaltes av ${esc(s.dep)}${s.kat ? ` · ${s.kat === 1 ? 'staten vil ha høyest mulig avkastning' : 'staten vil nå politiske mål'}` : ''}</div></div><a class="n" href="#staten">Statens selskaper</a></li>` : ''}${f ? `<li><div class="grow"><b>Folketrygdfondet eier ${pctx(f.eier)}</b><div class="meta">Verdi ${nf(f.verdi)} mill. kr per ${date(ST().ftf.dato)} · ${pctx(f.andel)} av fondets aksjer</div></div><a class="n" href="#folketrygdfondet">Folketrygdfondet</a></li>` : ''}</ul>
  ${s?.ledere?.length ? `<p class="meta">Ledelse: ${s.ledere.map(l => `${l.rep && byId[l.rep] ? `<a href="#rep-${byId[l.rep].h}">${esc(l.navn)}</a>` : esc(l.navn)} (${esc(l.rolle.toLowerCase())})`).join(', ')}.</p>` : ''}`), s ? `Staten ${pctx(s.andel)}` : `Folketrygdfondet ${pctx(f.eier)}`);
}
function stateView() {
  const E = ST().eierskap; if (!E) { $('v-state').innerHTML = '<h1>Statens selskaper</h1><p class="empty">Ikke hentet.</p>'; return; }
  if ($('sq')) return stateList();
  const deps = [...new Set(E.selskaper.map(s => s.dep))].sort((a, b) => a.localeCompare(b, 'nb'));
  const listed = E.selskaper.filter(s => /ASA$/.test(s.navn)), R = E.rapport;
  $('v-state').innerHTML = `<h1>Statens selskaper</h1><p class="lede">Staten eier ${E.selskaper.length} selskaper direkte, fra Equinor og DNB til NRK, Vinmonopolet og sykehusene. Eierskapet forvaltes av ${deps.length} departementer.</p>
  <div class="kpis"><div><b>${E.selskaper.length}</b><span>selskaper</span></div>${R ? `<div><b>${nf(R.verdi)} mrd. kr</b><span>verdien av statens andeler (${R.aar})</span></div><div><b>${nf(R.ansatte)}</b><span>ansatte i selskapene</span></div>` : ''}<div><b>${listed.length}</b><span>på Oslo Børs</span></div></div>
  <section class="block"><div class="bh"><h2>To slags selskaper</h2></div><div class="cols2 even"><div><h3>Kategori 1</h3><p>${esc(E.kategorier?.['1'] || '')}. Eksempler: ${E.selskaper.filter(s => s.kat === 1).slice(0, 5).map(s => esc(s.navn)).join(', ')}.</p></div><div><h3>Kategori 2</h3><p>${esc(E.kategorier?.['2'] || '')}. Eksempler: ${E.selskaper.filter(s => s.kat === 2).slice(0, 5).map(s => esc(s.navn)).join(', ')}.</p></div></div></section>
  <div class="row"><input id="sq" type="search" placeholder="Søk etter selskap eller leder" aria-label="Søk i statens selskaper"><select id="sd" aria-label="Departement"><option value="">Alle departementer</option>${deps.map(d => `<option>${esc(d)}</option>`).join('')}</select></div>
  <div class="tw"><table class="list" id="sTable"><thead><tr><th>Selskap</th><th class="n">Statens andel</th><th class="hide-s">Ledelse</th><th class="n hide-s">Omsetning</th></tr></thead><tbody></tbody></table></div>
  <p class="meta">Kilde: <a href="${url(E.url)}" rel="noopener">${esc(E.kilde)}</a>, oppdatert ${date(E.oppdatert)}${R ? `, og <a href="${url(R.url)}" rel="noopener">${esc(R.navn)}</a>` : ''}. Styreleder og daglig leder fra Enhetsregisteret. ${esc(E.merknad || '')}</p>`;
  ['sq', 'sd'].forEach(id => $(id).addEventListener('input', stateList));
  stateList();
}
function stateList() {
  const q = $('sq').value.trim().toLowerCase(), d = $('sd').value;
  const L = ST().eierskap.selskaper.filter(s => (!d || s.dep === d) && (!q || (s.navn + ' ' + s.ledere.map(l => l.navn).join(' ')).toLowerCase().includes(q)));
  $('sTable').tBodies[0].innerHTML = L.map(s => { const st = stockByName(s.navn, s.nr), rs = RS(s.nr); return `<tr data-go="${st ? 'aksje-' + st.k : 'org-' + s.nr}"><td><a href="#${st ? 'aksje-' + st.k : 'org-' + s.nr}">${esc(s.navn)}</a><div class="meta">${esc(s.dep)}${s.saerlov ? ' · særlovselskap' : ''}</div></td><td class="n"><b>${pctx(s.andel)}</b><div class="dubar"><i style="width:${Math.min(100, s.andel)}%;background:var(--hi)"></i></div></td><td class="hide-s">${s.ledere.map(l => `<div>${l.rep && byId[l.rep] ? `<a href="#rep-${byId[l.rep].h}">${esc(l.navn)}</a>` : esc(l.navn)} <span class="meta">${esc(l.rolle.toLowerCase())}</span></div>`).join('') || '<span class="meta">–</span>'}</td><td class="n hide-s">${rs?.inn != null ? money2(rs.inn, rs.valuta) : '–'}</td></tr>`; }).join('');
}
function ftfView() {
  const F = ST().ftf; if (!F) { $('v-ftf').innerHTML = '<h1>Folketrygdfondet</h1><p class="empty">Ikke hentet.</p>'; return; }
  if ($('tq')) return ftfList();
  const no = F.aksjer.filter(x => x.land === 'Norge'), sum = F.aksjer.reduce((a, x) => a + (x.verdi || 0), 0), big = no.filter(x => x.eier >= 5);
  const lands = [...new Set(F.aksjer.map(x => x.land))];
  $('v-ftf').innerHTML = `<h1>Folketrygdfondet${term('ftf')}</h1><p class="lede">Statens pensjonsfond Norge, ofte kalt «oljefondets lillebror», er statens sparepenger investert i Norge og Norden. Fondet forvaltes av Folketrygdfondet og er en av de største eierne på Oslo Børs.</p>
  <div class="kpis"><div><b>${nf(Math.round(sum / 1000))} mrd. kr</b><span>${F.kopi ? "i postene vist her" : "i aksjer"} per ${date(F.dato)}</span></div><div><b>${no.length}</b><span>norske selskaper</span></div><div><b>${big.length}</b><span>der fondet eier 5 % eller mer</span></div><div><b>${F.aksjer.length - no.length}</b><span>selskaper i Norden ellers${F.kopi ? ' (de største)' : ''}</span></div></div>
  <div class="cols2 even"><section class="block"><div class="bh"><h2>Største poster</h2></div><ul class="feed">${F.aksjer.slice(0, 10).map((x, i) => { const st = stockByName(x.navn); return `<li><span class="rank">${i + 1}</span><div class="grow">${st ? `<a href="#aksje-${st.k}">${esc(x.navn)}</a>` : `<b>${esc(x.navn)}</b>`}<div class="meta">${esc(x.land)} · ${esc(x.sektor)} · eier ${pctx(x.eier)}</div></div><b class="n">${nf(x.verdi)} mill.</b></li>`; }).join('')}</ul></section>
  <section class="block"><div class="bh"><h2>Høyest eierandel</h2></div><ul class="feed">${[...no].sort((a, b) => b.eier - a.eier).slice(0, 10).map(x => { const st = stockByName(x.navn); return `<li><div class="grow">${st ? `<a href="#aksje-${st.k}">${esc(x.navn)}</a>` : `<b>${esc(x.navn)}</b>`}<div class="dubar"><i style="width:${(x.eier / 15 * 100).toFixed(0)}%;background:var(--hi)"></i></div></div><b class="n">${pctx(x.eier)}</b></li>`; }).join('')}</ul><p class="meta">Fondet kan eie høyst 15 % av et norsk selskap og 5 % av et nordisk.</p></section></div>
  <div class="row"><input id="tq" type="search" placeholder="Søk etter selskap" aria-label="Søk i Folketrygdfondets aksjer"><select id="tl" aria-label="Land"><option value="">Alle land</option>${lands.map(l => `<option>${esc(l)}</option>`).join('')}</select></div>
  <div class="tw"><table class="list" id="tTable"><thead><tr><th>Selskap</th><th class="n">Eierandel</th><th class="n">Verdi, mill. kr</th><th class="n hide-s">Del av fondet</th></tr></thead><tbody></tbody></table></div>
  <p class="meta">Kilde: <a href="${url(F.url)}" rel="noopener">Folketrygdfondets porteføljeoversikt</a> per ${date(F.dato)}. Hele listen oppdateres hvert halvår.${F.kopi ? ' Vi viser en kopi med alle norske aksjeposter og de største nordiske, fordi Folketrygdfondets nettsted ikke slipper inn automatiske oppdateringer.' : ''} SPN = Statens pensjonsfond Norge, SFT = Statens fond i Tromsø.</p>`;
  ['tq', 'tl'].forEach(id => $(id).addEventListener('input', ftfList));
  ftfList();
}
function ftfList() {
  const q = $('tq').value.trim().toLowerCase(), l = $('tl').value;
  const L = ST().ftf.aksjer.filter(x => (!l || x.land === l) && (!q || x.navn.toLowerCase().includes(q)));
  $('tTable').tBodies[0].innerHTML = L.map(x => { const st = stockByName(x.navn); return `<tr${st ? ` data-go="aksje-${st.k}"` : ''}><td>${st ? `<a href="#aksje-${st.k}">${esc(x.navn)}</a>` : esc(x.navn)}<div class="meta">${esc(x.land)} · ${esc(x.sektor)}${x.fond !== 'SPN' ? ' · ' + esc(x.fond) : ''}</div></td><td class="n">${pctx(x.eier)}</td><td class="n">${nf(x.verdi)}</td><td class="n hide-s">${pctx(x.andel)}</td></tr>`; }).join('');
}
const refLink = (ref, navn) => { const [t, id] = String(ref || '').split(/:(.*)/); return t === 'rep' && byId[id] ? `<a href="#rep-${byId[id].h}">${esc(navn)}</a>` : t === 'gov' && govById[id] ? `<a href="#statsrad-${hid(id)}">${esc(navn)}</a>` : esc(navn); };
function doorView() {
  const K = ST().karantene; if (!K) { $('v-door').innerHTML = '<h1>Svingdøra</h1><p class="empty">Ikke hentet.</p>'; return; }
  if ($('kq')) return doorList();
  const V = K.vedtak.filter(v => !v.merknad), years = [...new Set(V.map(v => v.d.slice(0, 4)))];
  const kar = V.filter(v => v.karantene > 0), sf = V.filter(v => v.saksforbud > 0);
  $('v-door').innerHTML = `<h1>Svingdøra</h1><p class="lede">${esc(K.om)}</p>
  <div class="kpis"><div><b>${V.length}</b><span>saker siden ${years[years.length - 1]}</span></div><div><b>${V.filter(v => v.d >= String(new Date().getFullYear() - 1)).length}</b><span>saker i år og i fjor</span></div></div>
  ${kar.length || sf.length ? `<section class="block"><div class="bh"><h2>Nylige vedtak om karantene eller saksforbud</h2></div><ul class="feed">${V.filter(v => v.karantene || v.saksforbud).slice(0, 8).map(v => `<li><div class="grow"><b>${refLink(v.ref, v.navn)}</b> går til ${esc(v.til)}<div class="meta">${v.fra ? esc(v.fra) + ' · ' : ''}${[v.karantene && `${v.karantene} mnd. karantene`, v.saksforbud && `${v.saksforbud} mnd. saksforbud`].filter(Boolean).join(' og ')} · ${date(v.d)}</div></div><a class="n meta" href="${url(v.url)}" rel="noopener">Vedtaket</a></li>`).join('')}</ul></section>` : ''}
  <div class="row"><input id="kq" type="search" placeholder="Søk etter navn eller arbeidsgiver" aria-label="Søk i vedtakene"><select id="ky" aria-label="År"><option value="">Alle år</option>${years.map(y => `<option>${y}</option>`).join('')}</select></div>
  <div class="tw"><table class="list stk" id="doorTable"><thead><tr><th>Person</th><th>Ny stilling</th><th class="hide-s">Vedtak</th><th class="d">Dato</th></tr></thead><tbody></tbody></table></div>
  <p class="meta">Kilde: <a href="${url(K.url)}" rel="noopener">${esc(K.kilde)}</a>. ${esc(K.merknad)}</p>`;
  ['kq', 'ky'].forEach(id => $(id).addEventListener('input', doorList));
  doorList();
}
function doorList() {
  const q = $('kq').value.trim().toLowerCase(), y = $('ky').value;
  const L = ST().karantene.vedtak.filter(v => (!y || v.d.startsWith(y)) && (!q || [v.navn, v.fra, v.til, v.arbeidsgiver, v.merknad].join(' ').toLowerCase().includes(q)));
  $('doorTable').tBodies[0].innerHTML = L.map(v => `<tr><td><b>${refLink(v.ref, v.navn)}</b>${v.fra ? `<div class="meta">${esc(v.fra)}</div>` : ''}</td><td>${v.til ? esc(v.til) : '<span class="meta">Står i vedtaket</span>'}${v.merknad ? `<div class="meta">${esc(v.merknad)}</div>` : ''}</td><td class="hide-s">${v.karantene == null ? '' : ([v.karantene ? `${v.karantene} mnd. karantene` : '', v.saksforbud ? `${v.saksforbud} mnd. saksforbud` : ''].filter(Boolean).join(', ') || 'Ingen') + ' · '}<a href="${url(v.url)}" rel="noopener">vedtaket</a></td><td class="d">${sdate(v.d)}</td></tr>`).join('');
}

/* ---------- mediene ---------- */
const avisKey = s => String(s || '').toLowerCase().replace(/\.no$|\s*\(.*\)$/g, '').replace(/[^a-zæøå0-9]/g, '');
function mediaView() {
  const M = D.medier; if (!M) { $('v-media').innerHTML = '<h1>Mediene</h1><p class="empty">Ikke hentet.</p>'; return; }
  if ($('mq')) { mediaList(); avisList(); return; }
  const PS = M.pressestotte, A = M.aviser || [], sum = (PS?.mottakere || []).reduce((a, x) => a + (x.belop || 0), 0);
  const cnt = k => A.filter(a => a.eier.some(e => e.toLowerCase().includes(k.toLowerCase()))).length;
  const cats = [...new Set((PS?.mottakere || []).map(x => x.kategori))];
  $('v-media').innerHTML = `<h1>Mediene</h1><p class="lede">Hvem eier avisene og kanalene, og hvilke medier får penger fra staten? Tre konserner og NRK står for det meste av norsk journalistikk.</p>
  <div class="kpis"><div><b>${M.konsern?.length || 0}</b><span>store mediehus</span></div><div><b>${PS ? nf(Math.round(sum / 1e6)) + ' mill. kr' : '–'}</b><span>i produksjonstilskudd ${PS?.aar || ''}</span></div><div><b>${PS?.mottakere?.length || 0}</b><span>medier får tilskudd</span></div><div><b>${A.length}</b><span>aviser i oversikten</span></div></div>
  <section class="block"><div class="bh"><h2>De store mediehusene</h2></div><ul class="feed">${(M.konsern || []).map(k => { const st = stockByName(k.navn), n = k.wd ? cnt(k.wd) : 0; return `<li><div class="grow"><a href="${st ? '#aksje-' + st.k : k.nr ? '#org-' + k.nr : url(k.url)}"${st || k.nr ? '' : ' rel="noopener"'}>${esc(k.navn)}</a><div>${esc(k.om)}</div><div class="meta">Eies av ${esc(k.eier)}. ${n ? `${n} ${n === 1 ? 'avis' : 'aviser'} i oversikten under. ` : ''}Kilde: ${esc(k.kilde)}</div></div></li>`; }).join('')}</ul></section>
  ${PS ? `<section class="block"><div class="bh"><h2>Pressestøtte ${PS.aar}${term('pressestotte')}</h2></div><p>${esc(PS.om)}</p>
  <div class="row"><input id="mq" type="search" placeholder="Søk etter avis" aria-label="Søk i pressestøtten"><select id="mk" aria-label="Kategori"><option value="">Alle kategorier</option>${cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
  <div class="tw"><table class="list" id="mTable"><thead><tr><th>Medium</th><th class="n">Tilskudd ${PS.aar}</th><th class="n hide-s">Endring fra i fjor</th></tr></thead><tbody></tbody></table></div>
  <p class="meta">Kilde: <a href="${url(PS.url)}" rel="noopener">${esc(PS.kilde)}</a>, ${date(PS.dato)}. Tilskudd til samiske medier er ikke med.</p></section>` : ''}
  <section class="block"><div class="bh"><h2>Avisene og eierne</h2></div><div class="row"><input id="avisQ" type="search" placeholder="Søk etter avis eller eier" aria-label="Søk i avisene"></div>
  <div class="tw"><table class="list stk" id="avisTable"><thead><tr><th>Avis</th><th>Eier eller utgiver</th><th class="n hide-s">Pressestøtte</th></tr></thead><tbody></tbody></table></div>
  <p class="meta">Avisene og eierne er hentet fra Wikidata, en åpen database som alle kan rette i. Listen er ikke komplett, og noen eiere kan være utdatert. Sjekk mot avisens egen side eller Brønnøysundregistrene.</p></section>`;
  ['mq', 'mk'].forEach(id => $(id)?.addEventListener('input', mediaList)); $('avisQ').addEventListener('input', avisList);
  if (PS) mediaList(); avisList();
}
function mediaList() {
  const q = $('mq').value.trim().toLowerCase(), k = $('mk').value;
  const L = D.medier.pressestotte.mottakere.filter(x => (!k || x.kategori === k) && (!q || x.navn.toLowerCase().includes(q)));
  $('mTable').tBodies[0].innerHTML = L.map(x => { const d = x.ifjor ? x.belop - x.ifjor : null; return `<tr><td><b>${esc(x.navn)}</b><div class="meta">${esc(x.kategori)}</div></td><td class="n">${kr(x.belop)} kr</td><td class="n hide-s">${d == null ? '<span class="meta">ny</span>' : `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${fmtNum(100 * d / x.ifjor, 1)} %</span>`}</td></tr>`; }).join('');
}
function avisList() {
  const q = $('avisQ').value.trim().toLowerCase(), PS = new Map((D.medier.pressestotte?.mottakere || []).map(x => [avisKey(x.navn), x]));
  const L = D.medier.aviser.filter(a => !q || (a.navn + ' ' + a.eier.join(' ')).toLowerCase().includes(q));
  $('avisTable').tBodies[0].innerHTML = L.map(a => { const p = PS.get(avisKey(a.navn)); return `<tr><td>${a.url ? `<a href="${url(a.url)}" rel="noopener nofollow">${esc(a.navn)}</a>` : `<b>${esc(a.navn)}</b>`}</td><td>${a.eier.length ? a.eier.map(esc).join(', ') : '<span class="meta">ikke oppgitt</span>'}</td><td class="n hide-s">${p ? kr(p.belop) + " kr" : ''}</td></tr>`; }).join('');
}

/* ---------- koblinger (nettverk) ---------- */
// Tegner en person eller et selskap i midten med koblinger rundt, gruppert etter type. Alt bygger på data som
// allerede vises på siden; tegningen gjør bare sammenhengene lettere å se.
const NETC = { sel: '#1f2a37', aks: 'var(--hi)', pol: '#2f6fd1', stat: '#0a7a3d', fond: '#8a5cc2', eier: '#8a96a3', parti: '#c4572d' };
const NETL = { sel: 'Selskap', aks: 'Aksje', pol: 'Politiker', stat: 'Staten', fond: 'Folketrygdfondet', eier: 'Stor eier', parti: 'Parti' };
function netBlock(net) {
  // Finnes navnet i kartet, holder det med «Se i kartet» øverst på siden
  if (!net || net.nodes.length < 2 || kKey(net)) return '';
  const N = net.nodes.slice(0, 14), W = 640, H = 340, cx = W / 2, cy = H / 2, R = 128;
  const pos = N.map((n, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N.length; return [cx + Math.cos(a) * R * 1.55, cy + Math.sin(a) * R]; });
  const lab = s => esc(String(s).length > 24 ? String(s).slice(0, 23) + '…' : s);
  const svg = `<svg class="net" viewBox="0 0 ${W} ${H}" role="group" aria-label="Koblinger for ${esc(net.navn)}">
    ${N.map((n, i) => `<line x1="${cx}" y1="${cy}" x2="${pos[i][0].toFixed(0)}" y2="${pos[i][1].toFixed(0)}" stroke="${NETC[n.t]}" stroke-opacity=".45" stroke-width="${n.w || 1.5}"/>`).join('')}
    <circle cx="${cx}" cy="${cy}" r="30" fill="var(--ink)"/><text x="${cx}" y="${cy + 50}" text-anchor="middle" class="nc">${lab(net.navn)}</text>
    ${N.map((n, i) => { const [x, y] = pos[i], left = x < cx - 10, right = x > cx + 10; const inner = `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="9" fill="${NETC[n.t]}"/><text x="${(x + (left ? -14 : right ? 14 : 0)).toFixed(0)}" y="${(y + (left || right ? 4 : y < cy ? -14 : 22)).toFixed(0)}" text-anchor="${left ? 'end' : right ? 'start' : 'middle'}">${lab(n.navn)}</text>${n.note ? `<text class="nn" x="${(x + (left ? -14 : right ? 14 : 0)).toFixed(0)}" y="${(y + (left || right ? 18 : y < cy ? -28 : 36)).toFixed(0)}" text-anchor="${left ? 'end' : right ? 'start' : 'middle'}">${lab(n.note)}</text>` : ''}`; return n.href ? `<a href="${n.href}">${inner}</a>` : inner; }).join('')}
  </svg>`;
  const used = [...new Set(N.map(n => n.t))];
  const kk = kKey(net);
  return sec('s-net', 'Koblinger', `${svg}<ul class="netleg">${used.map(t => `<li><i style="background:${NETC[t]}"></i>${NETL[t]}</li>`).join('')}</ul>
  ${net.nodes.length > N.length ? `<p class="meta">Viser ${N.length} av ${net.nodes.length} koblinger.</p>` : ''}<p class="meta">Koblingene bygger på opplysningene lenger ned på siden: roller og eierskap fra registrene, meldte aksjehandler og offentlig eierskap. En kobling betyr ikke at noe er galt.</p>`, kk ? `<a href="#kart-${esc(kk)}">Se i kartet</a>` : '');
}
/** Nøkkelen til samme person eller selskap i kartet, hvis den finnes der. */
function kKey(net) {
  try { const g = kartGraph(); if (net.key && g.nodes.has(net.key)) return net.key; if (net.href) for (const n of g.nodes.values()) if (n.href === net.href) return n.key; } catch { }
  return null;
}
function stateFundNodes(navn, nr) {
  const out = [], s = stateFor(navn, nr), f = ftfFor(navn);
  if (s) out.push({ t: 'stat', navn: 'Staten', note: `eier ${pctx(s.andel)}`, href: '#staten', w: 3 });
  if (f) out.push({ t: 'fond', navn: 'Folketrygdfondet', note: `eier ${pctx(f.eier)}`, href: '#folketrygdfondet', w: 2.5 });
  return out;
}
function personNet(p) {
  const nodes = [];
  if (p.parti && D.parti?.[p.parti]) nodes.push({ t: 'parti', navn: pname(p.parti), href: '#parti-' + p.parti });
  for (const c of p.cos || []) { const ro = c.roles?.[p.id]; nodes.push({ t: 'sel', navn: c.navn, note: ro ? ro[0] : 'oppgitt i registeret', href: '#org-' + c.nr, w: ro ? 2.5 : 1.5 }); }
  const by = new Map(); for (const t of p.trades || []) { const k = coKey(t.sel); const g = by.get(k) || { sel: t.sel, n: 0 }; g.n++; by.set(k, g); }
  for (const g of by.values()) { const st = stockByName(g.sel), s = stateFor(g.sel), f = ftfFor(g.sel); nodes.push({ t: 'aks', navn: g.sel, note: `${g.n} ${g.n === 1 ? 'handel' : 'handler'}${s ? ` · staten eier ${pctx(s.andel)}` : f ? ` · FTF eier ${pctx(f.eier)}` : ''}`, href: st ? '#aksje-' + st.k : null }); }
  return { navn: p.navn, nodes, key: p.id ? 'p-' + hid(p.id) : null };
}
function stockNet(st, owners = []) {
  const nr = D.aksjer?.[st.tick || st.navn]?.nr, nodes = stateFundNodes(st.navn, nr), seen = new Set();
  for (const t of st.pol || []) { const k = t.rep || t.pep; if (seen.has(k)) continue; seen.add(k); nodes.push({ t: 'pol', navn: t.r.navn, note: t.r.parti, href: t.r.h ? '#rep-' + t.r.h : t.pep && govById[t.pep] ? '#statsrad-' + hid(t.pep) : null }); }
  for (const f of owners.filter(f => f.eier && !/folketrygdfond/i.test(f.eier)).slice(0, 4)) nodes.push({ t: 'eier', navn: f.eier, note: pct(f.pst), href: null });
  return { navn: st.navn, nodes, href: '#aksje-' + st.k };
}
function orgNet(c, personer, pols) {
  const nodes = stateFundNodes(c.navn, c.nr), seen = new Set();
  for (const p of personer || []) { const r = p.rep && byId[p.rep]; if (!r || seen.has(r.id)) continue; seen.add(r.id); nodes.push({ t: 'pol', navn: p.navn, note: p.rolle, href: '#rep-' + r.h, w: 2.5 }); }
  for (const p of pols || []) { const r = byId[p.id]; if (!r || seen.has(r.id)) continue; seen.add(r.id); nodes.push({ t: 'pol', navn: r.navn, note: 'oppgitt i registeret', href: '#rep-' + r.h }); }
  const st = stockByName(c.navn, c.nr); if (st) nodes.push({ t: 'aks', navn: 'Børsnotert', note: st.tick || '', href: '#aksje-' + st.k });
  return { navn: c.navn, nodes, key: 'c-' + String(c.nr).replace(/\D/g, ''), href: '#org-' + String(c.nr).replace(/\D/g, '') };
}

/* ---------- kartet: alle koblinger mellom personer, selskaper, staten, fond, dommere, partier og medier ---------- */
// Bygges i nettleseren av dataene som allerede vises på sidene. En kobling betyr ikke at noe er galt.
// Form: ● person, ■ selskap eller organisasjon, ◆ staten og offentlige organer, ◎ parti eller komité.
const KT = {
  pol: ['Politikere', '#1d5fbf', 'p', 'Politiker'], makt: ['Andre med makt', '#8a5a00', 'p', 'Person med makt'], dom: ['Dommere', '#6f4a24', 'p', 'Dommer'],
  ins: ['Ledere i næringslivet', '#c2410c', 'p', 'Leder i næringslivet'], rik: ['Store private eiere', '#9d174d', 'p', 'Stor privat eier'], pers: ['Svingdøra', '#b4232a', 'p', 'Svingdøra'],
  sel: ['Selskaper', '#5b6472', 'o', 'Selskap'], eier: ['Store eiere og fond', '#7d8896', 'o', 'Eier'], medie: ['Medier', '#0e7490', 'o', 'Medium'],
  stat: ['Staten', '#0a7a3d', 'd', 'Staten'], dep: ['Departementer', '#2f855a', 'd', 'Departement'], fond: ['Folketrygdfondet', '#0e5f8a', 'd', 'Fond'],
  org: ['Organisasjoner som gir innspill', '#4d7c0f', 'o', 'Organisasjon'], felt: ['Olje- og gassfelt', '#a16207', 'o', 'Olje- eller gassfelt'],
  giv: ['Private givere til partier', '#7c3aed', 'p', 'Privat giver'],
  land: ['Land som får bistand', '#92713a', 'd', 'Land'], hjelp: ['Organisasjoner som får bistand', '#b4533c', 'o', 'Organisasjon'],
  parti: ['Partier', '#6d3fa8', 'g', 'Parti'], domst: ['Domstoler', '#57534e', 'g', 'Domstol'], kom: ['Komiteer på Stortinget', '#64748b', 'g', 'Komité'],
};
// [navn, farge, stiplet, kilde]. Rekkefølgen er rekkefølgen i sidepanelet.
const KE = {
  rolle: ['Rolle i selskapet', 'currentColor', 0, 'Enhetsregisteret (Brønnøysund)'],
  leder: ['Leder eller styremedlem', '#0a7a3d', 0, 'Enhetsregisteret (Brønnøysund)'],
  aksje: ['Har handlet aksjen', '#d4570f', 0, 'Stortingets interesseregister'],
  eide: ['Eide aksjer 31.12', '#8a5a00', 0, 'Aksjonærregisteret (Skatteetaten)'],
  oppgitt: ['Oppgitt i interesseregisteret', 'currentColor', 1, 'Stortingets interesseregister'],
  innside: ['Innsidehandel', '#c2410c', 1, 'Innsidemeldinger på Oslo Børs (Newsweb)'],
  stat: ['Staten eier', '#0a7a3d', 0, 'Statens eierskap (regjeringen)'],
  forvalter: ['Departementet forvalter eierskapet', '#2f855a', 1, 'Statens eierskap (regjeringen)'],
  statsrad: ['Statsråd i departementet', '#2f855a', 0, 'Regjeringen (Stortingets data)'],
  ftf: ['Folketrygdfondet eier', '#0e5f8a', 0, 'Folketrygdfondet'],
  flagg: ['Stor eier (flagget)', '#7d8896', 0, 'Flaggemeldinger på Oslo Børs (Newsweb)'],
  short: ['Shortposisjon', '#9f1239', 1, 'Finanstilsynets shortregister'],
  dommer: ['Dommer eier aksjer eller har verv', '#6f4a24', 0, 'Sidegjøremålsregisteret (domstolene)'],
  bidrag: ['Ga penger til parti', '#6d3fa8', 0, 'Partifinansiering.no (SSB)'],
  parti: ['Representerer partiet', '#6d3fa8', 1, 'Stortinget'],
  komite: ['Sitter i komiteen', '#64748b', 1, 'Stortinget'],
  medie: ['Eier mediet', '#0e7490', 0, 'Medietilsynet, Konkurransetilsynet og Wikidata'],
  stotte: ['Pressestøtte', '#0a7a3d', 1, 'Medietilsynet (produksjonstilskudd)'],
  svingdor: ['Gikk til ny jobb', '#b4232a', 1, 'Karantenenemnda'],
  domstol: ['Dømmer i', '#57534e', 1, 'Sidegjøremålsregisteret (domstolene)'],
  havbruk: ['Har havbrukstillatelse', '#0e7490', 1, 'Akvakulturregisteret (Fiskeridirektoratet)'],
  horing: ['Har deltatt i høringer', '#4d7c0f', 1, 'Stortingets høringer og innspill'],
  olje: ['Eier andel i olje- eller gassfelt', '#a16207', 0, 'Sokkeldirektoratet'],
  tilsk: ['Tilskudd fra det offentlige', '#0f766e', 1, 'Støtteregisteret (Brønnøysundregistrene)'],
  mote: ['Har møtt statsråd', '#b45309', 0, 'Statsrådenes kalender (regjeringen.no)'],
  pstyre: ['Sitter i partiets styre', '#6d3fa8', 0, 'Enhetsregisteret (Brønnøysund)'],
  etat: ['Leder statlig etat', '#2f855a', 0, 'Enhetsregisteret (Brønnøysund)'],
  under: ['Etat under departementet', '#2f855a', 1, 'Enhetsregisteret (Brønnøysund)'],
  kontrakt: ['Offentlig kontrakt', '#0369a1', 1, 'TED, EUs anskaffelsesdatabase'],
  bistand: ['Bruker bistand i landet', '#92713a', 0, 'Norad (bistandsstatistikken)'],
  bigiv: ['Får bistandspenger', '#b4533c', 1, 'Norad (bistandsstatistikken)'],
};
// Koblinger som sier noe om struktur, ikke om penger eller interesser: teller ikke når vi leter etter knutepunkter,
// og koster mer når vi finner veien mellom to noder (ellers henger alle sammen gjennom partiet sitt)
const KSTRUCT = new Set(['forvalter', 'statsrad', 'parti', 'komite', 'leder', 'medie', 'stotte', 'domstol', 'havbruk', 'horing', 'olje', 'tilsk', 'pstyre', 'etat', 'under', 'kontrakt', 'bistand', 'bigiv']);
const KWEAK = new Set(['parti', 'komite', 'domstol', 'havbruk', 'horing', 'tilsk', 'under', 'kontrakt', 'bistand', 'bigiv']);
// Markedskoblinger (innsidere, shortsalg, flaggede eiere) teller mindre enn politiske og statlige koblinger
const KMARKET = new Set(['innside', 'short', 'flagg']);
const ORGNAME = /\b(AS|ASA|AB|ApS|A\/S|Oyj|LLC|LLP|L\.?P\.?|Ltd|Limited|plc|Inc|Corp|N\.V\.|S\.A\.|SA|SE|GmbH|AG|Fund|Funds|Fond|Fondet|Bank|Banken|Capital|Partners|Partnership|Management|Holding|Holdings|Invest|Investment|Investments|Group|Trust|Securities|Asset|Kapital|Pensjon|Pension|Forsikring|Stiftelse|Stiftelsen|Kommune|Fylkeskommune|Staten)\b/i;
// Eiere av medier som er organisasjoner (ikke privatpersoner)
const MEDIEORG = /stiftelse|media(?![\p{L}])|medier(?![\p{L}])|mediehus|forlag|forbund|forening|organisasjon|kirke|misjon|presse|konsern|kommune|(?<![\p{L}])parti(et)?(?![\p{L}])|\p{L}{3,}lag(et)?(?![\p{L}])/iu;
// Et personnavn i fritekst (flaggemeldinger, avisenes eiere): 2–4 ord med stor forbokstav, uten ord fra selskaps-
// og avisnavn. To ord godtas bare når det første er et vanlig fornavn; ellers vises eieren som organisasjon.
const PERSONNAME = /^(?=.{5,60}$)\p{Lu}[\p{Ll}'’-]+(?:\s+(?:\p{Lu}\.|von|van|de|af|der|\p{Lu}[\p{Ll}'’-]+)){1,3}$/u;
const NOTPERSON = /\b(ventures?|release|ocean|shipping|energy|nordic|norway|norge|press|group|have|today|transferred|marine|offshore|eiendom|gruppen|media|medier|avis|forlag|budstikke|tidende|posten|blad|game|games|nedre|øvre|vestre|østre|søndre|nordre)\b/iu;
const FORNAVN = new Set('aage adam adrian agnes alexander alf alfred ali andrea anders andreas ane anette angelica anita anja ann anna anne annette arild arne arnfinn arve asbjørn asle astrid atle audun bendik bengt bent berit birger birgitte bjarne bjørg bjørn bjørnar bodil bård camilla carina carl caroline cathrine cecilie charlotte christian christina christine christoffer claes dag dagfinn dagny daniel david egil eilif einar eirik eivind elin elisabeth elise ellen emil emilie erik erika erland erlend erling espen eva even finn frank fredrik frode geir georg gerd gisle grete gro gry gudmund gunhild gunn gunnar gunvor gustav guttorm hallvard halvard halvor hanna hanne hans harald hege heidi helene helge henning henrik henriette herman hilde hjalmar håkon idar inga inge inger ingrid ingunn ingvild ivar jacob jakob jan jane jarle jens jeanette jo joakim johan johannes johanne john jon jonas jonny jorunn jostein julie jørgen jørn karen kari karin karina karl karsten kate katrine kenneth kim kirsti kjell kjersti kjetil klaus knut kristian kristin kristine kristoffer lars lasse leif lene lise liv lone magne magnus maja malin mari maria marianne marit mark marte martin mathias mats merete mette michael mikael mona morten nils nina nora odd oddvar ola olaf olav ole oskar paul peder per pernille peter petter pål ragnar ragnhild randi rasmus reidar rolf roger ronny rune runar ruth sanna sara sigmund sigrid sigurd siri simen simon siv solveig sondre stein steinar stian stig svein sverre synnøve terje thomas thor thorbjørn tina tom tommy tone tor tore torgeir torbjørn torill tormod torstein trine trond trude trygve turid unni vegard vibeke victor viggo vigdis vilde wenche william øystein øyvind åse åsmund'.split(' '));
const isPerson = s => { const t = String(s || '').trim(); if (!PERSONNAME.test(t) || NOTPERSON.test(t) || ORGNAME.test(t) || MEDIEORG.test(t)) return false; const w = t.split(/\s+/); return w.length > 2 || FORNAVN.has(w[0].toLowerCase()); };
let G = null;
function kartGraph(withJudges = !!JUD) {
  if (G && G.jud === withJudges && G.pv === !!PV && G.sto === !!STO && G.kon === !!KON && G.bi === !!BIS) return G;
  const nodes = new Map(), edges = new Map(), alias = new Map();
  const node = (key, t, navn, extra = {}) => { let n = nodes.get(key); if (!n) { n = { key, t, navn, deg: 0, kinds: new Set(), ...extra }; nodes.set(key, n); } else for (const [k, v] of Object.entries(extra)) if (n[k] == null) n[k] = v; return n; };
  const edge = (a, b, k, label, w = 1, x = {}) => {
    if (!a || !b || a === b) return null;
    const id = a.key + '|' + b.key + '|' + k, e = edges.get(id);
    if (e) { e.w += w; if (x.d && (!e.d || x.d > e.d)) e.d = x.d; return e; }
    const ne = { a, b, k, label, w, ...x }; edges.set(id, ne); return ne;
  };
  // Selskaper: samme selskap kan komme med org.nr. fra én kilde og bare navn fra en annen
  const reg = (navn, nr) => { nr = String(nr || '').replace(/\D/g, ''); if (/^\d{9}$/.test(nr)) { const k = coKey(navn); if (k.length >= 3 && !alias.has(k)) alias.set(k, 'c-' + nr); } };
  const regSF = () => { for (const s of ST().eierskap?.selskaper || []) if (/\sSF$/i.test(s.navn)) reg(s.navn.replace(/\s+SF$/i, ''), s.nr); }; // «Statnett» i en høring er Statnett SF
  for (const c of cos) reg(c.navn, c.nr);
  for (const a of Object.values(D.aksjer || {})) reg(a.navn, a.nr);
  for (const s of ST().eierskap?.selskaper || []) reg(s.navn, s.nr);
  for (const e of D.fiskeri?.havbruk?.eiere || []) reg(e.navn, e.nr);
  regSF();
  // Organisasjoner som både gir innspill i høringer og får bistand (NHO, Røde Kors), er ett punkt
  const orgNr = new Map((BIS?.part || []).filter(p => /^\d{9}$/.test(p[2])).map(p => [coKey(p[0]), String(p[2])])), somNr = new Map();
  const coNode = (navn, nr) => {
    nr = String(nr || '').replace(/\D/g, ''); if (somNr.has(nr)) return nodes.get(somNr.get(nr));
    const st = stockByName(navn, nr), anr = st ? D.aksjer?.[st.tick || st.navn]?.nr : null;
    let key = /^\d{9}$/.test(nr) ? 'c-' + nr : alias.get(coKey(navn)) || (anr ? 'c-' + anr : null) || (st ? 's-' + st.k : 'n-' + slug(coKey(navn) || navn));
    const n9 = key.startsWith('c-') ? key.slice(2) : null, local = n9 && byNr[n9];
    const pretty = st?.navn || local?.navn || (/[a-zæøå]/.test(navn) ? navn : title(navn));
    return node(key, 'sel', pretty, { href: st ? '#aksje-' + st.k : n9 ? '#org-' + n9 : null, nr: n9, tick: st?.tick || null, sk: st?.k || null });
  };
  const polNode = id => {
    const r = byId[id], g = govById[id]; if (!r && !g) return null;
    return node('p-' + hid(id), 'pol', (r || g).navn, { parti: (r || g).parti, href: r ? '#rep-' + r.h : '#statsrad-' + hid(id), rolle: g ? g.tittel : r.vara ? 'Vararepresentant' : 'Stortingsrepresentant', id });
  };
  const partyNode = p => node('q-' + p, 'parti', pname(p), { href: '#parti-' + p, parti: p });
  const depName = s => String(s || '').split(',')[0].trim();
  const depNode = s => node('x-dep-' + slug(depName(s)), 'dep', depName(s), {});
  const ownerNode = navn => node('o-' + slug(navn), 'eier', /[a-zæøå]/.test(navn) ? navn : title(navn), { href: owners.has(slug(navn)) ? '#eier-' + slug(navn) : null });
  // Store private eiere: én prikk per person, enten de kommer fra flaggemeldinger, medier eller Aksjonærregisteret
  const rikNode = (navn, href, rolle) => node('r-' + slug(navn), 'rik', navn, { href: href || (AR()?.personer?.['eier-' + slug(navn)] ? '#makt-eier-' + slug(navn) : owners.has(slug(navn)) ? '#eier-' + slug(navn) : null), rolle: rolle || null });
  const sum = l => l.reduce((a, x) => a + (x.ver || 0), 0);

  // 1 politikere og selskapene de har roller i eller har oppgitt
  for (const c of cos) for (const id of c.ids) { const p = polNode(id); if (!p) continue; const ro = c.roles?.[id]; edge(p, coNode(c.navn, c.nr), ro ? 'rolle' : 'oppgitt', ro ? ro.join(', ').toLowerCase() : 'oppgitt i interesseregisteret', ro ? 2 : 1); }
  // 2 aksjehandler (også fra forrige periode)
  const tg = new Map();
  for (const t of trades) { const id = t.rep || t.pep || t.tid; const k = id + '|' + coKey(t.sel); const g = tg.get(k) || { t, sel: t.sel, l: [] }; g.l.push(t); tg.set(k, g); }
  for (const g of tg.values()) {
    const t = g.t, p = polNode(t.rep || t.pep) || (t.tid && t.r ? node('t-' + t.tid, 'pol', t.r.navn, { parti: t.r.parti, rolle: t.r.rolle || 'Tidligere politiker', href: null }) : null); if (!p) continue;
    const kj = g.l.filter(x => x.k === 'K').length, so = g.l.filter(x => x.k === 'S').length, last = g.l.map(x => x.d).sort().at(-1), v = sum(g.l);
    edge(p, coNode(g.sel), 'aksje', `${g.l.length} ${g.l.length === 1 ? 'handel' : 'handler'}${kj && so ? ` (${kj} kjøp, ${so} salg)` : kj ? ' (kjøp)' : so ? ' (salg)' : ''}${v ? `, ${kr(v)} kr` : ''}, sist ${sdate(last)}`, Math.min(3, g.l.length), { d: last, n: g.l.length });
  }
  // 3 staten, departementene som forvalter eierskapet, og ledelsen i statens selskaper
  const staten = node('x-staten', 'stat', 'Staten', { href: '#staten' }), ftfNode = () => node('x-ftf', 'fond', 'Folketrygdfondet', { href: '#folketrygdfondet' });
  for (const s of ST().eierskap?.selskaper || []) {
    // Folketrygdfondet er både et statlig selskap og en stor eier: én prikk
    const c = /^folketrygdfondet\b/i.test(s.navn) ? ftfNode() : coNode(s.navn, s.nr); edge(staten, c, 'stat', pctx(s.andel), s.andel >= 50 ? 3 : 2);
    if (s.dep) edge(depNode(s.dep), c, 'forvalter', `statens ${pctx(s.andel)}`, 1);
    for (const l of s.ledere || []) {
      if (l.rep && byId[l.rep]) { edge(polNode(l.rep), c, 'rolle', l.rolle.toLowerCase(), 2); continue; }
      const id = 'leder-' + slug(l.navn), ar = AR()?.personer?.[id];
      edge(node('m-' + id, 'ins', l.navn, { href: ar ? '#makt-' + id : null, rolle: `${l.rolle}, ${s.navn}` }), c, 'leder', l.rolle.toLowerCase(), 2, { top: 1 });
    }
  }
  // 3b ledelse og styre i børsselskapene (ikke ansattvalgte eller varamedlemmer)
  const aksjeNr = new Map(Object.values(D.aksjer || {}).filter(a => a.nr).map(a => [a.nr, a]));
  for (const [nr, L] of Object.entries(D.borsledelse?.liste || {})) {
    const a = aksjeNr.get(nr); if (!a) continue;
    const c = coNode(a.navn, nr);
    for (const l of L) {
      const id = 'leder-' + slug(l.navn), top = /^(Daglig leder|Styrets leder)$/.test(l.rolle);
      const p = node('m-' + id, 'ins', l.navn, { href: AR()?.personer?.[id] ? '#makt-' + id : insiders.has(slug(l.navn)) ? '#person-' + slug(l.navn) : null, rolle: `${l.rolle}, ${c.navn}` });
      edge(p, c, 'leder', l.rolle.toLowerCase(), top ? 2 : 1, top ? { top: 1 } : {});
    }
  }
  // 4 statsrådene og departementene deres
  for (const g of govs) if (g.dep) edge(polNode(g.id), depNode(g.dep), 'statsrad', g.tittel + (/,/.test(g.dep) ? ` (${g.dep.split(',').slice(1).join(',').trim()})` : ''), 2);
  // 5 Folketrygdfondet (norske selskaper)
  const ftf = (ST().ftf?.aksjer || []).filter(x => x.land === 'Norge');
  if (ftf.length) { const f = ftfNode(); for (const x of ftf) edge(f, coNode(x.navn), 'ftf', pctx(x.eier), x.eier >= 5 ? 2 : 1); }
  // 6 store eiere som har flagget (også personer), og shortposisjoner (bare organisasjoner)
  const fl = new Map(); for (const x of D.flagging || []) if (x.eier && (ORGNAME.test(x.eier) || isPerson(x.eier)) && x.pst != null) { const k = x.eier + '|' + coKey(x.sel), o = fl.get(k); if (!o || x.d > o.d) fl.set(k, x); }
  for (const x of fl.values()) edge(ORGNAME.test(x.eier) ? ownerNode(x.eier) : rikNode(x.eier), coNode(x.sel), 'flagg', `${x.retning === 'ned' ? 'gikk ned til ' : ''}${pct(x.pst)} (${sdate(x.d)})`, x.pst >= 10 ? 2 : 1, { d: x.d });
  for (const s of D.short?.liste || []) for (const [h, p, d] of s.eiere || []) if (h && ORGNAME.test(h)) edge(ownerNode(h), coNode(s.navn), 'short', `${pct(p)} av aksjene (${sdate(d)})`, p >= 2 ? 2 : 1, { d });
  // 7 bidrag til partier: de største giverne og alle som er koblet til noe annet her
  const PFd = PF();
  if (PFd) for (const [i, g] of PFd.givere.entries()) {
    const c = g.privat ? node('g-' + i + '-' + slug(g.navn), 'giv', g.navn, { rolle: 'Privat giver til parti' }) : coNode(g.navn);
    for (const [p, s] of Object.entries(g.partier)) if (s > 0) edge(c, partyNode(p), 'bidrag', `${kr(s)} kr (${fraTil(Object.keys(g.aar || {}).sort()[0] || '', Object.keys(g.aar || {}).sort().at(-1) || '')})`, s >= 1e6 ? 3 : s >= 2e5 ? 2 : 1);
  }
  // 8 svingdøra: politikere og politisk ansatte som har fått ny jobb, koblet til arbeidsgiveren når den kan finnes
  for (const v of ST().karantene?.vedtak || []) {
    if (!v.til || v.merknad) continue;
    const [t, id] = String(v.ref || '').split(/:(.*)/), p = (t === 'rep' || t === 'gov') ? polNode(id) : null;
    const m = String(v.til).match(/(?:\bi|\bhos|\bfor)\s+([^,;]+?)\s*$/i), firm = v.arbeidsgiver || (m ? m[1] : v.til);
    const known = alias.get(coKey(firm)) || stockByName(firm);
    const who = p || node('v-' + slug(v.navn), 'pers', v.navn, { href: '#svingdora', rolle: v.fra || 'Tidligere i statsforvaltningen' });
    edge(who, known ? coNode(firm) : node('n-' + slug(firm), 'sel', firm, { href: null }), 'svingdor', `${v.til} (${sdate(v.d)})`, 2, { d: v.d });
  }
  // 9 dommere: alle, med domstolen og selskapene de selv har oppgitt
  if (withJudges) for (const j of JUD.liste || []) {
    const dn = () => node('d-' + j.id, 'dom', j.navn, { href: '#dommer-' + j.id, rolle: [j.tittel, j.domstol].filter(Boolean).join(', ') });
    if (j.domstol) edge(dn(), node('j-' + slug(j.domstol), 'domst', j.domstol, { href: '#dommere' }), 'domstol', (j.tittel || 'dommer').toLowerCase(), 0.5);
    const hits = [...(j.inv || []).filter(aktiv).map(x => [x, 'eier aksjer']), ...(j.selskap || []).filter(aktiv).map(x => [x, String(x.verv || 'verv').toLowerCase()])];
    for (const [x, lab] of hits) {
      if (x.navn) edge(dn(), coNode(x.navn, x.nr), 'dommer', lab);
    }
  }
  // 10 aksjer per 31.12 (Aksjonærregisteret): selskaper som alt er i kartet, og alle der personen eier minst 1 %
  // Store private eiere får også selskapene de eier minst 5 % av på børsen og selskapene med minst 250 ansatte
  const large = new Set((D.storeSelskaper?.liste || []).map(x => x.nr));
  for (const x of arAll()) {
    const rik = x.gruppe === 'Store private eiere';
    const who = () => polNode(x.id) || (x.id.startsWith('dommer-') ? node('d-' + x.id.slice(7), 'dom', x.navn, { href: x.href, rolle: x.rolle }) : rik ? rikNode(x.navn, x.href, x.rolle) : x.id.startsWith('leder-') ? node('m-' + x.id, 'ins', x.navn, { href: x.href, rolle: x.rolle }) : node('m-' + x.id, 'makt', x.navn, { href: x.href, rolle: x.rolle }));
    const target = (h, own) => nodes.get('c-' + h.nr) || ((own || rik) && (large.has(h.nr) || (aksjeNr.has(h.nr) && arPct(h) >= 5)) || arPct(h) >= 1 ? coNode(h.selskap, h.nr) : null);
    const lab = h => `${nf(h.aksjer)} ${h.aksjer === 1 ? 'aksje' : 'aksjer'}${arPct(h) >= 0.01 ? ' (' + arPctTxt(arPct(h)) + ')' : ''} per 31.12.${x.a.y}`;
    for (const h of x.a.rows) { if (!(h.aksjer > 0)) continue; const c = target(h); if (c) edge(who(), c, 'eide', lab(h), arPct(h) >= 10 ? 3 : arPct(h) >= 1 ? 2 : 1, { d: `${x.a.y}-12-31`, ant: h.aksjer }); }
    // Gjennom selskaper personen kontrollerer: person → holdingselskap → selskapene det eier
    for (const v of x.a.via) {
      const hs = v.list.filter(h => h.aksjer > 0).map(h => [h, target(h, true)]).filter(([, c]) => c); if (!hs.length) continue;
      const hold = coNode(v.navn, v.nr); edge(who(), hold, 'eide', `eier over halvparten per 31.12.${x.a.y}`, 3, { d: `${x.a.y}-12-31` });
      for (const [h, c] of hs) edge(hold, c, 'eide', lab(h), arPct(h) >= 10 ? 3 : arPct(h) >= 1 ? 2 : 1, { d: `${x.a.y}-12-31`, ant: h.aksjer });
    }
  }
  // 11 innsidere på Oslo Børs: toppledere og styremedlemmer som har handlet aksjer i eget selskap (ikke nærstående)
  for (const x of insiders.values()) {
    if (ORGNAME.test(x.navn)) continue;
    const by = new Map(); for (const i of x.list) { const k = stockByName(i.sel)?.k || coKey(i.sel); if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
    for (const l of by.values()) {
      if (l.every(i => i.naer)) continue; // en nærstående privatperson handlet, ikke innsideren
      const last = [...l].sort((a, b) => b.d.localeCompare(a.d))[0], rolle = last.rolle || '';
      if (/close|nærstående|related|associate|spouse|ektefelle/i.test(rolle)) continue;
      const pid = Array.isArray(x.pol) ? x.pol.find(q => q.ref && byId[q.ref] && q.navn === x.navn)?.ref : null;
      // Samme person kan være leder i et statlig selskap (f.eks. konsernsjefen i Equinor): én prikk
      const p = (pid && polNode(pid)) || nodes.get('m-leder-' + x.s) || node('i-' + x.s, 'ins', x.navn, { href: '#person-' + x.s, rolle });
      const kj = l.filter(i => i.k === 'K').length, so = l.filter(i => i.k === 'S').length, v = sum(l);
      edge(p, coNode(last.sel), 'innside', `${rolle ? rolle + ': ' : ''}${l.length} ${l.length === 1 ? 'handel' : 'handler'}${kj && !so ? ' (kjøp)' : so && !kj ? ' (salg)' : ''}${v ? `, ${kr(v)} kr` : ''}, sist ${sdate(last.d)}`, Math.min(3, l.length), { d: last.d, ...(l.every(i => i.via) ? { via: last.via } : {}) });
    }
  }
  // 12 alle stortingsrepresentanter og statsråder, med parti og komité
  for (const r of reps) {
    const p = polNode(r.id); edge(p, partyNode(r.parti), 'parti', `${r.vara ? 'vararepresentant' : 'representant'} for ${pname(r.parti)}, ${r.fylke}`, 0.5, { c: col(r.parti) });
    for (const k of r.kom || []) edge(p, node('k-' + k, 'kom', D.kom?.[k] || k, {}), 'komite', 'medlem', 0.5);
  }
  // Statssekretærer, politiske rådgivere og representantene fra forrige periode
  const selNavn = [...stocks.values()].filter(st => st.notert).map(st => [st, coWords(st.navn)]).filter(([, w]) => w.length >= 4);
  for (const x of D.pep?.statssek || []) {
    const p = node('m-ss-' + slug(x.navn), 'makt', x.navn, { rolle: 'Statssekretær eller politisk rådgiver', href: '#regjeringen' }), pa = pp(x.parti);
    if (D.parti?.[pa]) edge(p, partyNode(pa), 'parti', `statssekretær eller politisk rådgiver for ${pname(pa)}`, 0.5, { c: col(pa) });
    const t = ' ' + coWords(x.felt?.aksjer || '') + ' '; if (t.length > 6) for (const [st, w] of selNavn) if (t.includes(' ' + w + ' ')) edge(p, coNode(st.navn), 'oppgitt', 'oppgitt i regjeringens register', 1);
  }
  const tidl = new Map((D.tidligere || []).map(x => [x.navn, 't-' + x.id]));
  for (const r of D.forrige?.reps || []) { const pa = pp(r.parti), k = tidl.get(r.navn); if (polNode(r.id)) continue; const p = (k && nodes.get(k)) || node('m-' + r.id, 'makt', r.navn, { rolle: `Stortingsrepresentant ${D.forrige.periode || ''}`.trim() }); if (D.parti?.[pa]) edge(p, partyNode(pa), 'parti', `tidligere stortingsrepresentant for ${pname(pa)}${r.fylke ? ', ' + r.fylke : ''}`, 0.5, { c: col(pa) }); }
  // Havbruk: alle selskaper med tillatelse
  for (const h of D.fiskeri?.havbruk?.eiere || []) edge(coNode(h.navn, h.nr), node('x-fiskeridir', 'stat', 'Fiskeridirektoratet (havbruk)', { href: '#havbruk' }), 'havbruk', pl(h.n, 'havbrukstillatelse', 'havbrukstillatelser'), 0.5);
  for (const g of govs) if (g.parti) edge(polNode(g.id), partyNode(g.parti), 'parti', `statsråd for ${pname(g.parti)}`, 0.5, { c: col(g.parti) });
  // 13 mediene: hvem som eier mediehusene og avisene, og pressestøtten fra staten
  const M = D.medier || {}, avisNavn = new Set((M.aviser || []).map(a => a.navn));
  // Bare eksakt samme selskap, ellers blir f.eks. Schibsted Media til Schibsted ASA
  const medNode = navn => alias.get(coKey(navn)) ? coNode(navn) : node('me-' + slug(navn), 'medie', navn, { href: '#mediene' });
  for (const k of M.konsern || []) {
    const kn = medNode(k.navn); if (k.om) kn.om ||= k.om;
    for (const part of String(k.eier || '').split(/,\s*(?![^()]*\))/)) {
      const navn = part.replace(/\s*\([^)]*\)/g, '').replace(/\s*\d+(?:[,.]\d+)?\s*%.*$/, '').trim(), p = part.match(/(\d+(?:[,.]\d+)?)\s*%/)?.[1];
      if (!navn) continue;
      const o = /^staten$/i.test(navn) ? staten : ORGNAME.test(navn) || MEDIEORG.test(navn) ? ownerNode(navn) : isPerson(navn) ? rikNode(navn) : null;
      if (o) edge(o, kn, 'medie', p ? `${p.replace('.', ',')} %` : 'eier', p && +p.replace(',', '.') < 50 ? 1 : 2);
    }
  }
  for (const a of M.aviser || []) for (const e of a.eier || []) { const o = ORGNAME.test(e) || MEDIEORG.test(e) || avisNavn.has(e) ? medNode(e) : isPerson(e) ? rikNode(e) : null; if (o) edge(o, node('me-' + slug(a.navn), 'medie', a.navn, { href: '#mediene' }), 'medie', 'eier', 1); }
  const PS = M.pressestotte;
  if (PS?.mottakere?.length) { const mt = node('x-medietilsynet', 'stat', 'Medietilsynet (pressestøtte)', { href: '#mediene' }); edge(staten, mt, 'forvalter', 'statlig tilsyn som fordeler pressestøtten', 1); for (const m of PS.mottakere) if (m.belop > 0) edge(mt, medNode(m.navn), 'stotte', `${kr(m.belop)} kr i ${PS.aar}`, m.belop >= 2e7 ? 3 : m.belop >= 5e6 ? 2 : 1, { d: PS.dato }); }

  // 14 organisasjoner som har deltatt i høringer i Stortinget, koblet til komiteen
  const lob = new Map();
  if (PV) for (const o of lobbyIdx(PV).L) {
    if (!o.H.length) continue; const navn = o.giver || o.n, ck = coKey(navn), kjent = alias.has(ck) || stockByName(navn) || nodes.has('n-' + slug(ck || navn));
    const n = kjent ? coNode(navn) : node('u-' + o.s, 'org', o.n, {}); n.href ||= '#lobby-' + o.s; n.lob = o.s; lob.set(o.i, n.key); if (n.t === 'org' && orgNr.has(ck)) { n.nr = orgNr.get(ck); if (!nodes.has('c-' + n.nr)) somNr.set(n.nr, n.key); }
    for (const [k, c] of o.kom) { const hs = o.H.filter(h => h.k === k); edge(n, node('k-' + hs[0].ki, 'kom', k, {}), 'horing', pl(c, 'høring', 'høringer'), Math.min(3, c / 2), { d: hs.reduce((a, h) => (h.d > a ? h.d : a), '').slice(0, 10), hs }); }
  }

  // 15 olje- og gassfeltene med eiere, og 16 selskapene som har fått tilskudd fra det offentlige
  const SK = D.sokkel; if (SK) for (const f of SK.felt) { const n = node('f-' + f.id, 'felt', f.navn, { href: '#oljefeltene', rolle: [f.st, f.omr].filter(Boolean).join(', ') }); for (const [i, p] of f.e) { const c = SK.selskaper[i]; if (c) edge(coNode(c.navn, c.nr), n, 'olje', pctx(p), p >= 20 ? 1.5 : 1); } }
  if (STO) for (const r of STO.mott) {
    const [nr, navn, t] = r, gv = STO.giver[r[8]]?.[0]; if (!gv || gv === 'Ikke oppgitt' || !(r[9] > 0)) continue;
    const kjent = nodes.has('c-' + nr) || alias.has(coKey(navn)); if (t < (kjent ? 1000 : 10000)) continue;
    const kg = alias.has(coKey(gv)) ? coNode(gv) : node('x-giver-' + slug(gv), 'stat', gv, { href: '#stotte' }); edge(kg, coNode(navn, nr), 'tilsk', money2(r[9] * 1000), Math.min(3, .5 + Math.log10(Math.max(1, r[9] / 1000)) / 2));
  }

  // 17 ledere i departementer og etater, 18 partienes styrer, 19 møter med statsråder, 20 offentlige kontrakter
  const kjentP = x => x.rep && byId[x.rep] ? polNode(x.rep) : x.pep && govById[x.pep] ? polNode(x.pep) : x.tid ? nodes.get('m-' + x.tid) || nodes.get('t-' + x.tid) : null, etatN = x => node('x-etat-' + x.nr, 'stat', x.navn, { href: '#etater', nr: x.nr });
  const depN = d => { const k = 'x-dep-' + slug(depName0(d)); return nodes.get(k) || node(k, 'dep', depName0(d), { href: '#etater' }); };
  for (const x of D.styring?.etater || []) {
    const dep = /departementet$|statsministerens kontor/i.test(x.navn.replace(/\s*\([^)]*\)$/, '')), n = dep ? depN(x.dep) : etatN(x); if (!dep) edge(depN(x.dep), n, 'under', 'etat under departementet', .5);
    for (const l of x.leder) edge(kjentP(l) || node('m-etat-' + slug(l.navn), 'makt', l.navn, { rolle: dep ? `Departementsråd, ${x.dep}` : `Leder, ${x.navn}`, href: '#etater' }), n, 'etat', dep ? 'øverste embetsleder' : 'leder', 1.5, { d: x.endret });
  }
  for (const [p, x] of Object.entries(D.styring?.partier || {})) if (D.parti?.[p]) for (const m of [...x.styre, ...x.daglig.map(d => ({ ...d, rolle: 'Daglig leder' }))]) edge(kjentP(m) || node('m-pstyre-' + slug(m.navn), 'makt', m.navn, { rolle: `${m.rolle}, ${pname(p)}`, href: '#partistyrer' }), partyNode(p), 'pstyre', m.rolle.toLowerCase(), m.rolle === 'Styremedlem' ? 1 : 2, { c: col(p) });
  const mt = new Map(); for (const m of D.moter?.moter || []) for (const g of moteHvem(m.hvem)) for (const o of m.mot) { const k = g.id + '|' + moteKey(o), x = mt.get(k) || { g, o, n: 0, d: '' }; x.n++; if (m.d > x.d) x.d = m.d; mt.set(k, x); }
  for (const x of mt.values()) { const ck = coKey(x.o), lx = PV ? lobbyFinn(x.o) : null, ln = lx && lob.get(lx.i); edge(polNode(x.g.id), (ln && nodes.get(ln)) || (alias.has(ck) || stockByName(x.o) ? coNode(x.o) : node('u-' + slug(x.o), 'org', x.o, { href: '#moter' })), 'mote', sdate(x.d), Math.min(3, 1 + x.n / 2), { d: x.d, n: x.n }); }
  if (KON) { const kk = new Map(); for (const r of KON.rader) if (r[4].length === 1 && !r[7]) { const l = KON.lev[r[4][0]]; if (!/^\d{9}$/.test(l[0]) || !nodes.has('c-' + l[0])) continue; const k = r[3] + '|' + r[4][0], x = kk.get(k) || [0, 0, '']; x[0]++; x[1] += r[5]; if (r[1] > x[2]) x[2] = r[1]; kk.set(k, x); }
    for (const [k, x] of kk) { const [ki, li] = k.split('|'), kj = KON.kjop[ki], l = KON.lev[li], kn = nodes.get('x-etat-' + kj[0]) || (kj[0] && nodes.get('c-' + kj[0])) || node('x-kj-' + (kj[0] || slug(kj[1])), 'stat', kj[1], { href: '#kontrakter' }); edge(kn, nodes.get('c-' + l[0]), 'kontrakt', `${pl(x[0], 'kontrakt', 'kontrakter')}${x[1] ? ` (${money2(x[1] * 1000)})` : ''}`, Math.min(3, .5 + x[0] / 3), { d: x[2] }); } }

  // 21 bistanden: forvalteren gir pengene til en mottaker, som bruker dem i et land
  const bis = new Map();
  if (BIS) {
    const B = BIS, S = (r) => r[8].slice(0, B.aar.length).reduce((a, x) => a + x, 0), ap = new Map(), al = new Map(), gp = new Map(), myn = B.grupper.findIndex(x => x[0] === 'mottaker'), aar = `${B.aar[0]}–${B.aar.at(-1)}`, add = (m, k, b) => m.set(k, (m.get(k) || 0) + b);
    for (const r of B.rader) { const b = S(r), i = r[5]; if (!b || i < 0 || B.part[i][1] === myn || UTENNAVN.test(B.part[i][0])) continue; add(ap, i, b); add(gp, r[7] + '|' + i, b); if (erLand(r[2])) add(al, i + '|' + r[2], b); }
    const pn = i => { if (bis.has(i)) return nodes.get(bis.get(i)); const [navn, g, nr] = B.part[i], l = PV ? lobbyFinn(navn) : null, ln = l && lob.get(l.i), dep = /departementet$/.test(navn), n = dep ? depN(navn) : nr ? nodes.get('x-etat-' + nr) || coNode(navn, nr) : (ln && nodes.get(ln)) || (alias.has(coKey(navn)) ? coNode(navn) : node('b-' + B.slug[i], 'hjelp', navn, { rolle: B.grupper[g][1] })); n.href ||= '#mottaker-' + B.slug[i]; n.bi = i; bis.set(i, n.key); return n; };
    const etat = new Map((D.styring?.etater || []).map(x => [coKey(x.navn.replace(/\s*\([^)]*\)$/, '')), x])), gn = g => { const navn = B.giver[g], d = /ambassad/i.test(navn) ? 'Utenriksdepartementet' : navn, e = etat.get(coKey(d === 'Norad' ? 'Direktoratet for utviklingssamarbeid' : d)); return /departementet$/.test(d) ? depN(d) : e ? etatN(e) : node('x-giver-' + slug(d), 'stat', d, { href: '#bistand' }); };
    for (const [k, b] of gp) { const [g, i] = k.split('|').map(Number); if (ap.get(i) >= 5000 && b >= 5000) edge(gn(g), pn(i), 'bigiv', `${tk(b)} ${aar}`, Math.min(3, .5 + Math.log10(b / 1000) / 2)); }
    for (const [k, b] of al) { const [i, c] = k.split('|'); if (ap.get(+i) >= 5000 && b >= 3000) edge(pn(+i), node('l-' + c, 'land', landNavn(c), { href: '#land-' + c, rolle: 'Får bistand fra Norge' }), 'bistand', `${tk(b)} ${aar}`, Math.min(3, .5 + Math.log10(b / 1000) / 2), { ant: b }); }
    for (const [i, x] of Object.entries(B.ledere || {})) { const n = bis.has(+i) && nodes.get(bis.get(+i)); if (!n) continue; for (const [p, rolle] of [...(x.leder || []).map(p => [p, 'daglig leder']), ...(x.styre || []).map(p => [p, 'styrets leder'])]) edge(kjentP(p) || node('m-bis-' + slug(p.navn), 'makt', p.navn, { rolle: `${rolle.charAt(0).toUpperCase() + rolle.slice(1)}, ${n.navn}`, href: '#mottaker-' + B.slug[+i] }), n, 'leder', rolle, 2, { top: 1 }); }
  }

  const E = [...edges.values()];
  for (const e of E) { e.a.deg++; e.b.deg++; e.a.kinds.add(e.k); e.b.kinds.add(e.k); }
  const adj = new Map([...nodes.keys()].map(k => [k, []]));
  for (const e of E) { adj.get(e.a.key).push(e); adj.get(e.b.key).push(e); }
  // Antall «ekte» koblinger (uten parti og komité), til størrelse og rangering
  for (const n of nodes.values()) { n.sdeg = adj.get(n.key).filter(e => !KWEAK.has(e.k)).length; n.sk2 = [...n.kinds].filter(k => !KSTRUCT.has(k) && !KMARKET.has(k)).length; n.sk3 = [...n.kinds].filter(k => KMARKET.has(k)).length; }
  return (G = { nodes, edges: E, adj, lob, jud: withJudges, pv: !!PV, sto: !!STO, kon: !!KON, bi: !!BIS, bis });
}
/** Hvor mye som møtes i et selskap: antall ulike slags koblinger teller mest. */
const kScore = n => n.sk2 * 10 + n.sk3 * 4 + Math.min(n.sdeg, 30);
function strongest(g, n = 12) {
  return [...g.nodes.values()].filter(x => x.t === 'sel' && x.sk2 >= 1 && x.sk2 + x.sk3 >= 2).sort((a, b) => kScore(b) - kScore(a) || b.deg - a.deg).slice(0, n);
}
const pl = (n, en, fl) => `${nf(n)} ${n === 1 ? en : fl}`;
/** Kort beskrivelse av hva som møtes i en node, f.eks. «Staten 67 % · 3 politikere har handlet». */
function kTags(g, x) {
  const L = g.adj.get(x.key) || [], cnt = k => L.filter(e => e.k === k).length, by = k => L.find(e => e.k === k);
  if (x.t === 'pol' || x.t === 'pers' || x.t === 'makt' || x.t === 'ins' || x.t === 'rik') return [x.t !== 'pol' && x.rolle && cut(x.rolle, 40), by('statsrad') && cut(by('statsrad').label, 40), cnt('rolle') && `rolle i ${pl(cnt('rolle'), 'selskap', 'selskaper')}`, cnt('leder') && `ledelse eller styre i ${pl(cnt('leder'), 'selskap', 'selskaper')}`, cnt('flagg') && `flagget i ${pl(cnt('flagg'), 'selskap', 'selskaper')}`, cnt('medie') && `eier ${pl(cnt('medie'), 'medium', 'medier')}`, cnt('oppgitt') && `oppgitt ${pl(cnt('oppgitt'), 'selskap', 'selskaper')}`, cnt('aksje') && `handlet ${pl(cnt('aksje'), 'aksje', 'aksjer')}`, cnt('innside') && `innsidehandel i ${pl(cnt('innside'), 'selskap', 'selskaper')}`, cnt('eide') && `eide aksjer i ${pl(cnt('eide'), 'selskap', 'selskaper')} her`, cnt('svingdor') && 'gått gjennom svingdøra', cnt('komite') && `${pl(cnt('komite'), 'komité', 'komiteer')}`].filter(Boolean);
  if (x.t === 'dom') return [x.rolle && cut(x.rolle, 40), `koblet til ${pl(L.length, 'selskap', 'selskaper')} i kartet`].filter(Boolean);
  if (x.t === 'parti') return [cnt('parti') && pl(cnt('parti'), 'representant eller statsråd', 'representanter og statsråder'), cnt('bidrag') && `bidrag fra ${pl(cnt('bidrag'), 'giver', 'givere')}`].filter(Boolean);
  if (x.t === 'felt') return [x.rolle, cnt('olje') && pl(cnt('olje'), 'eier', 'eiere')].filter(Boolean);
  if (x.t === 'domst') return [pl(cnt('domstol'), 'dommer', 'dommere')];
  if (x.t === 'giv') return [cnt('bidrag') && `ga penger til ${pl(cnt('bidrag'), 'parti', 'partier')}`].filter(Boolean);
  if (x.t === 'kom') return [cnt('komite') && pl(cnt('komite'), 'medlem', 'medlemmer'), cnt('horing') && `innspill fra ${pl(cnt('horing'), 'organisasjon', 'organisasjoner')}`].filter(Boolean);
  if (x.t === 'dep') return [by('statsrad') && `statsråd: ${by('statsrad').a.navn}`, cnt('forvalter') && `forvalter ${pl(cnt('forvalter'), 'selskap', 'selskaper')}`].filter(Boolean);
  const ownsMed = L.filter(e => e.k === 'medie' && e.a === x).length, medOwners = L.filter(e => e.k === 'medie' && e.b === x).map(e => e.a.navn);
  if (x.t === 'land') { const b = L.filter(e => e.k === 'bistand'); return [`${tk(b.reduce((a, e) => a + (e.ant || 0), 0))} i bistand`, `gjennom ${pl(b.length, 'organisasjon', 'organisasjoner')}`]; }
  if (x.t === 'medie') return [ownsMed && `eier ${pl(ownsMed, 'medium', 'medier')}`, medOwners.length && `eid av ${names(medOwners, 3)}`, by('stotte') && `pressestøtte ${by('stotte').label}`].filter(Boolean);
  if (x.t === 'stat' || x.t === 'fond' || x.t === 'eier') { const own = L.filter(e => e.a === x && ['stat', 'ftf', 'flagg'].includes(e.k)).length; return [own && `eier i ${pl(own, 'selskap', 'selskaper')}`, cnt('etat') && `ledes av ${names(L.filter(e => e.k === 'etat').map(e => e.a.navn), 2)}`, cnt('kontrakt') && `kontrakter med ${pl(cnt('kontrakt'), 'selskap', 'selskaper')} på kartet`, cnt('tilsk') && `tilskudd til ${pl(cnt('tilsk'), 'selskap', 'selskaper')}`, cnt('stotte') && `pressestøtte til ${pl(cnt('stotte'), 'medium', 'medier')}`, cnt('short') && pl(cnt('short'), 'shortposisjon', 'shortposisjoner'), ownsMed && `eier ${pl(ownsMed, 'mediehus eller avis', 'mediehus og aviser')}`].filter(Boolean); }
  const out = [];
  if (by('stat')) out.push('Staten ' + by('stat').label);
  if (by('ftf')) out.push('Folketrygdfondet ' + by('ftf').label);
  if (cnt('rolle')) out.push(`${pl(cnt('rolle'), 'politiker', 'politikere')} med rolle`);
  if (cnt('oppgitt')) out.push(`oppgitt av ${pl(cnt('oppgitt'), 'politiker', 'politikere')}`);
  if (cnt('aksje')) out.push(`${cnt('aksje')} ${cnt('aksje') === 1 ? 'politiker har' : 'politikere har'} handlet aksjen`);
  const eide = L.filter(e => e.k === 'eide' && e.b === x), pe = eide.filter(e => KT[e.a.t][2] === 'p').length, eier = L.filter(e => e.k === 'eide' && e.a === x).length;
  if (pe) out.push(`${pl(pe, 'person med makt', 'personer med makt')} eide aksjer 31.12`);
  if (eide.length > pe) out.push(`${pl(eide.length - pe, 'selskap', 'selskaper')} de styrer, eide aksjer`);
  if (eier) out.push(`eide aksjer i ${pl(eier, 'selskap', 'selskaper')}`);
  if (cnt('innside')) out.push(`${pl(cnt('innside'), 'innsider', 'innsidere')} har handlet`);
  if (cnt('leder')) out.push(`${pl(cnt('leder'), 'person', 'personer')} i ledelse og styre`);
  if (cnt('flagg')) out.push(`${cnt('flagg')} ${cnt('flagg') === 1 ? 'stor eier har' : 'store eiere har'} flagget`);
  if (cnt('short')) out.push(`${pl(cnt('short'), 'shortposisjon', 'shortposisjoner')}`);
  if (cnt('dommer')) out.push(pl(cnt('dommer'), 'dommer', 'dommere'));
  if (cnt('bidrag')) out.push(`ga penger til ${pl(cnt('bidrag'), 'parti', 'partier')}`);
  if (cnt('horing')) { const h = L.filter(e => e.k === 'horing').reduce((a, e) => a + e.hs.length, 0); out.push(`har deltatt i ${pl(h, 'høring', 'høringer')}`); }
  if (cnt('svingdor')) out.push('svingdøra');
  if (cnt('mote')) out.push(`har møtt ${pl(cnt('mote'), 'statsråd', 'statsråder')}`);
  if (cnt('kontrakt')) out.push(`har offentlige kontrakter med ${pl(cnt('kontrakt'), 'oppdragsgiver', 'oppdragsgivere')}`);
  if (cnt('olje')) out.push(`eier i ${pl(cnt('olje'), 'olje- eller gassfelt', 'olje- og gassfelt')}`);
  if (cnt('bistand')) out.push(`bruker bistand i ${pl(cnt('bistand'), 'land', 'land')}`);
  if (cnt('bigiv')) out.push('får bistandspenger');
  if (by('tilsk') && by('tilsk').b === x) out.push(`${by('tilsk').label} i tilskudd fra ${by('tilsk').a.navn}`);
  return out;
}
/** Stikkordene fra kTags som korte setninger. */
const kSay = (g, n, max = 9) => kTags(g, n).slice(0, max).map(t => t.charAt(0).toUpperCase() + t.slice(1).replace(/ her$/, '')).join('. ');
/** Kort etikett midt på en strek: prosent, antall handler, beløp eller rolle. */
function kShort(e) {
  const p = String(e.label).match(/(\d+(?:,\d+)?\s?%)/)?.[1];
  if (/over halvparten/.test(e.label)) return 'over 50 %';
  if (e.k === 'eide' && !p) return String(e.label).match(/^[\d\s\u00a0\u202f]+aksjer?/)?.[0] || '';
  if (['stat', 'ftf', 'flagg', 'short', 'eide', 'medie', 'forvalter'].includes(e.k)) return p || (e.k === 'medie' ? 'eier' : '');
  if (e.k === 'aksje' || e.k === 'innside') return String(e.label).match(/\d+ handl\w*/)?.[0] || '';
  if (e.k === 'bistand' || e.k === 'bigiv') return String(e.label).split(' kr')[0] + ' kr';
  if (e.k === 'bidrag' || e.k === 'stotte') return String(e.label).split(' kr')[0] + ' kr';
  if (e.k === 'rolle' || e.k === 'leder' || e.k === 'dommer') return cut(e.label, 22);
  if (e.k === 'horing') return e.label; if (e.k === 'statsrad') return 'statsråd'; if (e.k === 'svingdor') return 'ny jobb'; if (e.k === 'oppgitt') return 'oppgitt';
  return '';
}
/* Farger: lys bakgrunn (forsiden) og mørk bakgrunn (kartet). Mørk variant er lysere, så prikkene og strekene synes. */
const KTD = { pol: '#6aa5ff', makt: '#e8b25a', dom: '#d9a877', ins: '#ff9152', rik: '#f472b6', pers: '#ff6b6b', sel: '#b9c1cc', eier: '#93a3b8', medie: '#2dd4f0', stat: '#3ddc97', dep: '#86ebbb', fond: '#4cc2ff', giv: '#d0a3ff', org: '#a3d65c', felt: '#e0b23c', land: '#f0e2c0', hjelp: '#ffb4a2', domst: '#b8a99a', parti: '#b893ff', kom: '#9aa8bb' };
/** Hvorfor koblingen er interessant: én setning å lære av, vises ved hver type strek. */
const KWHY = {
  rolle: 'En politiker med rolle i et selskap kan bli inhabil når Stortinget eller regjeringen behandler saker som angår selskapet.',
  leder: 'Daglig leder og styret styrer selskapet. I statens selskaper og på børsen er det av allmenn interesse hvem de er.',
  aksje: 'Politikere må melde aksjehandler til Stortinget. Det viser hvor de har egne penger, og om de kan ha egeninteresse i saker de behandler.',
  eide: 'Aksjonærregisteret viser hvem som eide aksjene ved nyttår, også aksjer som ikke står i interesseregisteret.',
  oppgitt: 'Representantene oppgir selv selskaper de har interesser i, i Stortingets interesseregister.',
  innside: 'Ledere og styremedlemmer i børsselskaper (innsidere) må melde alle handler i eget selskap.',
  stat: 'Når staten eier aksjer, stemmer regjeringen på generalforsamlingen og kan påvirke styret og utbyttet.',
  forvalter: 'Departementet forvalter statens eierskap, og statsråden svarer for det overfor Stortinget.',
  statsrad: 'Statsråden leder departementet og er politisk ansvarlig for alt det gjør, også statens eierskap.',
  ftf: 'Folketrygdfondet forvalter Statens pensjonsfond Norge og er en av de største eierne på Oslo Børs.',
  flagg: 'Den som passerer 5, 10, 15, 20, 25, 33, 50, 67 eller 90 % av aksjene i et børsselskap, må melde fra (flagge).',
  short: 'En shortposisjon er et veddemål på at kursen faller: investoren låner aksjer, selger dem og håper å kjøpe dem tilbake billigere.',
  dommer: 'Dommere må registrere aksjer og verv, så det kan vurderes om de er inhabile i en sak.',
  bidrag: 'Partiene må rapportere bidrag over en viss grense. Det viser hvem som finansierer partiene.',
  parti: 'Representanten er valgt for partiet. Felles parti er en svak kobling.',
  komite: 'Komiteene forbereder sakene før Stortinget stemmer, så medlemmene har særlig innflytelse på sitt område.',
  medie: 'Eieren bestemmer over mediets økonomi, men redaktøren skal være uavhengig av eieren (medieansvarsloven og Redaktørplakaten).',
  stotte: 'Produksjonstilskuddet skal sikre mangfold i mediene. Medietilsynet fordeler det etter faste regler, ikke etter innhold.',
  domstol: 'Dommeren arbeider ved domstolen. Det er en svak kobling, men viser hvor dommeren kan få saker.',
  horing: 'Høringer er den åpne delen av lobbyarbeidet. Organisasjonene får si hva de mener før komiteen bestemmer seg.',
  mote: 'Statsrådene bestemmer hva regjeringen foreslår. Kalenderen viser hvem som får snakke direkte med dem, men ikke alle møter står der.',
  pstyre: 'Styret leder partiet mellom landsmøtene og har stor innflytelse på hva partiet mener.',
  etat: 'Lederen styrer etaten til daglig og setter politikken ut i livet.',
  under: 'Departementet bestemmer rammene og oppgavene til etaten.',
  kontrakt: 'Store innkjøp må lyses ut, og det må stå hvem som vant.',
  bistand: 'Bistanden går sjelden rett til landet. Oftest får en organisasjon pengene og gjør jobben der.',
  bigiv: 'Departementet eller etaten bestemmer hvem som får pengene, og skal følge opp at de blir brukt riktig.',
  olje: 'Selskapene eier feltene sammen. Staten bestemmer hvem som får være med, og eier selv gjennom Petoro og Equinor.',
  tilsk: 'Det offentlige må melde inn støtten det gir til bedrifter. Tilskudd er penger bedriften får, ofte til et bestemt prosjekt.',
  havbruk: 'Staten bestemmer hvem som får drive med oppdrett. Tillatelsene kan være verdt mange millioner kroner.',
  svingdor: 'Karantenenemnda vurderer om politikere og politisk ansatte må vente før de begynner i ny jobb, for å hindre interessekonflikter.',
};
const mixW = (hex, f) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex; const v = parseInt(m[1], 16), c = s => Math.round(((v >> s) & 255) * (1 - f) + 255 * f); return '#' + [16, 8, 0].map(s => c(s).toString(16).padStart(2, '0')).join(''); };
const kColor = (n, dark = false) => n.t === 'pol' || n.t === 'parti' ? (dark ? mixW(col(n.parti), 0.28) : col(n.parti)) : dark ? KTD[n.t] : KT[n.t][1];
/**
 * Koblingen som en hel setning, f.eks. «Schibsted ASA eier Aftenposten.» Navnene pakkes inn av nm(node),
 * og resten er fast tekst eller tekst fra dataene. html = true escaper teksten fra dataene.
 */
function kSentence(e, nm = n => n.navn, html = false) {
  const A = nm(e.a), B = nm(e.b), q = s => html ? esc(s) : String(s ?? ''), L = q(e.label);
  const y = String(e.label).match(/31\.12\.(\d{4})/)?.[1];
  switch (e.k) {
    case 'rolle': case 'leder': return `${A} er ${L} i ${B}.`;
    case 'aksje': return `${A} har handlet aksjer i ${B}: ${L}.`;
    case 'eide': return /halvparten/.test(e.label) ? `${A} eide over halvparten av ${B} per 31.12.${q(y)}.` : `${A} eide ${q(String(e.label).replace(/\s*per 31\.12\.\d{4}$/, ''))} i ${B} per 31.12.${q(y)}.`;
    case 'oppgitt': return `${A} har oppgitt ${B} i Stortingets interesseregister.`;
    case 'innside': if (e.via) return `${q(e.via)}, nærstående til ${A}, har handlet aksjer i ${B}: ${q(String(e.label).replace(/^[^:]{2,60}: (?=\d)/, ''))}.`; return `${A} har handlet aksjer i ${B} som innsider${/^[^:]{2,60}: \d/.test(String(e.label)) ? ` (${q(String(e.label).split(': ')[0])}): ${q(String(e.label).split(': ').slice(1).join(': '))}` : `: ${L}`}.`;
    case 'stat': return `Staten eier ${L} av ${B}.`;
    case 'forvalter': return e.b.key === 'x-medietilsynet' ? `${B} er statens tilsyn som fordeler pressestøtten.` : `${A} forvalter statens eierandel i ${B} (${q(String(e.label).replace(/^statens\s*/, ''))}).`;
    case 'statsrad': return `${A} er ${q(String(e.label).charAt(0).toLowerCase() + String(e.label).slice(1))} og leder ${B}.`;
    case 'ftf': return `Folketrygdfondet eier ${L} av ${B}.`;
    case 'flagg': { const m = String(e.label).match(/^(gikk ned til )?(.+?)\s*\((.+)\)$/); return m ? (m[1] ? `Eierandelen til ${A} i ${B} gikk ned til ${q(m[2])} (flaggemelding ${q(m[3])}).` : `${A} eide ${q(m[2])} av aksjene i ${B} ved siste flaggemelding (${q(m[3])}).`) : `${A} er stor eier i ${B}: ${L}.`; }
    case 'short': return `${A} har en shortposisjon i ${B} på ${L}, altså et veddemål på at kursen faller.`;
    case 'dommer': return e.label === 'eier aksjer' ? `Dommer ${A} eier aksjer i ${B}.` : `Dommer ${A} har vervet «${L}» i ${B}.`;
    case 'bidrag': return `${A} har gitt ${L} til ${B}.`;
    case 'parti': return `${A} er ${L}.`;
    case 'komite': return `${A} sitter i ${B}.`;
    case 'medie': return e.label === 'eier' ? `${A} eier ${B}.` : `${A} eier ${L} av ${B}.`;
    case 'stotte': return `${B} fikk ${L} i pressestøtte fra staten, fordelt av ${A}.`;
    case 'domstol': return `${A} er ${L} i ${B}.`;
    case 'horing': return `${A} har deltatt i ${L} i ${B}.`;
    case 'mote': return `${B} har møtt ${A}${e.n > 1 ? ` ${nf(e.n)} ganger, sist` : ''} ${L}.`;
    case 'pstyre': return `${A} er ${L} i ${B}.`;
    case 'etat': return `${A} leder ${B}.`;
    case 'under': return `${B} ligger under ${A}.`;
    case 'kontrakt': return `${B} har fått ${L} fra ${A}.`;
    case 'olje': return `${A} eier ${L} av ${B}.`;
    case 'bistand': return `${A} har brukt ${q(String(e.label).replace(/ (\d{4}–\d{4})$/, ' i norsk bistand i $1'))} i ${B}.`.replace(/ i norsk bistand i (\d{4}–\d{4}) i (.*)\.$/, ' i norsk bistand i $2 i $1.');
    case 'bigiv': return `${B} har fått ${q(String(e.label).replace(/ (\d{4}–\d{4})$/, ' i bistandspenger'))} fra ${A} i ${q((String(e.label).match(/\d{4}–\d{4}$/) || [''])[0])}.`;
    case 'tilsk': return `${B} har fått ${L} i tilskudd fra ${A}.`;
    case 'havbruk': return `${A} har ${L}, gitt av ${B}.`;
    case 'svingdor': return `${A} gikk over til ny jobb: ${L}.`;
    default: return `${A} – ${B}: ${L}.`;
  }
}
/** Setningen som HTML: valgt prikk i fet skrift, de andre navnene kan klikkes. */
const kSentHtml = (e, self = null) => kSentence(e, n => n.key === self ? `<b>${esc(n.navn)}</b>` : `<button type="button" class="kn" data-kf="${esc(n.key)}">${esc(n.navn)}</button>`, true);
/** Korteste vei mellom to noder. Store knutepunkter og parti/komité koster mer, så veien går gjennom konkrete forbindelser. */
function kPath(g, from, to, ban = new Set()) {
  if (!g.nodes.has(from) || !g.nodes.has(to)) return null;
  const dist = new Map([[from, 0]]), prev = new Map(), done = new Set(), Q = [[0, from]];
  while (Q.length) {
    const top = Q[0], end = Q.pop(); if (Q.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= end[0]) break; Q[i] = Q[c]; i = c; } Q[i] = end; }
    const [d, k] = top; if (done.has(k)) continue; done.add(k); if (k === to) break;
    if (d > 40) break;
    for (const e of g.adj.get(k) || []) {
      const m = e.a.key === k ? e.b : e.a; if (done.has(m.key) || ban.has(m.key) || m.t === 'kom' || m.t === 'domst') continue;
      const c = 1 + (m.key === to ? 0 : Math.log2(1 + m.deg) * 0.4) + (KWEAK.has(e.k) ? 2 : 0) + (m.key === 'x-medietilsynet' && m.key !== to ? 3 : 0) + (KSTRUCT.has(e.k) ? 0.3 : 0), nd = d + c;
      if (nd < (dist.get(m.key) ?? Infinity)) { dist.set(m.key, nd); prev.set(m.key, [k, e]); let i = Q.length; const x = [nd, m.key]; while (i) { const u = (i - 1) >> 1; if (Q[u][0] <= nd) break; Q[i] = Q[u]; i = u; } Q[i] = x; }
    }
  }
  if (!prev.has(to)) return null;
  const keys = [to], es = []; let k = to;
  while (k !== from) { const [p, e] = prev.get(k); es.unshift(e); keys.unshift(p); k = p; }
  return { nodes: keys.map(x => g.nodes.get(x)), edges: es, cost: dist.get(to) };
}
/** Opptil tre ulike veier: neste vei får ikke gå gjennom de samme mellomleddene. */
function kPaths(g, a, b) {
  const out = [], ban = new Set();
  for (let i = 0; i < 3; i++) { const p = kPath(g, a, b, ban); if (!p) break; out.push(p); p.nodes.slice(1, -1).forEach(n => ban.add(n.key)); if (p.nodes.length <= 2) break; }
  return out;
}
/* ---------- alt på kartet: hvert navn i registrene som én prikk, tegnet på et lerret ----------
   Prikkene trekkes mot dem de er koblet til, så grupper samler seg av seg selv. De med flest koblinger får navn først;
   resten av navnene kommer når du zoomer inn. Plasseringen regnes ut i nettleseren og er lik hver gang. */
const KA = { g: null, N: [], E: [], x: 0, y: 0, k: 1, sel: null, off: new Set(), run: 0, moved: false };
const KALD = { parti: .6, komite: 0, forvalter: .3, statsrad: .4, domstol: 1, havbruk: 1, stotte: .8, horing: .5, olje: .8, tilsk: 1, mote: .5, pstyre: .5, etat: .4, under: .6, kontrakt: 1, bistand: .8, bigiv: .5 };
function kaPrep(g) {
  if (KA.g === g) return;
  const N = [...g.nodes.values()].filter(n => n.deg > 0).sort((a, b) => b.deg - a.deg || (a.key < b.key ? -1 : 1)), ix = new Map(N.map((n, i) => [n.key, i]));
  const old = new Map(KA.N.map(p => [p.n.key, p]));
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - .5;
  KA.N = N.map(n => ({ n, r: 2.2 + Math.sqrt(Math.min(n.deg, 420)) * .85, x: 0, y: 0, vx: 0, vy: 0, c: kColor(n, true), s: KT[n.t][2] }));
  KA.E = g.edges.map(e => ({ e, a: ix.get(e.a.key), b: ix.get(e.b.key), w: KALD[e.k] ?? 1 }));
  // Start: de store i en spiral, de andre ved siden av den største de er koblet til
  KA.N.forEach((p, i) => {
    const o = old.get(p.n.key); if (o) { p.x = o.x; p.y = o.y; return; }
    let best = -1; for (const e of g.adj.get(p.n.key)) { const j = ix.get(e.a === p.n ? e.b.key : e.a.key); if (j < i && (best < 0 || j > best) && (KALD[e.k] ?? 1) >= .25) best = j; }
    if (best >= 0) { const q = KA.N[best]; p.x = q.x + rnd() * 160; p.y = q.y + rnd() * 160; } else { const a = i * 2.4, R = 60 * Math.sqrt(i + 1); p.x = Math.cos(a) * R; p.y = Math.sin(a) * R; }
  });
  // Øyer: små grupper uten forbindelse til resten. De tones ned, og kartet åpner på hovedgruppen
  { const U = KA.N.map((_, i) => i), rot = i => { while (U[i] !== i) i = U[i] = U[U[i]]; return i; }, cn = new Map(); for (const { a, b, w } of KA.E) if (w) U[rot(a)] = rot(b); KA.N.forEach((_, i) => cn.set(rot(i), (cn.get(rot(i)) || 0) + 1)); const mest = Math.max(...cn.values()); KA.N.forEach((p, i) => { p.oy = cn.get(rot(i)) < mest; }); }
  KA.g = g; KA.t = old.size ? 50 : 0; KA.F = null; KA.moved = false; KA.hov = null;
}
/** Ett steg: koblinger trekker sammen, prikker som ligger tett dytter hverandre bort. Tallene ligger i faste tabeller, så det går fort også på mobil. */
function kaStep(al) {
  const N = KA.N, n = N.length, C = 46, HM = 16383; let F = KA.F;
  if (!F || F.n !== N) { const f = () => new Float64Array(n); F = KA.F = { n: N, x: f(), y: f(), vx: f(), vy: f(), r: f(), d: f(), nx: new Int32Array(n), cx: new Int32Array(n), cy: new Int32Array(n), h: new Int32Array(HM + 1), E: KA.E.filter(e => e.w) }; N.forEach((p, i) => { F.x[i] = p.x; F.y[i] = p.y; F.r[i] = p.r; F.d[i] = p.n.deg; }); }
  const { x, y, vx, vy, r, d, nx, cx, cy, h } = F, big = Math.min(n, 170);
  for (const { a, b, w } of F.E) {
    const dx = x[b] - x[a] || .01, dy = y[b] - y[a] || .01, l = Math.sqrt(dx * dx + dy * dy), m = Math.min(d[a], d[b]), len = 26 + r[a] + r[b] + Math.min(60, Math.sqrt(m) * 9);
    const f = (l - len) / l * al * w / Math.min(6, Math.max(1, m)), t = d[a] / (d[a] + d[b]);
    vx[a] += dx * f * (1 - t); vy[a] += dy * f * (1 - t); vx[b] -= dx * f * t; vy[b] -= dy * f * t;
  }
  h.fill(-1);
  for (let i = 0; i < n; i++) { cx[i] = Math.floor(x[i] / C); cy[i] = Math.floor(y[i] / C); }
  const key = (a, b) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & HM;
  for (let i = 0; i < n; i++) {
    // Bare naboer som allerede er lagt inn, så hvert par regnes én gang
    for (let gx = cx[i] - 1; gx <= cx[i] + 1; gx++) for (let gy = cy[i] - 1; gy <= cy[i] + 1; gy++) for (let q = h[key(gx, gy)]; q >= 0; q = nx[q]) {
      if (cx[q] !== gx || cy[q] !== gy) continue;
      let dx = x[q] - x[i], dy = y[q] - y[i]; const m = r[i] + r[q] + 13; if (dx > m || dx < -m || dy > m || dy < -m) continue; if (!dx && !dy) { dx = .1; dy = i % 2 ? .1 : -.1; }
      const l = Math.sqrt(dx * dx + dy * dy); if (l < m) { const f = (m - l) / l * .42, t = r[i] / (r[i] + r[q]); x[i] -= dx * f * (1 - t); y[i] -= dy * f * (1 - t); x[q] += dx * f * t; y[q] += dy * f * t; }
    }
    const k = key(cx[i], cy[i]); nx[i] = h[k]; h[k] = i;
  }
  for (let i = 0; i < big; i++) for (let j = i + 1; j < big; j++) { const dx = x[j] - x[i] || .1, dy = y[j] - y[i] || .1, f = al * .68 * r[i] * r[j] / (dx * dx + dy * dy + 400); vx[i] -= dx * f; vy[i] -= dy * f; vx[j] += dx * f; vy[j] += dy * f; }
  for (let i = 0; i < n; i++) { vx[i] -= x[i] * .006 * al; vy[i] -= y[i] * .008 * al; const v = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), m = v > 40 ? 40 / v : 1; x[i] += vx[i] * m; y[i] += vy[i] * m; vx[i] *= .62; vy[i] *= .62; N[i].x = x[i]; N[i].y = y[i]; }
}
const kaShown = p => !KA.off.has(p.n.t);
function kaFit() {
  const c = $('kaC'); if (!c || !KA.N.length) return; const alle = KA.N.filter(kaShown), H = alle.filter(p => !p.oy), L = H.length > 20 ? H : alle, q = (v, t) => v[Math.floor((v.length - 1) * t)];
  const X = L.map(p => p.x).sort((a, b) => a - b), Y = L.map(p => p.y).sort((a, b) => a - b); if (!X.length) return;
  const x0 = q(X, .015), x1 = q(X, .985), y0 = q(Y, .015), y1 = q(Y, .985);
  KA.k = KA.k0 = Math.min(c.clientWidth / (x1 - x0 + 160), c.clientHeight / (y1 - y0 + 120), 1.6); KA.x = c.clientWidth / 2 - (x0 + x1) / 2 * KA.k; KA.y = c.clientHeight / 2 - (y0 + y1) / 2 * KA.k;
}
/** Navnet i kartet: uten AS, og med forkortelsen når det offisielle navnet er langt («Norad»). */
function kaNavn(n) { n = n.replace(/ (ASA|AS)$/, ''); return n.length > 40 && /\(([\p{L}-]{3,12})\)$/u.exec(n)?.[1] || cut(n, 40).replace(/ og …$/, ' …'); }
function kaDraw() {
  const c = $('kaC'); if (!c) return; const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (!W) return; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const x = c.getContext('2d'), k = KA.k, sx = p => p.x * k + KA.x, sy = p => p.y * k + KA.y; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  const sel = KA.sel || KA.hov, near = new Set(sel ? [sel] : []); if (sel) for (const e of KA.g.adj.get(sel) || []) near.add(e.a.key === sel ? e.b.key : e.a.key);
  const out = (a, b) => (a.x < b.x ? sx(b) < 0 || sx(a) > W : sx(a) < 0 || sx(b) > W) || (a.y < b.y ? sy(b) < 0 || sy(a) > H : sy(a) < 0 || sy(b) > H);
  x.lineWidth = Math.min(1, .45 + k * .35); x.strokeStyle = sel ? 'rgba(150,168,190,.07)' : 'rgba(150,168,190,.3)'; x.beginPath();
  for (const { e, a, b, w } of KA.E) { const p = KA.N[a], q = KA.N[b]; if (!w || !kaShown(p) || !kaShown(q) || out(p, q) ) continue; x.moveTo(sx(p), sy(p)); x.lineTo(sx(q), sy(q)); }
  x.stroke();
  if (sel) { x.lineWidth = 1.3; x.strokeStyle = 'rgba(245,212,67,.6)'; x.beginPath(); for (const { e, a, b } of KA.E) if (e.a.key === sel || e.b.key === sel) { const p = KA.N[a], q = KA.N[b]; if (!kaShown(p) || !kaShown(q)) continue; x.moveTo(sx(p), sy(p)); x.lineTo(sx(q), sy(q)); } x.stroke(); }
  const vis = KA.N.filter(p => kaShown(p) && sx(p) > -20 && sx(p) < W + 20 && sy(p) > -20 && sy(p) < H + 20);
  for (const p of vis) { const r = Math.max(1.3, p.r * Math.pow(k, .8)), X = sx(p), Y = sy(p); x.globalAlpha = sel && !near.has(p.n.key) ? .18 : p.oy && k < 2 * KA.k0 ? .4 : 1; x.fillStyle = p.c; x.beginPath();
    if (p.s === 'o') x.rect(X - r * .85, Y - r * .85, r * 1.7, r * 1.7); else if (p.s === 'd') { x.moveTo(X, Y - r * 1.2); x.lineTo(X + r * 1.2, Y); x.lineTo(X, Y + r * 1.2); x.lineTo(X - r * 1.2, Y); } else x.arc(X, Y, r, 0, 7); x.fill(); }
  // Navnene: størst først, og bare der det er plass, så de aldri ligger oppå hverandre
  const cw = 6, ch = 7, gw = Math.ceil(W / cw), gh = Math.ceil(H / ch), occ = new Uint8Array(gw * gh); let n = 0;
  // Få navn når du ser hele kartet, flere jo nærmere du går
  const inn = k / (KA.k0 || k), maks = sel ? 420 : Math.min(420, Math.round(W * H / 15000 * Math.max(1, inn) ** 1.6));
  const L = sel ? [...vis.filter(p => p.n.key === sel), ...vis.filter(p => near.has(p.n.key) && p.n.key !== sel)] : inn < 2 ? vis.filter(p => !p.oy) : vis;
  x.textBaseline = 'middle'; x.lineJoin = 'round'; x.globalAlpha = 1;
  for (const p of L) { if (n >= maks) break; const r = Math.max(1.3, p.r * Math.pow(k, .8)), me = p.n.key === sel, fs = me ? 16 : Math.max(11.5, Math.min(17, 9 + r * .55)), t = p.n.t === 'parti' ? short(p.n.parti) : kaNavn(p.n.navn), w = t.length * fs * .53 + 4, hø = sx(p) + r + 4, vs = hø + w > W, X = vs ? sx(p) - r - 4 - w : hø, Y = sy(p); // ved høyre kant står navnet til venstre
    const a0 = Math.floor((vs ? X : X - r - 4) / cw), a1 = Math.floor((X + w + (vs ? r + 4 : 0)) / cw), b0 = Math.floor((Y - fs * .55) / ch), b1 = Math.floor((Y + fs * .55) / ch); if (a0 < 0 || b0 < 0 || (a1 >= gw && !vs) || b1 >= gh) continue;
    let free = true; if (!me) for (let b = b0; b <= b1 && free; b++) for (let a = a0; a <= Math.min(gw - 1, a1); a++) if (occ[b * gw + a]) { free = false; break; } if (!free) continue;
    for (let b = b0; b <= b1; b++) occ.fill(1, b * gw + a0, b * gw + Math.min(gw - 1, a1) + 1);
    x.font = `${me || r > 9 ? 650 : 450} ${fs}px "Schibsted Grotesk",system-ui,sans-serif`; x.lineWidth = 3.5; x.strokeStyle = 'rgba(14,20,28,.88)'; x.strokeText(t, X, Y); x.fillStyle = me ? '#f5d443' : r > 6 || sel ? '#efeae0' : '#c9cdd0'; x.fillText(t, X, Y); n++; }
}
const kaTegn = () => { cancelAnimationFrame(KA.raf || 0); KA.raf = requestAnimationFrame(kaDraw); };
const KATOT = 200;
function kaLoop(id) {
  if (id !== KA.run || !$('kaC')) return; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, t0 = performance.now();
  while (KA.t < KATOT && performance.now() - t0 < 22) { kaStep(Math.max(.03, Math.pow(1 - KA.t / KATOT, 1.4))); KA.t++; }
  if (!KA.moved) kaFit(); if (!calm || KA.t >= KATOT) kaDraw();
  if (KA.t < KATOT) requestAnimationFrame(() => kaLoop(id));
}
function kaHtml(g) {
  const cnt = {}; for (const n of g.nodes.values()) if (n.deg) cnt[n.t] = (cnt[n.t] || 0) + 1;
  // De største gruppene først. Resten kommer fram når du ber om det
  const forst = ['pol', 'makt', 'ins', 'dom', 'sel', 'stat'].filter(t => cnt[t]), T = KA.alleGr || [...KA.off].some(t => !forst.includes(t)) ? [...forst, ...Object.keys(KT).filter(t => cnt[t] && !forst.includes(t))] : forst, rest = Object.keys(KT).filter(t => cnt[t]).length - T.length;
  return `<div class="kal" role="group" aria-label="Vis eller skjul grupper">${T.map(t => `<button type="button" data-kat="${t}" aria-pressed="${!KA.off.has(t)}"><i class="sh ${KT[t][2]}" style="--c:${KTD[t]}" aria-hidden="true"></i>${esc(KT[t][0])} <span>${nf(cnt[t])}</span></button>`).join('')}${rest ? `<button type="button" class="linkbtn" data-kagr>${rest} grupper til</button>` : ''}</div>
  <div class="kaw"><canvas id="kaC" tabindex="0" role="img" aria-label="Kart over alle ${nf(KA.N.length)} navn og hvordan de er koblet. Søk på et navn over kartet for å lese koblingene som tekst."></canvas>
    <div class="kaz"><button type="button" data-kaz="1.5" aria-label="Zoom inn">+</button><button type="button" data-kaz="0.667" aria-label="Zoom ut">−</button><button type="button" data-kaz="0" aria-label="Vis hele kartet">Alt</button></div>
    <div class="kai" id="kaI" aria-live="polite"></div></div>
  <p class="meta">Trykk på en prikk for å se hvem den henger sammen med. Dra for å flytte, zoom for å få fram flere navn. Politikere og partier har partiets farge.</p>`;
}
function kaInfo() {
  const el = $('kaI'), n = KA.sel && KA.g.nodes.get(KA.sel); if (!el) return;
  el.innerHTML = n ? `<b>${esc(n.navn)}</b><p>${esc([n.t === 'pol' && n.parti ? `${n.rolle || 'Politiker'}, ${pname(n.parti)}` : KT[n.t][3], kSay(KA.g, n, 3)].filter(Boolean).join('. '))}</p><p class="kact"><a class="btn" href="#kart-${esc(n.key)}">Se ${pl(n.deg, 'kobling', 'koblinger')}</a><button type="button" class="linkbtn" data-kaz="x">Lukk</button></p>` : '';
}
function kaStart(g) {
  kaPrep(g); const c = $('kaC'); kaInfo(); kaFit(); const id = ++KA.run; requestAnimationFrame(() => kaLoop(id));
  const P = new Map(); let start = null, dist = 0;
  const zoom = (f, X, Y) => { const k = Math.max(.04, Math.min(6, KA.k * f)); KA.x = X - (X - KA.x) * k / KA.k; KA.y = Y - (Y - KA.y) * k / KA.k; KA.k = k; KA.moved = true; kaTegn(); };
  KA.zoom = zoom;
  const at = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const hit = ([X, Y], lim) => { let b = null, bd = lim; for (const p of KA.N) { if (!kaShown(p)) continue; const d = Math.hypot(p.x * KA.k + KA.x - X, p.y * KA.k + KA.y - Y) - Math.max(1.3, p.r * Math.pow(KA.k, .8)); if (d < bd) { bd = d; b = p; } } return b; };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); start = P.size === 1 ? at(e) : null; if (P.size === 2) { const [a, b] = [...P.values()]; dist = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  c.addEventListener('pointermove', e => {
    const q = at(e), o = P.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') { const h = hit(q, 5)?.n.key || null; if (h !== KA.hov) { KA.hov = h; c.style.cursor = h ? 'pointer' : 'grab'; if (!KA.sel) kaTegn(); } } return; }
    P.set(e.pointerId, q); if (P.size === 1) { if (start && Math.hypot(q[0] - start[0], q[1] - start[1]) < 6) return; start = null; KA.x += q[0] - o[0]; KA.y += q[1] - o[1]; KA.moved = true; kaTegn(); }
    else { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist) zoom(d / dist, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); dist = d; }
  });
  const up = e => { P.delete(e.pointerId); dist = 0; if (start && e.type === 'pointerup') { const h = hit(start, e.pointerType === 'touch' ? 20 : 10); KA.sel = h ? h.n.key : null; kaInfo(); kaTegn(); } start = null; };
  c.addEventListener('pointerleave', () => { if (KA.hov) { KA.hov = null; kaTegn(); } });
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('dblclick', e => zoom(1.8, ...at(e)));
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .006), ...at(e)); }, { passive: false });
  c.addEventListener('keydown', e => { const m = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (m) { KA.x += m[0]; KA.y += m[1]; KA.moved = true; kaTegn(); } else if (e.key === '+' || e.key === '-') zoom(e.key === '+' ? 1.4 : .7, c.clientWidth / 2, c.clientHeight / 2); else if (e.key === 'Escape') { KA.sel = null; kaInfo(); kaTegn(); } else return; e.preventDefault(); });
  document.fonts?.ready.then(kaTegn);
}
/** Knappene rundt kartet: grupper av og på, zoom og lukk. */
function kaClick(e) {
  if (e.target.closest('[data-kagr]')) { KA.alleGr = true; const n = document.createElement('div'); n.innerHTML = kaHtml(KA.g); const k = document.querySelector('.kal'); k.replaceWith(n.firstElementChild); document.querySelectorAll('.kal button')[6]?.focus(); return true; }
  const t = e.target.closest('[data-kat]'), z = e.target.closest('[data-kaz]'), c = $('kaC');
  if (t) { const k = t.dataset.kat; KA.off.has(k) ? KA.off.delete(k) : KA.off.add(k); t.setAttribute('aria-pressed', String(!KA.off.has(k))); kaTegn(); return true; }
  if (z && c) { const v = z.dataset.kaz; if (v === 'x') { KA.sel = null; kaInfo(); kaTegn(); } else if (v === '0') { KA.moved = false; kaFit(); kaTegn(); } else KA.zoom(+v, c.clientWidth / 2, c.clientHeight / 2); return true; }
  return false;
}
/** Vis ett navn i hele kartet: midt i bildet, med koblingene uthevet. */
function kaGoto(key) { const p = KA.N.find(p => p.n.key === key), c = $('kaC'); KA.sel = key; if (!p || !c) return; KA.off.delete(p.n.t); KA.t = KATOT; KA.k = Math.max(KA.k, .9); KA.x = c.clientWidth / 2 - p.x * KA.k; KA.y = c.clientHeight / 2 - p.y * KA.k; KA.moved = true; kaInfo(); kaTegn(); }

/* ---------- kartet på skjermen ----------
   Ingen prikksky: oversikten er tre spalter (mennesker, selskaper, institusjoner), og et valgt navn får koblingene sine
   samlet i grupper som åpnes når du trykker. Alt er vanlige knapper i vanlig flyt, så navn aldri kan havne oppå hverandre;
   strekene tegnes bak etterpå. */
const KS = { focus: null, path: null, paths: [], grp: null, open: null, row: null, more: 0, trail: [], tq: '', tall: false, alt: true };
const KPERS = t => KT[t][2] === 'p';
/** Gruppene i oversikten: [navn, side, hva slags prikk eller kobling som hører til]. */
const KOV = {
  pol: ['Politikere', 'l', (o, e) => o.t === 'pol' && e.k !== 'svingdor'],
  led: ['Ledere og styrer', 'l', o => o.t === 'ins' || o.t === 'makt'],
  rik: ['Store private eiere', 'l', o => o.t === 'rik'],
  dom: ['Dommere', 'l', o => o.t === 'dom'],
  sving: ['Svingdøra', 'l', (o, e) => e.k === 'svingdor'],
  stat: ['Staten', 'r', (o, e) => e.k === 'stat'],
  ftf: ['Folketrygdfondet', 'r', (o, e) => e.k === 'ftf'],
  eier: ['Fond og store eiere', 'r', (o, e) => o.t === 'eier' && e.k !== 'medie'],
  parti: ['Partier de har gitt penger', 'r', (o, e) => e.k === 'bidrag'],
  medie: ['Medier de eier', 'r', (o, e, n) => e.k === 'medie' && e.a === n],
};
/** Hvor mange i hver gruppe et selskap er koblet til. Regnes ut én gang per graf. */
function kOverview(g) {
  if (g.ov) return g.ov;
  const per = new Map(), tot = {};
  for (const n of g.nodes.values()) {
    if (!['sel', 'eier', 'medie'].includes(n.t)) continue;
    const c = {};
    for (const e of g.adj.get(n.key)) { const o = e.a === n ? e.b : e.a; for (const [k, [, , test]] of Object.entries(KOV)) if (test(o, e, n)) { (c[k] ||= new Set()).add(o.key); (tot[k] ||= new Set()).add(o.key); break; } }
    if (Object.keys(c).length) per.set(n.key, c);
  }
  return (g.ov = { per, tot });
}
/** Selskapene i midten: der flest tråder møtes, eller de med flest koblinger til gruppen som er valgt. */
function kOvRows(g, grp, n) {
  const { per } = kOverview(g);
  if (!grp) return strongest(g, n);
  return [...per].filter(([, c]) => c[grp]).map(([k, c]) => [g.nodes.get(k), c[grp].size]).filter(([x]) => grp === 'medie' || x.t === 'sel').sort((a, b) => b[1] - a[1] || kScore(b[0]) - kScore(a[0])).slice(0, n).map(([x]) => x);
}
const kMark = n => `<i class="sh ${KT[n.t][2]}"${n.t === 'pol' || n.t === 'parti' ? ` style="--c:${kColor(n, true)}"` : ''} aria-hidden="true"></i>`;
/** Hva gruppen er for selskapet: tallet i oversikten, eller prosenten når det bare er én. */
function kOvNote(g, n, grp) {
  const s = kOverview(g).per.get(n.key)?.[grp]; if (!s) return '';
  if (s.size === 1) { const o = [...s][0], e = g.adj.get(n.key).find(e => (e.a.key === o || e.b.key === o) && KOV[grp][2](e.a === n ? e.b : e.a, e, n)); if (grp === 'stat' || grp === 'ftf') return kShort(e); }
  return nf(s.size);
}
/** Oversikten. link = true på forsiden: navnene er lenker og gruppene er tekst. */
function kOvHtml(g, { grp = null, n = 12, link = false } = {}) {
  const rows = kOvRows(g, grp, n), { per, tot } = kOverview(g);
  const col = side => Object.entries(KOV).filter(([k, v]) => v[1] === side && tot[k]?.size && (!link || rows.some(x => per.get(x.key)?.[k]))).map(([k, [l]]) => { const one = k === 'stat' || k === 'ftf', t = `<span class="kgl">${esc(l)}</span><span class="kgn" data-n="${one ? '' : nf(tot[k].size)}">${one ? '' : nf(tot[k].size)}</span>`;
    return link ? `<div class="kgb" data-g="${k}">${t}</div>` : `<button type="button" class="kgb" data-g="${k}" aria-pressed="${k === grp}">${t}</button>`; }).join('');
  const mid = rows.map(x => { const at = link ? `href="#kart-${esc(x.key)}"` : `type="button" data-kf="${esc(x.key)}"`, tag = link ? 'a' : 'button';
    return `<${tag} ${at} class="kco" data-c="${esc(x.key)}"><span>${esc(x.navn.replace(/ (ASA|AS)$/, ''))}<em>${esc(kSay(g, x, 2))}</em></span>${grp ? `<small>${kOvNote(g, x, grp)}</small>` : ''}</${tag}>`; }).join('');
  return `<div class="km ov${grp ? ' sel' : ''}"><svg class="kln" aria-hidden="true"></svg><div class="kcol l">${col('l')}</div><div class="kcol m">${mid}</div><div class="kcol r">${col('r')}</div></div>`;
}
/** Strekene i oversikten, tegnet etter at nettleseren har plassert knappene. */
function kOvLines(box, g, grp) {
  const km = box.querySelector('.km.ov'), svg = km?.querySelector('svg'); if (!svg || !svg.getClientRects().length) return;
  const R = km.getBoundingClientRect(), { per } = kOverview(g), out = [];
  svg.setAttribute('viewBox', `0 0 ${R.width} ${R.height}`);
  const gs = [...km.querySelectorAll('.kgb')].map(b => [b.dataset.g, b.getBoundingClientRect(), KOV[b.dataset.g][1]]);
  for (const c of km.querySelectorAll('.kco')) {
    const r = c.getBoundingClientRect(), y2 = r.top + r.height / 2 - R.top, cnt = per.get(c.dataset.c) || {};
    for (const [k, b, side] of gs) { const s = cnt[k]; if (!s) continue;
      const x1 = side === 'l' ? b.right - R.left + 8 : b.left - R.left - 8, x2 = side === 'l' ? r.left - R.left - 6 : r.right - R.left + 6, y1 = b.top + b.height / 2 - R.top, mx = (x1 + x2) / 2;
      out.push(`<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}C${mx.toFixed(1)} ${y1.toFixed(1)} ${mx.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke-width="${Math.min(5, 1 + Math.log2(s.size) * 0.55).toFixed(1)}" data-c="${esc(c.dataset.c)}" data-g="${k}"${grp === k ? ' class="on"' : ''}/>`); }
  }
  svg.innerHTML = out.join('');
}
/** Hold over et selskap eller en gruppe: strekene lyser opp, og gruppene viser tallene for akkurat det selskapet. */
function kOvHover(km, el) {
  const g = kartGraph(), c = el?.dataset.c, k = el?.dataset.g;
  km.classList.toggle('hot', !!el);
  for (const p of km.querySelectorAll('path')) p.classList.toggle('hi', !!el && (c ? p.dataset.c === c : p.dataset.g === k));
  for (const b of km.querySelectorAll('.kgb')) { const t = b.querySelector('.kgn'), v = c ? kOvNote(g, g.nodes.get(c), b.dataset.g) : t.dataset.n; t.textContent = v; b.classList.toggle('off', !!c && !v); }
  for (const x of km.querySelectorAll('.kco')) x.classList.toggle('off', !!k && !kOverview(g).per.get(x.dataset.c)?.[k]);
}

/** Overskriften på en gruppe koblinger: [sett fra den koblingen går ut fra, sett fra den andre siden]. */
const KGT = {
  rolle: ['Har rolle i', 'Politikere med rolle'], leder: ['Leder eller styremedlem i', 'Ledelse og styre'], aksje: ['Har handlet aksjer i', 'Politikere som har handlet aksjen'],
  eide: ['Eide aksjer i', 'Eide aksjer her'], oppgitt: ['Har oppgitt i registeret', 'Oppgitt av politikere'], innside: ['Har handlet som innsider i', 'Innsidere som har handlet'],
  stat: ['Staten eier', 'Statlig eier'], forvalter: ['Forvalter statens andel i', 'Forvaltes av'], statsrad: ['Leder', 'Statsråd'], ftf: ['Fondet eier', 'Folketrygdfondet'],
  flagg: ['Stor eier i', 'Store eiere'], short: ['Har shortet', 'Shortet av'], dommer: ['Aksjer og verv i', 'Dommere med aksjer eller verv'], bidrag: ['Ga penger til', 'Ga penger til partiet'],
  parti: ['Parti', 'Representanter og statsråder'], komite: ['Komité', 'Medlemmer'], medie: ['Eier', 'Eiere'], stotte: ['Ga pressestøtte til', 'Pressestøtte'], svingdor: ['Gikk til', 'Kom fra politikken'], domstol: ['Dømmer i', 'Dommere'], havbruk: ['Tillatelser fra', 'Har havbrukstillatelse'], horing: ['Har deltatt i høringer i', 'Har deltatt i høringer'], olje: ['Eier andel i', 'Eiere'], tilsk: ['Ga tilskudd til', 'Fikk tilskudd fra'], mote: ['Har møtt', 'Har møtt statsråd'], pstyre: ['Sitter i styret i', 'Partiets styre'], etat: ['Leder', 'Leder'], under: ['Etater under departementet', 'Ligger under'], kontrakt: ['Har gitt kontrakter til', 'Har fått kontrakter fra'], bistand: ['Bruker bistand i', 'Bruker norsk bistand her'], bigiv: ['Har gitt bistandspenger til', 'Har fått bistandspenger fra'],
};
/** Koblingene til en node, samlet i grupper: personer til venstre, resten til høyre. De viktigste først. */
function kGroups(g, n) {
  const m = new Map();
  for (const e of g.adj.get(n.key) || []) { const out = e.a === n, o = out ? e.b : e.a, k = `${e.k}-${out ? 'u' : 'i'}-${KPERS(o.t) ? 'l' : 'r'}`; if (!m.has(k)) m.set(k, { id: k, k: e.k, l: e.k === 'eide' && !out && !KPERS(o.t) ? 'Selskaper som eide aksjer' : KGT[e.k]?.[out ? 0 : 1] || KE[e.k][0], side: KPERS(o.t) ? 'l' : 'r', rows: [] }); m.get(k).rows.push([o, e]); }
  const order = Object.keys(KE);
  for (const x of m.values()) x.rows.sort((a, b) => b[1].w - a[1].w || (b[1].ant || 0) - (a[1].ant || 0) || (b[1].d || '').localeCompare(a[1].d || '') || a[0].navn.localeCompare(b[0].navn, 'nb'));
  return [...m.values()].sort((a, b) => KWEAK.has(a.k) - KWEAK.has(b.k) || order.indexOf(a.k) - order.indexOf(b.k));
}
/** Én kobling: navn og tall. Trykk gir hele setningen, hvorfor den betyr noe og kilden. */
function kRowHtml(o, e) {
  const id = o.key + '|' + e.k, on = KS.row === id, sub = kShort(e);
  return `<li${on ? ' class="on"' : ''}><button type="button" class="krow" data-krow="${esc(id)}" aria-expanded="${on}">${kMark(o)}<span class="knm">${esc(o.navn)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${on ? `<div class="kdet"><p>${kSentence(e, x => esc(x.navn), true)}</p><p class="meta">${esc(KWHY[e.k] || '')}</p><p class="meta">Kilde: ${esc(KE[e.k][3])}${e.d ? ', ' + sdate(e.d) : ''}</p><p class="kgo"><button type="button" class="linkbtn" data-kf="${esc(o.key)}">Se koblingene til ${esc(o.navn)}</button>${o.href ? `<a href="${hashLink(o.href)}">Åpne siden</a>` : ''}</p></div>` : ''}</li>`;
}
function kFocusHtml(g, n) {
  const G = kGroups(g, n), few = 3, step = 10, ene = G.length === 1; // er det bare én gruppe, står den åpen
  const grp = x => { const small = x.rows.length <= few || ene, on = small || KS.open === x.id, lim = step + (KS.open === x.id || ene ? KS.more : 0);
    return `<section class="kg${on ? ' on' : ''}" data-g="${x.id}">${small ? `<h3 class="kgt">${esc(x.l)}${x.rows.length > few ? ` <span class="meta">${nf(x.rows.length)}</span>` : ''}</h3>` : `<h3><button type="button" class="kgt" data-kgrp="${x.id}" aria-expanded="${on}"><span>${esc(x.l)}</span><b>${nf(x.rows.length)}</b></button></h3>`}${on ? `<ul>${x.rows.slice(0, lim).map(([o, e]) => kRowHtml(o, e)).join('')}</ul>${x.rows.length > lim ? `<button type="button" class="linkbtn" data-kmer>Vis ${Math.min(step * 2, x.rows.length - lim)} til</button>` : ''}` : ''}</section>`; };
  const L = G.filter(x => x.side === 'l'), R = G.filter(x => x.side === 'r'), tags = kTags(g, n);
  return `<div class="km fo${L.length ? '' : ' nol'}${R.length ? '' : ' nor'}"><svg class="kln" aria-hidden="true"></svg>
  <div class="kcol l">${L.map(grp).join('')}</div>
  <div class="kcol m"><div class="kme"><span class="meta">${esc(n.t === 'pol' && n.parti ? `${n.rolle || 'Politiker'}, ${pname(n.parti)}` : n.t !== 'sel' && n.rolle ? n.rolle : KT[n.t][3])}</span><h2>${esc(n.navn)}</h2>${tags.length ? `<p>${esc(kSay(g, n, 3))}.</p>` : ''}
    <p class="kact">${n.href ? `<a class="btn" href="${hashLink(n.href)}">Åpne siden</a>` : ''}<a href="#rapport-${esc(n.key)}">Lag rapport</a><button type="button" class="linkbtn" data-kall="${esc(n.key)}">Vis i hele kartet</button></p></div></div>
  <div class="kcol r">${R.map(grp).join('')}</div></div>`;
}
function kFoLines(box) {
  const km = box.querySelector('.km.fo'), svg = km?.querySelector('svg'), me = km?.querySelector('.kme'); if (!svg || !svg.getClientRects().length) return;
  const R = km.getBoundingClientRect(), M = me.getBoundingClientRect(), y1 = Math.min(M.top + M.height / 2, M.top + 90) - R.top;
  svg.setAttribute('viewBox', `0 0 ${R.width} ${R.height}`);
  svg.innerHTML = [...km.querySelectorAll('.kg')].map(s => { const left = !!s.closest('.l'), b = s.querySelector('.kgt').getBoundingClientRect(), y2 = b.top + b.height / 2 - R.top, x1 = (left ? M.left : M.right) - R.left, x2 = left ? b.right - R.left + 6 : b.left - R.left - 6, mx = (x1 + x2) / 2;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}C${mx.toFixed(1)} ${y1.toFixed(1)} ${mx.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" data-g="${s.dataset.g}"${KS.open === s.dataset.g ? ' class="on"' : ''}/>`; }).join('');
}
function kPathHtml(g) {
  const [a, b] = KS.path.map(k => g.nodes.get(k)), P = KS.paths = kPaths(g, a.key, b.key).sort((x, y) => x.edges.some(e => KWEAK.has(e.k)) - y.edges.some(e => KWEAK.has(e.k)) || x.edges.length - y.edges.length);
  const nd = n => `<button type="button" class="kpn" data-kf="${esc(n.key)}">${kMark(n)}<span>${esc(n.navn)}</span></button>`;
  return `<div class="kvhead"><h2>Fra ${esc(a.navn)} til ${esc(b.navn)}</h2><p class="meta">${P.length ? `${P.length === 1 ? 'Én vei' : P.length + ' ulike veier'} gjennom registrene. En vei betyr ikke at de kjenner hverandre.` : 'Fant ingen vei mellom dem i registrene vi følger.'}</p></div>
  ${P.length ? `<div class="kps">${P.map((p, i) => { const [s, why] = kStrength(p); return `<section class="kp1"><h3>Vei ${i + 1}<span class="meta">${esc(s)}: ${esc(why)}</span></h3><ol>${p.edges.map((e, j) => `<li>${nd(p.nodes[j])}<p>${kSentence(e, x => esc(x.navn), true)}<span class="meta">${esc(KE[e.k][3])}${e.d ? ', ' + sdate(e.d) : ''}</span></p></li>`).join('')}<li>${nd(p.nodes.at(-1))}</li></ol><button type="button" class="linkbtn" data-kcite-path="${i}">Kopier med kilder</button></section>`; }).join('')}</div>` : ''}`;
}
function kartView(focus) {
  try { kartView0(focus); } catch (e) { console.error('[Maktkartet]', e); $('v-kart').innerHTML = '<h1>Kartet</h1><p class="empty">Kartet kunne ikke tegnes. Prøv å laste siden på nytt.</p>'; }
}
/** Finn en node fra et navn skrevet i et søkefelt (eksakt treff først, så det med flest koblinger). */
function kFind(q) {
  const g = kartGraph(), s = String(q || '').trim().toLowerCase(); if (!s) return null;
  const all = [...g.nodes.values()];
  return all.find(n => n.navn.toLowerCase() === s) || all.filter(n => n.navn.toLowerCase().includes(s)).sort((a, b) => b.deg - a.deg)[0] || null;
}
/** Navneforslag til søkefelt som slår opp i kartet: alle navn er med, og listen filtreres mens du skriver. */
function kNames(q = '') {
  const g = kartGraph(); let dl = $('kartNames');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'kartNames'; document.body.append(dl); document.addEventListener('input', e => { if (e.target.getAttribute?.('list') === 'kartNames') kNames(e.target.value); }); }
  const w = q.trim().toLowerCase(), L = (g.byDeg ||= [...g.nodes.values()].filter(n => n.deg).sort((a, b) => b.deg - a.deg)), hit = [];
  for (const n of L) { const s = n.navn.toLowerCase(); if (!w || s.startsWith(w) || s.includes(' ' + w)) { hit.push(n); if (hit.length >= 40) break; } }
  dl.innerHTML = hit.map(n => `<option value="${esc(n.navn)}">${esc(KT[n.t][3])}</option>`).join('');
}
function kartView0(focus) {
  const v = $('v-kart'), g = kartGraph(), was = KS.focus;
  KS.path = null; KS.focus = null;
  if (focus?.includes('~')) { const p = focus.split('~'); if (p.every(k => g.nodes.has(k))) KS.path = p; } else if (focus && g.nodes.has(focus)) KS.focus = focus;
  if (KS.focus !== was) { KS.open = KS.row = null; KS.more = 0; KS.tq = ''; KS.tall = false; }
  // Sporet tilbake: navnene du har gått gjennom siden oversikten
  if (KS.focus) { const i = KS.trail.indexOf(KS.focus); KS.trail = i >= 0 ? KS.trail.slice(0, i + 1) : [...KS.trail, KS.focus].slice(-5); } else KS.trail = [];
  if ((!JUD && !judP) || (!PV && !pvP && D.paavInfo) || (!STO && !stoP && D.stotteInfo) || (!KON && !konP && D.kontraktInfo) || (!BIS && !bisP && D.bistandInfo)) Promise.all([loadJudges(), loadPaav(), loadStotte(), loadKon(), loadBis()].map(p => Promise.resolve(p).catch(() => null))).then(() => { G = null; if (/^#kart-/.test(location.hash)) kartView(decodeURIComponent(location.hash).slice(6) || undefined); });
  if (!$('kartBox')) {
    v.innerHTML = `<h1>Hvem henger sammen med hvem?</h1>
    <form class="kfind" id="kartForm"><input id="kvA" type="search" list="kartNames" placeholder="Person, selskap eller parti" aria-label="Finn i kartet" autocomplete="off"><span id="kvBw" hidden><label for="kvB">til</label><input id="kvB" type="search" list="kartNames" placeholder="Et annet navn" autocomplete="off"></span><button type="submit" class="btn">Vis</button><button type="button" class="linkbtn" id="kvTo" aria-expanded="false" aria-controls="kvBw">Finn veien mellom to navn</button></form>
    <nav class="kcr" id="kartCr" aria-label="Sporet ditt i kartet"></nav>
    <div id="kartBox" aria-live="polite"></div>
    <details class="kd1" id="kartTab"><summary>Alle koblingene som tabell <span class="meta" id="kTn"></span></summary>
      <div class="row"><input id="kTq" type="search" placeholder="Filtrer" aria-label="Filtrer koblingene" autocomplete="off"><button type="button" class="linkbtn" id="kartCsv">Last ned hele kartet (CSV)</button></div>
      <div class="tw"><table class="list" id="kTable"><thead><tr><th>Kobling</th><th class="hide-s">Dato</th><th class="hide-s">Kilde</th></tr></thead><tbody></tbody></table></div><p id="kTmore"></p></details>
    <details class="kd1"><summary>Slik leser du kartet</summary><p>Hver strek er en opplysning i et offentlig register. Store prikker har mange koblinger. Trykk på en prikk, eller søk på et navn, for å lese koblingene som tekst.</p><p>● er en person, ■ et selskap eller en organisasjon, ◆ staten og offentlige organer, ◎ et parti eller en komité. Politikere har partiets farge.</p><p>En kobling betyr ikke at noe er galt. Det er lovlig å eie aksjer, sitte i styrer og gi penger til partier. Privatpersoner er bare med når de er store eiere eller har gitt et parti minst 100 000 kr.</p></details>`;
    kartWire();
  }
  kNames();
  kartRender();
}
function kartRender() {
  const g = kartGraph(), box = $('kartBox'); if (!box) return;
  const n = KS.focus && g.nodes.get(KS.focus);
  const act = document.activeElement, keep = act && box.contains(act) ? ['kgrp', 'krow', 'g'].map(k => act.dataset[k] && `[data-${k}="${CSS.escape(act.dataset[k])}"]`).find(Boolean) : null;
  const alt = !n && !KS.path && KS.alt;
  $('kartCr').innerHTML = n || KS.path ? [`<a href="#kart">Hele kartet</a>`, ...KS.trail.map((k, i) => i === KS.trail.length - 1 ? `<span aria-current="page">${esc(g.nodes.get(k)?.navn)}</span>` : `<a href="#kart-${esc(k)}">${esc(g.nodes.get(k)?.navn)}</a>`)].join('<span aria-hidden="true">/</span>') : alt ? `<span>${nf([...g.nodes.values()].filter(x => x.deg).length)} navn og ${nf(g.edges.length)} koblinger. <button type="button" class="linkbtn" data-kalt="0">Vis bare knutepunktene</button></span>` : `<span>${KS.grp ? `Selskapene med flest koblinger til: ${esc(KOV[KS.grp][0].toLowerCase())}. <button type="button" class="linkbtn" data-kgno>Vis alle grupper</button>` : 'De tolv selskapene der flest tråder møtes.'} <button type="button" class="linkbtn" data-kalt="1">Vis alle navn</button></span>`;
  if (alt) {
    // Aksjonærregisteret og dommerne må være lastet først, ellers mangler halve kartet
    if (KA.g === g && $('kaC')) return;
    box.innerHTML = '<p class="loading">Henter alle registrene …</p>';
    proGraph().then(g => { if (KS.focus || KS.path || !KS.alt || !$('kartBox') || $('v-kart').hidden) return; if (g !== kartGraph()) return kartRender(); kaPrep(g); const go = KA.go; KA.go = null; box.innerHTML = kaHtml(g); kaStart(g); if (go) { while (KA.t < KATOT) { kaStep(Math.max(.03, Math.pow(1 - KA.t / KATOT, 1.4))); KA.t++; } kaGoto(go); } const c = $('kartCr').querySelector('span'); if (c?.firstChild) c.firstChild.textContent = `${nf(KA.N.length)} navn og ${nf(g.edges.length)} koblinger. `; });
    document.title = 'Kartet – Maktkartet'; $('kartTab').hidden = true; return;
  }
  box.innerHTML = KS.path ? kPathHtml(g) : n ? kFocusHtml(g, n) : kOvHtml(g, { grp: KS.grp });
  kartLines(); if (keep) box.querySelector(keep)?.focus({ preventScroll: true });
  document.title = `${n ? n.navn + ' i kartet' : 'Kartet'} – Maktkartet`;
  $('kartTab').hidden = !n;
  if (n) kartTable();
}
function kartLines() { const box = $('kartBox'); if (!box) return; if (KS.focus) kFoLines(box); else if (!KS.path) kOvLines(box, kartGraph(), KS.grp); }
/** Tabellen: hver kobling til den valgte som en setning med dato og kilde. */
function kartTable() {
  const f = KS.focus, all = [...(kartGraph().adj.get(f) || [])].sort((a, b) => (KWEAK.has(a.k) - KWEAK.has(b.k)) || b.w - a.w || (b.d || '').localeCompare(a.d || ''));
  const q = KS.tq.trim().toLowerCase(), L = q ? all.filter(e => (e.a.navn + ' ' + e.b.navn + ' ' + e.label + ' ' + KE[e.k][0]).toLowerCase().includes(q)) : all, max = KS.tall ? 5000 : 50;
  $('kTable').tBodies[0].innerHTML = L.slice(0, max).map(e => `<tr><td>${kSentHtml(e, f)}</td><td class="d hide-s">${e.d ? sdate(e.d) : ''}</td><td class="hide-s meta">${esc(KE[e.k][3])}</td></tr>`).join('') || '<tr><td colspan="3" class="meta">Ingen koblinger.</td></tr>';
  $('kTn').textContent = nf(L.length);
  $('kTmore').innerHTML = L.length > max ? `<button type="button" class="linkbtn" id="kTall">Vis alle ${nf(L.length)}</button>` : '';
}
/** Teksten som kopieres: koblingene som setninger med kilde, og lenke tilbake. */
function kCiteText(title, edges) {
  const d = new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
  const lines = edges.map(e => `• ${kSentence(e)} (Kilde: ${KE[e.k][3]}${e.d ? ', ' + sdate(e.d) : ''})`);
  return `${title}\n${lines.join('\n')}\n\nFra Maktkartet, ${d}: ${shareUrl() || location.href}`;
}
async function kCopy(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); try { ok = document.execCommand('copy'); } catch { } ta.remove(); }
  if (btn) { const t = btn.textContent; btn.textContent = ok ? 'Kopiert ✓' : 'Kunne ikke kopiere'; setTimeout(() => { btn.textContent = t; }, 1800); }
  return ok;
}
/** Fakta om en node fra resten av dataene: regnskap, eierskap, børs, havbruk, parti, komité. */
function kFacts(g, n) {
  const f = [], add = (k, v) => v != null && v !== '' && f.push([k, v]);
  if (n.t === 'sel') {
    const c = n.nr && byNr[n.nr], s = (ST().eierskap?.selskaper || []).find(x => x.nr === n.nr), st = n.sk ? stocks.get(n.sk) : null, R = n.nr && D.regnskap?.[n.nr];
    if (n.nr) add('Org.nr.', org(n.nr));
    if (st?.tick || n.tick) add('Børs', `${esc(st?.tick || n.tick)}${st?.marked ? ' · ' + esc(MKT?.[st.marked] || st.marked) : ''}`);
    if (c?.nar || st?.bransje?.length) add('Bransje', esc(c?.nar || st.bransje.join(', ')));
    if (c?.kommune) add('Kommune', esc(c.kommune));
    if (R?.inn != null) add(`Driftsinntekter ${R.aar}`, money2(R.inn, R.valuta));
    if (R?.res != null) add(`Resultat ${R.aar}`, money2(R.res, R.valuta));
    if (c?.ans > 0) add('Ansatte', nf(c.ans));
    if (s) add('Staten eier', `${pctx(s.andel)}${s.dep ? ', forvaltet av ' + esc(depShort(s.dep)) : ''}`);
    const hb = (D.fiskeri?.havbruk?.eiere || []).find(x => x.nr === n.nr); if (hb) add('Havbruk', `${nf(hb.n)} tillatelser${hb.mtb ? `, ${nf(hb.mtb)} tonn` : ''}`);
    const fa = (D.fiskeri?.fartoy?.eiere || []).find(x => x.nr === n.nr); if (fa) add('Fiskefartøy', nf(fa.fartoy?.length || 0));
    const so = n.nr && STO?.by.get(n.nr); if (so?.[2]) add('Tilskudd fra det offentlige', money2(so[2] * 1000));
    const sh = (D.short?.liste || []).find(x => coKey(x.navn) === coKey(n.navn)); if (sh?.pst > 0) add('Shortet', `${pct(sh.pst)} av aksjene (${sdate(sh.d)})`);
  } else if (n.t === 'pol' && n.id) {
    const r = byId[n.id], gv = govById[n.id];
    if (gv) add('Regjeringen', esc(gv.tittel + (gv.dep ? ', ' + gv.dep : '')));
    if (r) { add('Fylke', esc(r.fylke)); if (r.kom?.length) add('Komité', esc(r.kom.map(k => D.kom?.[k] || k).join(', '))); add('Spørsmål', nf(r.q)); add('Aksjehandler', nf(r.trades.length)); }
    const a = safe(() => arFor(n.id), null); if (a) add('Aksjer 31.12', `${pl(new Set(a.rows.filter(h => h.aksjer > 0).map(h => h.nr)).size, 'selskap', 'selskaper')} (${a.y})`);
  } else if (n.t === 'parti' && n.parti) {
    add('Mandater', nf(reps.filter(r => r.parti === n.parti).length));
    if (P?.partier?.[n.parti]?.leder) add('Leder', esc(P.partier[n.parti].leder));
    const s = (PF()?.givere || []).reduce((a, x) => a + (x.partier?.[n.parti] || 0), 0); if (s) add('Største bidrag', `${kr(s)} kr fra givere i kartet`);
  } else if (n.t === 'dep') {
    const st = govs.filter(x => depName0(x.dep) === n.navn); if (st.length) add('Statsråd', esc(st.map(x => x.navn).join(', ')));
    const L = (g.adj.get(n.key) || []).filter(e => e.k === 'forvalter'); if (L.length) add('Selskaper', nf(L.length));
  } else if (n.t === 'medie' && n.om) add('Om', esc(n.om));
  else if (n.rolle) add('Rolle', esc(n.rolle));
  return f.length ? `<dl class="kfacts">${f.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
}
const depName0 = s => String(s || '').split(',')[0].trim();
const depShort = s => depName0(s).replace(/departementet$/, 'dep.');
/** Hvor sterk en vei er: konkrete opplysninger teller mer enn felles parti eller komité. */
const kStrength = p => { const weak = p.edges.filter(e => KWEAK.has(e.k)).length, n = p.edges.length; return weak ? ['svak', `${weak} av ${n} ledd er bare felles parti eller komité`] : n <= 2 ? ['sterk', 'direkte eller ett mellomledd'] : n <= 4 ? ['middels', `${n} ledd, alle konkrete opplysninger`] : ['lang', `${n} ledd: lang vei, men alle konkrete opplysninger`]; };
/** Alle koblingene som CSV (åpner i Excel og Google Sheets). */
function kartCsv() {
  csvSave([['fra', 'fra_type', 'til', 'til_type', 'kobling', 'detaljer', 'forklart', 'dato', 'kilde'], ...kartGraph().edges.map(e => [e.a.navn, KT[e.a.t][3], e.b.navn, KT[e.b.t][3], KE[e.k][0], e.label, kSentence(e), e.d || '', KE[e.k][3]])], 'koblinger');
}
function kartWire() {
  const v = $('v-kart'), box = $('kartBox'), go = k => { location.hash = 'kart-' + k; };
  v.addEventListener('click', e => {
    const on = s => e.target.closest(s); let x;
    if (kaClick(e)) return;
    if ((x = on('[data-kalt]'))) { KS.alt = x.dataset.kalt === '1'; KS.grp = null; box.innerHTML = ''; return kartRender(); }
    if ((x = on('[data-kall]'))) { KS.alt = true; KA.go = x.dataset.kall; location.hash = 'kart'; return; }
    if ((x = on('[data-kf]'))) return go(x.dataset.kf);
    if ((x = on('.kgb'))) { KS.grp = KS.grp === x.dataset.g ? null : x.dataset.g; return kartRender(); }
    if (on('[data-kgno]')) { KS.grp = null; return kartRender(); }
    if ((x = on('[data-kgrp]'))) { KS.open = KS.open === x.dataset.kgrp ? null : x.dataset.kgrp; KS.more = 0; KS.row = null; return kartRender(); }
    if ((x = on('[data-krow]'))) { KS.row = KS.row === x.dataset.krow ? null : x.dataset.krow; return kartRender(); }
    if (on('[data-kmer]')) { KS.more += 20; return kartRender(); }
    if (on('#kvTo')) { const w = $('kvBw'); w.hidden = !w.hidden; $('kvTo').setAttribute('aria-expanded', String(!w.hidden)); $('kvTo').textContent = w.hidden ? 'Finn veien mellom to navn' : 'Søk etter ett navn'; if (w.hidden) $('kvB').value = ''; $(w.hidden || !$('kvA').value ? 'kvA' : 'kvB').focus(); return; }
    if (on('#kartCsv')) return kartCsv();
    if (on('#kTall')) { KS.tall = true; return kartTable(); }
    if ((x = on('[data-kcite-path]'))) { const p = KS.paths[+x.dataset.kcitePath]; if (p) kCopy(kCiteText(`Slik henger ${p.nodes[0].navn} og ${p.nodes.at(-1).navn} sammen:`, p.edges), x); }
  });
  $('kartForm').addEventListener('submit', e => {
    e.preventDefault(); const qa = $('kvA').value.trim(), qb = $('kvB').value.trim(); if (!qa) return $('kvA').focus();
    const a = kFind(qa), b = qb ? kFind(qb) : null;
    if (!a || (qb && !b)) { $('kartCr').innerHTML = `<span role="status">Fant ikke «${esc(!a ? qa : qb)}» i kartet. Her er bare personer og selskaper med minst én kobling.</span>`; return; }
    go(b && b !== a ? `${a.key}~${b.key}` : a.key);
  });
  $('kTq').addEventListener('input', () => { KS.tq = $('kTq').value; kartTable(); });
  kOvWire(box);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { kartLines(); if ($('kaC')) kaTegn(); }).observe(box);
  document.fonts?.ready.then(kartLines);
}
function kOvWire(box) {
  const at = e => e.target.closest?.('.kco,.kgb');
  box.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') { const el = at(e), km = box.querySelector('.km.ov'); if (km) kOvHover(km, el); } });
  box.addEventListener('pointerleave', () => { const km = box.querySelector('.km.ov'); if (km) kOvHover(km, null); });
  box.addEventListener('focusin', e => { const km = box.querySelector('.km.ov'); if (km && e.target.matches(':focus-visible')) kOvHover(km, at(e)); });
}
/** Forsiden: samme oversikt i liten utgave. */
function homeMap() {
  const g = kartGraph(), box = $('homeMap'); if (!box) return;
  if (!strongest(g, 1).length) { box.innerHTML = '<p class="meta">Kartet bygges når dataene er hentet.</p>'; return; }
  box.innerHTML = kOvHtml(g, { n: 8, link: true });
  const draw = () => kOvLines(box, kartGraph(), null); draw();
  if (!box.dataset.w) { box.dataset.w = '1'; kOvWire(box); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(box); document.fonts?.ready.then(draw); }
}

/* ================= Høringer, frister og hvem som prøver å påvirke ================= */
// Fra Stortingets høringslister. Bare organisasjoner har navn her; privatpersoner er bare et tall (se src/paavirkning.js).
let PV = null, pvP = null;
async function loadPaav() {
  if (PV) return PV; const tom = { org: [], horinger: [], moter: [], ventet: [] };
  if (D.paavirkning) return (PV = D.paavirkning); if (!D.paavInfo) return tom;
  pvP ||= fetch('paavirkning.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const x = await pvP; if (!x) { pvP = null; return tom; } return (PV = x);
}
/** Alt som har en dato framover, eldste først. Samme regel som i src/paavirkning.js (en test passer på det). */
function frister(P, fra) {
  const L = [];
  for (const h of P?.horinger || []) {
    if (/avlyst/i.test(h.st)) continue;
    if (h.sk) { if (h.fi >= fra) L.push({ type: 'innspill', d: h.fi, h }); continue; }
    if (h.fm >= fra) L.push({ type: 'mote', d: h.fm, h });
    if (h.fi >= fra && h.fi < h.d) L.push({ type: 'notat', d: h.fi, h });
    if (h.d.slice(0, 10) >= fra.slice(0, 10)) L.push({ type: 'horing', d: h.d, h }); // klokkeslettet mangler ofte til programmet er klart
  }
  return L.sort((a, b) => a.d.localeCompare(b.d) || a.h.id - b.h.id);
}
/* frister slutt */
const FTXT = { innspill: 'Siste frist for skriftlig innspill', mote: 'Siste frist for å be om å møte på høring', notat: 'Siste frist for notat til høringen', horing: 'Høring' };
/** Norsk tid nå, på samme form som fristene: «2027-01-04T10:00». */
const naaOslo = (t = Date.now()) => new Date(t).toLocaleString('sv-SE', { timeZone: 'Europe/Oslo' }).replace(' ', 'T').slice(0, 16);
const fDag = (d, lang) => new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('nb-NO', { timeZone: 'UTC', weekday: lang ? 'long' : 'short', day: 'numeric', month: lang ? 'long' : 'short' });
const fKl = d => d.slice(11, 16) === '00:00' ? '' : 'kl. ' + d.slice(11, 16).replace(':', '.'); // 00:00 betyr at tidspunktet ikke er satt
const omDager = d => { const n = Math.round((Date.parse(d.slice(0, 10)) - Date.parse(naaOslo().slice(0, 10))) / DAY); return n <= 0 ? 'i dag' : n === 1 ? 'i morgen' : `om ${n} dager`; };
const horUrl = id => `https://www.stortinget.no/no/Hva-skjer-pa-Stortinget/Horing/horing/?h=${encodeURIComponent(id)}`;
const komLiten = k => String(k || 'komiteen').replace(/^./, c => c.toLowerCase());
const hAnt = h => (h.o?.length || 0) + (h.a || 0);
const hSendt = h => !hAnt(h) ? '' : `${nf(hAnt(h))} har gitt innspill`;
const fristLi = x => `<li><time datetime="${esc(x.d)}">${esc(fDag(x.d))}${fKl(x.d) ? `<small>${esc(fKl(x.d))}</small>` : ''}</time><div><a href="${horUrl(x.h.id)}" rel="noopener">${esc(x.h.t || 'Høring')}</a><span class="meta">${esc(FTXT[x.type])}, ${esc(komLiten(x.h.k))}.${hSendt(x.h) ? ` ${esc(hSendt(x.h))}.` : ''}</span><span class="fra">${x.type !== 'horing' ? `<a href="#innspill-${esc(x.h.id)}">Forbered innspill</a>` : ''}<button type="button" class="linkbtn" data-ics="${esc(x.h.id)}|${x.type}">Legg i kalenderen</button></span></div><b class="n">${esc(omDager(x.d))}</b></li>`;
const fristUl = L => `<ul class="rapl fr">${L.map(fristLi).join('')}</ul>`;
/** Høringene om et tema: samme sak, eller ordet står i tittelen. */
function temaHoringer(P, q, ids = new Set()) { const re = temaRe(q); return (P.horinger || []).filter(h => h.saker?.some(i => ids.has(String(i))) || (re && re.test(h.t))); }
/** Én frist som kalenderfil. Tidene er norsk tid uten tidssone, så de blir riktige i en kalender i Norge. */
function icsSave(P, ref) {
  const [id, type] = ref.split('|'), h = P.horinger.find(h => String(h.id) === id), x = h && frister({ horinger: [h] }, '').find(x => x.type === type); if (!x) return;
  const t = (d, m) => new Date(Date.parse(d + ':00Z') + m * 6e4).toISOString().slice(0, 19).replace(/[-:]/g, ''), e = s => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n'), hor = type === 'horing';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Maktkartet//Frister//NO', 'BEGIN:VEVENT', `UID:${id}-${type}@maktkartet`, `DTSTAMP:${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`, ...(x.d.endsWith('T00:00') ? [`DTSTART;VALUE=DATE:${t(x.d, 0).slice(0, 8)}`, `DTEND;VALUE=DATE:${t(x.d, 1440).slice(0, 8)}`] : [`DTSTART:${t(x.d, hor ? 0 : -30)}`, `DTEND:${t(x.d, hor ? 120 : 0)}`]), `SUMMARY:${e(`${hor ? 'Høring' : 'Frist'}: ${h.t}`)}`, `DESCRIPTION:${e(`${FTXT[type]}. ${h.k}.\n${horUrl(h.id)}`)}`, ...(hor && h.sted ? [`LOCATION:${e(h.sted)}`] : []), ...(hor ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Frist', 'TRIGGER:-P1D', 'END:VALARM']), 'END:VEVENT', 'END:VCALENDAR'];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n') + '\r\n'], { type: 'text/calendar' })); a.download = `${hor ? 'horing' : 'frist'}-${slug(h.t).slice(0, 40)}.ics`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- Pro: frister og høringer ---------- */
const FS = { kom: '', mine: false };
async function fristerView() {
  const v = $('v-frister'); v.innerHTML = '<p class="loading">Henter fristene …</p>';
  const [P, A] = await Promise.all([loadPaav(), loadSaker()]); if (location.hash !== '#frister') return;
  const naa = naaOslo(), alle = frister(P, naa), koms = [...new Map(alle.map(x => [x.h.ki, x.h.k]))].sort((a, b) => a[1].localeCompare(b[1], 'nb')), T = temaList();
  if (FS.kom && !koms.some(([k]) => k === FS.kom)) FS.kom = ''; if (!T.length) FS.mine = false;
  const mine = FS.mine ? new Set(T.flatMap(t => { const b = sakBrief(A, t.q); return temaHoringer(P, t.q, new Set((b?.saker || []).map(s => String(s.id)))).map(h => h.id); })) : null;
  const L = alle.filter(x => (!FS.kom || x.h.ki === FS.kom) && (!mine || mine.has(x.h.id))), dag = n => naaOslo(Date.now() + n * DAY).slice(0, 10) + 'T99';
  const G = [['De neste sju dagene', L.filter(x => x.d <= dag(7))], ['De neste tre ukene', L.filter(x => x.d > dag(7) && x.d <= dag(21))], ['Senere', L.filter(x => x.d > dag(21))]].filter(([, l]) => l.length);
  const M = (P.moter || []).filter(m => m.d.slice(0, 10) >= naa.slice(0, 10)).slice(0, 8), sakI = new Map(A.saker.map(s => [String(s.id), s]));
  const kal = FS.kom ? D.paavInfo?.kalender?.[FS.kom] : 'kalender/alle.ics', kalU = D.site && kal ? `${D.site}/${kal}` : '';
  v.innerHTML = `<h1>Frister og høringer</h1><p class="lede">${alle.length ? 'Alle kan gi innspill til Stortinget, men bare fram til fristen. Her er de som kommer, med den nærmeste først.' : 'Ingen komiteer har åpne frister akkurat nå. Nye høringer kommer hit så snart Stortinget legger dem ut.'}</p>
  ${koms.length ? `<div class="row"><select id="frKom" aria-label="Komité"><option value="">Alle komiteer</option>${koms.map(([k, n]) => `<option value="${esc(k)}"${FS.kom === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>${T.length ? `<label class="chk"><input type="checkbox" id="frMine"${FS.mine ? ' checked' : ''}> Bare temaene jeg følger</label>` : ''}</div>` : ''}
  ${G.map(([t, l]) => `<section class="block"><div class="bh"><h2>${t}</h2></div>${fristUl(l)}</section>`).join('') || (alle.length ? `<p>Ingen frister her nå. ${FS.mine ? 'Temaene du følger, har ingen åpne høringer.' : ''}</p>` : '')}
  ${kalU ? `<section class="block"><div class="bh"><h2>Få fristene i kalenderen din</h2></div><p>Abonner på ${FS.kom ? `fristene i ${esc(komLiten(koms.find(([k]) => k === FS.kom)?.[1]))}` : 'alle fristene'}, så kommer nye høringer inn av seg selv. Velg en komité over for å få bare den.</p><p class="rapa"><a class="btn" href="${url(kalU).replace(/^https:/, 'webcal:')}">Åpne i kalenderen</a><button type="button" class="linkbtn" data-kopi="${esc(kalU)}">Kopier adressen</button></p><p class="meta">Virker i Outlook, Google Kalender og Apple Kalender. I Google limer du inn adressen under «Andre kalendere» og «Fra nettadresse».</p></section>` : ''}
  ${M.length ? `<section class="block"><div class="bh"><h2>Når Stortinget møtes</h2></div><ul class="rapl fr">${M.map(m => `<li><time datetime="${esc(m.d)}">${esc(fDag(m.d))}${fKl(m.d) ? `<small>${esc(fKl(m.d))}</small>` : ''}</time><div>${m.saker ? `<ul class="frs">${m.saker.slice(0, 40).map(([id, t]) => `<li><a href="${sakLenke(id)}" rel="noopener">${esc(sakI.get(String(id))?.t || t)}</a></li>`).join('')}</ul>` : 'Dagsorden kommer noen dager før.'}${m.m ? `<span class="meta">${esc(m.m)}</span>` : ''}</div></li>`).join('')}</ul></section>` : ''}
  ${P.ventet?.length ? `<section class="block"><div class="bh"><h2>Varslet av regjeringen</h2></div><p>Saker regjeringen har sagt at den vil legge fram for Stortinget denne sesjonen. Her er det tidligst mulig å ta kontakt med departementet.</p><ul class="rapl sakl">${P.ventet.map(s => `<li>${esc(s.t)}<span class="meta">${esc(s.dep)}, varslet til ${esc(s.m)}. ${s.melding ? 'Melding' : 'Forslag'}</span></li>`).join('')}</ul></section>` : ''}
  <p class="meta">Kilde: <a href="https://data.stortinget.no/" rel="noopener">Stortingets åpne data</a>, lest ${esc(date(P.hentet || D.hentet, true))}. Stortinget kan flytte frister, så sjekk høringssiden før du sender.</p>${proNote()}`;
}

/* ---------- Pro: forbered et innspill ---------- */
const UTK = 'eye-utkast', utkast = () => { const x = store.get(UTK); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
const utkastMal = h => `Til ${komLiten(h.k)}\n\nInnspill til ${h.t}\n\nHvem vi er\n[Én setning om hvem dere er, og hvem dere snakker for.]\n\nDet viktigste\n[Hva dere mener om saken, i to setninger.]\n\nHvorfor det betyr noe\n[Ett konkret eksempel eller tall, med kilde.]\n\nVi ber komiteen om å\n1. [Det første dere vil at komiteen skal foreslå.]\n2. [Det andre.]\n\nForslag til merknad\n«Komiteen viser til … og ber regjeringen …»\n\nKontakt\n[Navn, stilling, telefon og e-post]\n`;
async function innspillView(id) {
  const v = $('v-innspill'), hash = location.hash; v.innerHTML = '<p class="loading">Henter saken …</p>';
  const [P, A] = await Promise.all([loadPaav(), loadSaker()]); if (location.hash !== hash) return;
  const h = P.horinger.find(x => String(x.id) === id); if (!h) { v.innerHTML = '<h1>Høringen finnes ikke</h1><p>Den kan være avlyst eller eldre enn det vi viser. <a href="#frister">Se fristene som kommer</a>.</p>'; return; }
  const L = lobbyIdx(P), S = A.saker.filter(s => h.saker.some(i => String(i) === String(s.id))), emner = [...new Set(S.flatMap(s => s.e || []))].slice(0, 4), b = emner.length ? sakBrief(A, emner.join(', ')) : null;
  const medl = reps.filter(r => (r.kom || []).some(k => k === h.ki || D.kom?.[k] === h.k)), ord = new Set(S.flatMap(s => s.o || [])), tell = new Map(b?.tell || []);
  const fr = frister({ horinger: [h] }, naaOslo()), like = P.horinger.filter(x => x !== h && x.o?.length && x.ki === h.ki && b?.saker.some(s => x.saker.some(i => String(i) === String(s.id))));
  const vant = new Map(); for (const x of like) for (const i of x.o) vant.set(i, (vant.get(i) || 0) + 1);
  const har = new Set(h.o || []), andre = [...vant].filter(([i]) => !har.has(i)).sort((a, b) => b[1] - a[1]).slice(0, 12), T = Object.entries(b?.parti || {}).filter(([, x]) => x.n >= 3).sort((x, y) => y[1].vant / y[1].n - x[1].vant / x[1].n);
  v.innerHTML = `<article class="rap"><header><p class="meta">Forbered innspill, ${esc(komLiten(h.k))}</p><h1>${esc(h.t)}</h1><p class="lede">${fr.length ? `${esc(FTXT[fr[0].type])} er ${esc(fDag(fr[0].d, true))} ${esc(fKl(fr[0].d))}, ${esc(omDager(fr[0].d))}.` : 'Fristen er gått ut.'}</p>
  <p class="rapa"><a class="btn" href="${horUrl(h.id)}" rel="noopener">Send inn hos Stortinget</a>${fr.length ? `<button type="button" class="linkbtn" data-ics="${esc(h.id)}|${fr[0].type}">Legg i kalenderen</button>` : ''}<button type="button" class="linkbtn" data-rprint>Lagre som PDF</button><a href="#frister">Alle frister</a></p></header>
  ${S.length ? `<section><h2>Saken</h2><ul class="rapl sakl">${S.map(s => `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${s.o?.length ? `Saksordfører: ${s.o.map(i => byId[i]).filter(Boolean).map(r => `${esc(r.navn)} (${esc(short(r.parti))})`).join(', ')}` : 'Ingen saksordfører ennå'}</span></li>`).join('')}</ul>${emner.length ? `<p>Se hele temaet: ${orList(emner.map(e => `<a href="#sak-${encodeURIComponent(e.toLowerCase())}">${esc(e.toLowerCase())}</a>`), 'og')}.</p>` : ''}</section>` : ''}
  ${medl.length ? `<section><h2>De som leser det</h2><p class="meta">Medlemmene i ${esc(komLiten(h.k))}. Tallet viser hvor mange spørsmål de har stilt om temaet.</p><ul class="rapl sakm">${[...medl].sort((a, b) => ord.has(b.id) - ord.has(a.id) || (tell.get(b.id) || 0) - (tell.get(a.id) || 0) || a.navn.localeCompare(b.navn, 'nb')).map(r => `<li><span>${repLenke(r)}${ord.has(r.id) ? '<span class="meta">Saksordfører, skriver komiteens forslag</span>' : ''}</span>${tell.get(r.id) ? `<b class="n">${nf(tell.get(r.id))}</b>` : ''}</li>`).join('')}</ul></section>` : ''}
  ${T.length ? `<section><h2>Hvem som pleier å få det som de vil</h2><p>${T.map(([p, x]) => `${esc(short(p))} ${nf(x.vant)} av ${nf(x.n)}`).join(', ')}.</p><p class="meta">Så ofte endte voteringer om samme tema slik partiet stemte.</p></section>` : ''}
  ${har.size || h.a ? `<section><h2>Har allerede gitt innspill</h2><p>${har.size ? [...har].map(i => lobLenke(L.L[i])).join(', ') + '.' : ''}${h.a ? ` ${har.size ? 'I tillegg' : ''} ${pl(h.a, 'innsender', 'innsendere')} uten organisasjonsnavn.` : ''}</p></section>` : ''}
  ${andre.length ? `<section><h2>Pleier å bry seg om slike saker</h2><p>${andre.map(([i, n]) => `${lobLenke(L.L[i])}${n > 1 ? ` (${n})` : ''}`).join(', ')}.</p><p class="meta">Har gitt innspill til komiteen i saker om samme tema. Kanskje kan dere stå sammen?</p></section>` : ''}
  <section class="noprint"><h2>Skriv utkastet her</h2><p>Komiteen får mange innspill og lite tid. Si hva dere vil i de første linjene, og hold det til én side.</p><textarea class="utk" id="utkT" data-utk="${esc(h.id)}" rows="22" aria-label="Utkast til innspill">${esc(utkast()[h.id] || utkastMal(h))}</textarea><p class="rapa"><button type="button" class="btn" data-utkk>Kopier teksten</button><button type="button" class="linkbtn" data-utkn="${esc(h.id)}">Start på nytt</button><span class="meta" id="utkS" role="status"></span></p><p class="meta">Utkastet lagres bare i nettleseren din. Alt du sender til Stortinget, blir offentlig, også navnet ditt.</p></section>
  <section><h2>Kilder og forbehold</h2><p>Stortingets åpne data, lest ${esc(date(P.hentet || D.hentet, true))}. Tema er hentet fra emnene Stortinget har satt på saken.</p></section></article>`;
  document.title = `Forbered innspill: ${h.t} – Maktkartet`;
}

/* ---------- Hvem påvirker? Organisasjonene i høringene (gratis) ---------- */
/** Oppslag over organisasjonene: høringene deres, komiteene og adressen til siden. */
function lobbyIdx(P) {
  if (P.ix) return P.ix;
  const L = P.org.map((n, i) => ({ i, n, s: slug(n), H: [], kom: new Map() })), bySlug = new Map(), byKey = new Map(), pf = new Map((P.pf || []).map(([i, n]) => [i, n]));
  for (const h of P.horinger) for (const i of h.o || []) { const o = L[i]; if (!o) continue; o.H.push(h); if (h.k) o.kom.set(h.k, (o.kom.get(h.k) || 0) + 1); }
  for (const o of L) { if (bySlug.has(o.s) || !o.s) o.s += (o.s ? '-' : 'org-') + o.i; bySlug.set(o.s, o); const k = coKey(o.n); if (k.length > 1 && !byKey.has(k)) byKey.set(k, o); o.giver = pf.get(o.i) || null; if (o.giver) byKey.set(coKey(o.giver), o); }
  Object.defineProperty(P, 'ix', { value: { L, bySlug, byKey }, enumerable: false }); return P.ix;
}
const lobLenke = o => `<a href="#lobby-${esc(o.s)}">${esc(o.n)}</a>`;
const pvFra = P => P.horinger.reduce((a, h) => (h.o && h.d && h.d < a ? h.d : a), '9').slice(0, 10);
const LS = { kom: '', q: '', n: 10 };
async function lobbyView() {
  const v = $('v-lobby'); v.innerHTML = '<p class="loading">Henter høringene …</p>';
  const P = await loadPaav(); if (location.hash !== '#lobby') return;
  const { L } = lobbyIdx(P); if (!L.length) { v.innerHTML = '<h1>Hvem prøver å påvirke Stortinget?</h1><p>Listene fra høringene er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  const koms = [...new Set(P.horinger.filter(h => h.o?.length).map(h => h.k))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'nb')), penger = L.filter(o => o.giver && donationsBy(o.giver)).map(o => [o, donationsBy(o.giver)]).sort((a, b) => b[1].sum - a[1].sum), varme = [...P.horinger].filter(h => hAnt(h) > 5 && !/^statsbudsjettet/i.test(h.t)).sort((a, b) => hAnt(b) - hAnt(a)).slice(0, 6);
  v.innerHTML = `<h1>Hvem prøver å påvirke Stortinget?</h1><p class="lede">Norge har ikke noe lobbyregister. Men de som sender innspill eller møter på høring, står i Stortingets egne lister. Vi har samlet dem.</p>
  <p>${pl(L.length, 'organisasjon', 'organisasjoner')} har deltatt i ${nf(P.horinger.filter(h => hAnt(h)).length)} høringer siden ${esc(date(pvFra(P), true))}.${P.mangler ? ` ${nf(P.mangler)} høringer er ikke lest inn ennå, så tallene vil øke.` : ''}</p>
  <div class="row"><input type="search" id="loQ" placeholder="Finn en organisasjon" aria-label="Finn en organisasjon" value="${esc(LS.q)}" autocomplete="off"><select id="loKom" aria-label="Komité"><option value="">Alle komiteer</option>${koms.map(k => `<option${LS.kom === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
  <section class="block"><div class="bh"><h2>Deltar oftest</h2></div><div id="loL" class="nofold" aria-live="polite"></div></section>
  ${penger.length ? `<section class="block"><div class="bh"><h2>Gir både innspill og penger</h2></div><p>Organisasjoner og selskaper som har deltatt i høringer, og som også har gitt penger til partier. Begge deler er lovlig, og begge deler er åpent.</p><ul class="rapl sakm tema">${penger.slice(0, 12).map(([o, g]) => `<li><span>${lobLenke(o)}<span class="meta">${pl(o.H.length, 'høring', 'høringer')}. Ga til ${esc(orList(Object.entries(g.partier).sort((a, b) => b[1] - a[1]).map(([p]) => short(p)), 'og'))}</span></span><b class="n">${money2(g.sum)}</b></li>`).join('')}</ul><p class="meta">Bidrag ${PF().aar[0]}–${PF().aar.at(-1)}. Kilde: <a href="#partipenger">partifinansiering.no</a>.</p></section>` : ''}
  ${varme.length ? `<section class="block"><div class="bh"><h2>Sakene som engasjerte mest</h2></div><ul class="rapl sakm tema">${varme.map(h => `<li><span><a href="${horUrl(h.id)}" rel="noopener">${esc(h.t)}</a><span class="meta">${esc(h.k)}, ${sdate(h.d)}${h.a ? `. ${pl(h.a, 'innsender', 'innsendere')} uten organisasjonsnavn` : ''}</span></span><b class="n">${nf(hAnt(h))}</b></li>`).join('')}</ul><p class="meta">Uten statsbudsjettet, som alltid får flest.</p></section>` : ''}
  <p class="meta">Kilde: <a href="https://data.stortinget.no/" rel="noopener">Stortingets åpne data</a>. Privatpersoner sender også innspill. De står aldri med navn her, og er vi i tvil om noe er en organisasjon, viser vi det ikke. Møter og telefoner utenom høringene er det ingen som registrerer.</p>`;
  lobbyList();
}
function lobbyList() {
  const el = $('loL'); if (!el || !PV) return; const q = LS.q.trim().toLowerCase(), { L } = lobbyIdx(PV);
  const R = L.map(o => [o, LS.kom ? o.kom.get(LS.kom) || 0 : o.H.length]).filter(([o, n]) => n && (!q || o.n.toLowerCase().includes(q))).sort((a, b) => b[1] - a[1] || a[0].n.localeCompare(b[0].n, 'nb')), top = o => [...o.kom].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => komLiten(k));
  el.innerHTML = R.length ? `<ul class="rapl sakm tema">${R.slice(0, LS.n).map(([o, n]) => `<li><span>${lobLenke(o)}${LS.kom ? '' : `<span class="meta">Mest i ${esc(orList(top(o), 'og'))}</span>`}</span><b class="n">${nf(n)}</b></li>`).join('')}</ul>${R.length > LS.n ? `<p><button type="button" class="linkbtn" data-lomer>Vis ${nf(Math.min(100, R.length - LS.n))} til av ${nf(R.length)}</button></p>` : ''}` : '<p class="empty">Ingen treff.</p>';
}
async function lobbyOrg(s) {
  const v = $('v-lobbyorg'), hash = location.hash; v.innerHTML = '<p class="loading">Henter høringene …</p>';
  const [P, A] = await Promise.all([loadPaav(), loadSaker()]); if (location.hash !== hash) return;
  const { L, bySlug } = lobbyIdx(P), o = bySlug.get(s); if (!o) { v.innerHTML = '<h1>Fant ikke organisasjonen</h1><p><a href="#lobby">Se alle som har deltatt i høringer</a>.</p>'; return; }
  const H = [...o.H].sort((a, b) => b.d.localeCompare(a.d)), sakI = new Map(A.saker.map(s => [String(s.id), s])), g = o.giver && donationsBy(o.giver), kom = [...o.kom].sort((a, b) => b[1] - a[1]);
  const med = new Map(); for (const h of H) if (h.o.length <= 60) for (const i of h.o) if (i !== o.i) med.set(i, (med.get(i) || 0) + 1);
  const M = [...med].filter(([, n]) => n >= 2).sort((a, b) => b[1] / Math.sqrt(L[b[0]].H.length) - a[1] / Math.sqrt(L[a[0]].H.length) || b[1] - a[1]).slice(0, 10);
  const li = h => { const S = h.saker.map(i => sakI.get(String(i))).filter(Boolean); return `<li><a href="${horUrl(h.id)}" rel="noopener">${esc(h.t || 'Høring')}</a><span class="meta">${esc(h.k)}, ${sdate(h.d)}${S.length ? `. ${S.every(s => s.s) ? 'Avgjort' : 'Til behandling'}` : ''}${h.o.length > 1 ? `. ${nf(h.o.length - 1)} andre organisasjoner` : ''}</span></li>`; };
  v.innerHTML = `<p class="meta"><a href="#lobby">Hvem påvirker</a></p><h1>${esc(o.n)}</h1><p class="lede">Har deltatt i ${pl(H.length, 'høring', 'høringer')} i Stortinget siden ${esc(date(pvFra(P), true))}${kom.length ? `, mest i ${esc(komLiten(kom[0][0]))}` : ''}.</p><p class="pact" id="loKn"></p>
  ${g ? `<section class="block"><div class="bh"><h2>Penger til partier</h2></div><p>Har gitt ${money2(g.sum)} ${PF().aar[0]}–${PF().aar.at(-1)}: ${Object.entries(g.partier).sort((a, b) => b[1] - a[1]).map(([p, s]) => `<a href="#parti-${esc(p)}">${esc(pname(p))}</a> ${money2(s)}`).join(', ')}.</p><p class="meta">Kilde: partifinansiering.no.${o.giver !== o.n ? ` Registrert som ${esc(o.giver)}.` : ''}</p></section>` : ''}
  ${safe(() => moteBlock(o.n))}<div id="loBi"></div>
  <section class="block"><div class="bh"><h2>Sakene</h2></div><ul class="rapl sakl">${H.slice(0, 15).map(li).join('')}</ul>${H.length > 15 ? `<details class="kd1"><summary>Vis ${H.length - 15} til</summary><ul class="rapl sakl">${H.slice(15).map(li).join('')}</ul></details>` : ''}</section>
  ${kom.length > 1 ? `<section class="block"><div class="bh"><h2>Komiteene de møter</h2></div><p>${kom.map(([k, n]) => `${esc(k)} ${nf(n)}`).join(', ')}.</p></section>` : ''}
  ${M.length ? `<section class="block"><div class="bh"><h2>Ofte i de samme sakene</h2></div><p>${M.map(([i, n]) => `${lobLenke(L[i])} (${n})`).join(', ')}.</p><p class="meta">De har gitt innspill til de samme høringene. Det betyr ikke at de er enige.</p></section>` : ''}
  <p class="meta">Kilde: Stortingets åpne data (høringer og innspill), lest ${esc(date(P.hentet || D.hentet, true))}. Hva organisasjonen skrev, kan du lese på høringssiden.</p>`;
  document.title = `${o.n}: innspill til Stortinget – Maktkartet`; fillBis('loBi', '', o.n);
  proGraph().then(G => { const k = G.lob?.get(o.i), el = $('loKn'); if (k && el && location.hash === hash) { const n = G.nodes.get(k); el.innerHTML = actsHtml(k) + (n.href && n.href !== hash ? `<a class="act" href="${hashLink(n.href)}">Åpne selskapssiden</a>` : ''); safe(proWire); } });
}
function paavWire() {
  if (paavWire.ok) return; paavWire.ok = 1;
  document.addEventListener('change', e => { const t = e.target; if (t.id === 'frKom') { FS.kom = t.value; fristerView().then(() => $('frKom')?.focus()); } if (t.id === 'frMine') { FS.mine = t.checked; fristerView().then(() => $('frMine')?.focus()); } if (t.id === 'loKom') { LS.kom = t.value; LS.n = 10; lobbyList(); } });
  document.addEventListener('input', e => { const t = e.target; if (t.id === 'loQ') { LS.q = t.value; LS.n = 10; lobbyList(); } if (t.id === 'utkT') { const u = utkast(); u[t.dataset.utk] = t.value.slice(0, 20000); for (const k of Object.keys(u).slice(0, -20)) delete u[k]; store.set(UTK, u); $('utkS').textContent = 'Lagret i nettleseren.'; } });
  document.addEventListener('click', async e => {
    const i = e.target.closest('[data-ics]'), k = e.target.closest('[data-kopi]'), n = e.target.closest('[data-utkn]');
    if (i) icsSave(await loadPaav(), i.dataset.ics);
    if (k) kCopy(k.dataset.kopi, k);
    if (e.target.closest('[data-lomer]')) { const b = LS.n; LS.n += 100; lobbyList(); $('loL').querySelectorAll('li a')[b]?.focus({ preventScroll: true }); }
    if (e.target.closest('[data-utkk]')) kCopy($('utkT').value, e.target.closest('[data-utkk]'));
    if (n) { const h = (await loadPaav()).horinger.find(h => String(h.id) === n.dataset.utkn), u = utkast(); delete u[n.dataset.utkn]; store.set(UTK, Object.keys(u).length ? u : null); if (h) { $('utkT').value = utkastMal(h); $('utkS').textContent = 'Malen er tilbake.'; } }
  });
}

/* ================= Pro: bakgrunnsrapport, sjekk en liste og vaktliste ================= */
// Åpent mens vi tester. En ekte betalingsmur krever at dataene ligger bak innlogging (Supabase), se KONTOER.md.
const PRO = { pris: 50 };
/** Pro-verktøyene bruker hele kartet: Aksjonærregisteret og dommerne må være lastet først, ellers mangler koblinger. */
async function proGraph() { await Promise.all([loadAR(), loadJudges(), loadPaav(), loadStotte(), loadKon(), loadBis()].map(p => Promise.resolve(p).catch(() => null))); return kartGraph(); }
const proFind = `<form class="kfind" data-prof><input type="search" list="kartNames" placeholder="Person, selskap eller parti" aria-label="Hvem skal rapporten handle om?" autocomplete="off" required><button type="submit" class="btn">Lag rapport</button></form><p class="meta" data-prom role="status"></p>`;
const proNote = () => `<p class="meta">Del av Maktkartet Pro. Gratis mens vi tester.</p>`;

/** Alt ett ledd unna: hvem du når gjennom selskapene og personene en node er koblet til. */
function rapNext(g, n) {
  const first = new Set([n.key]), out = [];
  const L = (g.adj.get(n.key) || []).filter(e => !KWEAK.has(e.k)); for (const e of L) first.add(e.a === n ? e.b.key : e.a.key);
  const seen = new Set();
  for (const e of L) {
    const m = e.a === n ? e.b : e.a; if (seen.has(m.key) || ['stat', 'fond', 'dep', 'parti', 'kom', 'domst'].includes(m.t)) continue; seen.add(m.key);
    const hits = (g.adj.get(m.key) || []).filter(x => !KWEAK.has(x.k) && x.k !== 'short').map(x => [x.a === m ? x.b : x.a, x]).filter(([o, x]) => o !== n && (['pol', 'stat', 'dep', 'dom', 'parti', 'medie'].includes(o.t) || (KPERS(m.t) && !KPERS(n.t) && (['rolle', 'leder', 'flagg', 'medie'].includes(x.k) || (x.k === 'eide' && x.w >= 3)))));
    if (hits.length) out.push({ m, e, hits: [...new Map(hits.map(h => [h[0].key, h])).values()].sort((a, b) => (b[0].t === 'pol') - (a[0].t === 'pol') || b[1].w - a[1].w), nye: hits.filter(([o]) => !first.has(o.key)).length });
  }
  return out.sort((a, b) => b.nye - a.nye || b.hits.length - a.hits.length);
}
async function rapportView(key) {
  const v = $('v-rapport'), h = location.hash; v.innerHTML = '<p class="meta">Henter registrene …</p>';
  const g = await proGraph(); if (location.hash !== h) return; kNames();
  const n = key && g.nodes.get(key);
  if (!n) { v.innerHTML = `<h1>Bakgrunnsrapport</h1><p class="lede">Velg en person, et selskap eller et parti. Rapporten lages med en gang.</p>${key ? '<p class="empty">Navnet finnes ikke i kartet lenger.</p>' : ''}${proFind}${proNote()}`; return; }
  const all = g.adj.get(n.key) || [], G2 = kGroups(g, n), src = [...new Set(all.map(e => KE[e.k][3]))], next = rapNext(g, n), tags = kTags(g, n);
  const R = D.radarInfo?.antall?.saker || D.radar ? await loadRadar().catch(() => null) : null; if (location.hash !== h) return;
  const RSp = n.t === 'pol' && byId[n.id] ? repSaker(await loadSaker(), n.id) : null; if (location.hash !== h) return;
  const STX = n.t === 'sel' && n.nr ? await stotteFor(n.nr) : null; if (location.hash !== h) return;
  const co = coKey(n.navn), saker = (R?.saker || []).filter(s => n.t === 'pol' ? s.pers.some(p => p.id === n.id) : n.t === 'sel' && s.pers.some(p => p.int.some(i => coKey(i.sel) === co)));
  const LO = n.lob && PV ? lobbyIdx(PV).bySlug.get(n.lob) : null, LH = LO ? [...LO.H].sort((a, b) => b.d.localeCompare(a.d)) : [];
  const tid = all.filter(e => e.d && e.k !== 'horing' && !/-12-31$/.test(e.d)).sort((a, b) => b.d.localeCompare(a.d));
  const today = new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }), on = watched(n.key);
  const S1 = kSentence, plain = x => esc(x.navn), name = x => x === n ? esc(x.navn) : `<a href="#rapport-${esc(x.key)}">${esc(x.navn)}</a>`;
  // Navnet står i overskriften, så linjene slipper å gjenta det: «Eide 1 807 aksjer i Axactor ASA per 31.12.2025»
  const uten = t => { const p = esc(n.navn) + ' '; return t.startsWith(p) ? t.slice(p.length).replace(/^./, c => c.toUpperCase()) : t; };
  v.innerHTML = `<article class="rap">
  <header><p class="meta">Bakgrunnsrapport, ${esc(today)}</p><h1>${esc(n.navn)}</h1><p class="lede">${esc(n.t === 'pol' && n.parti ? `${n.rolle || 'Politiker'}, ${pname(n.parti)}. ` : n.t === 'sel' || !tags.length ? '' : tags[0] === cut(n.rolle || '', 40) ? '' : `${n.rolle || KT[n.t][3]}. `)}${tags.length ? esc(kSay(g, n, 4)) + '. ' : ''}${pl(all.length, 'kobling', 'koblinger')} fra ${pl(src.length, 'kilde', 'kilder')}.</p>
  <p class="rapa"><button type="button" class="btn" data-rprint>Lagre som PDF</button><button type="button" class="linkbtn" data-rcsv>Regneark (CSV)</button><button type="button" class="linkbtn" data-rcopy>Kopier teksten</button><button type="button" class="linkbtn" data-vakt="${esc(n.key)}">${on ? 'Fjern fra vaktlisten' : 'Sett på vaktlisten'}</button><a href="#veien-${esc(n.key)}">Veien inn</a><a href="#kart-${esc(n.key)}">Se i kartet</a>${n.href ? `<a href="${hashLink(n.href)}">Åpne siden</a>` : ''}</p></header>
  ${kFacts(g, n) ? `<section><h2>Nøkkelopplysninger</h2>${kFacts(g, n)}</section>` : ''}
  <section><h2>Direkte koblinger</h2>${G2.map(x => `<h3>${esc(x.l)} <span class="meta">${nf(x.rows.length)}</span></h3><ul class="rapl${x.rows.length > 14 ? ' kutt' : ''}">${x.rows.map(([, e]) => `<li>${uten(S1(e, name, true))}</li>`).join('')}</ul>${x.rows.length > 14 ? `<p><button type="button" class="linkbtn" data-rmer>Vis alle ${nf(x.rows.length)}</button></p>` : ''}<p class="meta">Kilde: ${esc(KE[x.k][3])}</p>`).join('')}</section>
  ${next.length ? `<section><h2>Ett ledd unna</h2><p class="meta">${KPERS(n.t) ? 'Politikere, staten, dommere, partier og medier som er koblet til de samme selskapene.' : 'Andre selskaper der de samme personene har roller eller store eierposter, og politikere, partier og medier i samme krets.'} Det betyr ikke at de kjenner hverandre.</p><ul class="rapl">${next.slice(0, 25).map(x => `<li><b>${plain(x.m)}</b>: ${x.hits.slice(0, 6).map(([o, e]) => { const s = kShort(e); return `${name(o)}${s ? ` (${esc(s)})` : ''}`; }).join(', ')}${x.hits.length > 6 ? ` og ${x.hits.length - 6} til` : ''}</li>`).join('')}</ul></section>` : ''}
  ${RSp?.ord.length ? `<section><h2>Leder arbeidet med disse sakene</h2><p class="meta">Saksordføreren skriver komiteens forslag og er den du bør snakke med.</p><ul class="rapl sakl">${RSp.ord.slice(0, 15).map(s => `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${s.s ? 'Avgjort' : 'Til behandling'}${s.d ? ', ' + sdate(s.d) : ''}</span></li>`).join('')}</ul></section>` : ''}
  ${RSp?.avv.length ? `<section><h2>Har stemt mot eget parti</h2><ul class="rapl sakl">${RSp.avv.slice(0, 10).map(x => avvLi(x, SAK, false)).join('')}</ul><p class="meta">${AVVNOTE}</p></section>` : ''}
  ${RSp?.sp.length ? `<section><h2>Spør regjeringen om</h2><p class="meta">De ${Math.min(12, RSp.sp.length)} nyeste av ${nf(RSp.sp.length)} spørsmål i perioden.</p><ul class="rapl sakl">${RSp.sp.slice(0, 12).map(x => `<li><a href="${url(qUrl({ t: x[3], id: x[4] }))}" rel="noopener">${esc(cut(x[5], 170))}</a><span class="meta">${sdate(x[1])}${SAK.til[x[2]] ? ', til ' + esc(SAK.til[x[2]].toLowerCase()) : ''}</span></li>`).join('')}</ul></section>` : ''}
  ${saker.length ? `<section><h2>Saker der ${n.t === 'pol' ? 'personen har egne interesser' : 'politikere har interesser i selskapet'}</h2><p class="meta">Fra habilitetsradaren. Et treff betyr ikke at noen er inhabile.</p><ul class="rapl">${saker.slice(0, 20).map(s => `<li><a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(s.id)}" rel="noopener">${esc(s.t)}</a> <span class="meta">${esc([s.kom, s.status, s.d && sdate(s.d)].filter(Boolean).join(', '))}</span></li>`).join('')}</ul></section>` : ''}
  ${LH.length ? `<section><h2>Har prøvd å påvirke disse sakene</h2><p class="meta">Innspill og høringer i Stortinget. <a href="#lobby-${esc(LO.s)}">Se alle ${nf(LH.length)}</a>.</p><ul class="rapl sakl">${LH.slice(0, 15).map(h => `<li><a href="${horUrl(h.id)}" rel="noopener">${esc(h.t)}</a><span class="meta">${esc(h.k)}, ${sdate(h.d)}</span></li>`).join('')}</ul></section>` : ''}
  ${safe(() => { const i = BIS && n.bi != null ? n.bi : -1, h = i >= 0 ? bisHtml(i) : ''; return h ? `<section><h2>Bistandspenger</h2>${h}</section>` : ''; })}
  ${n.t === 'land' && BIS ? safe(() => { const c = n.key.slice(2), R = BIS.rader.filter(r => r[2] === c); return `<section><h2>De største avtalene</h2><ul class="rapl sakm tema">${[...R].sort((a, b) => bb(b, 'alle') - bb(a, 'alle')).slice(0, 12).map(r => `<li><span>${esc(bisTit(r))}<span class="meta">${esc(BIS.formal[r[4]][1])}${r[5] >= 0 ? `. ${esc(BIS.part[r[5]][0])}` : ''}</span></span><b class="n">${tk(bb(r, 'alle'))}</b></li>`).join('')}</ul><p class="meta">Beløpene gjelder ${bisNaar('alle').replace(/^i /, '')}. <a href="#land-${c}">Se alle avtalene</a>.</p></section>`; }) : ''}
  ${STX ? `<section><h2>Støtte fra det offentlige</h2>${stotteHtml(STX)}</section>` : ''}
  ${safe(() => { const k = n.t === 'sel' && KON ? konFor(n.nr) : null; return k ? `<section><h2>Offentlige kontrakter</h2>${konHtml(k)}</section>` : ''; })}
  ${tid.length ? `<section><h2>Tidslinje</h2><ul class="rapt">${tid.slice(0, 60).map(e => `<li><time datetime="${esc(e.d)}">${sdate(e.d)}</time><span>${uten(S1(e, plain, true))}</span></li>`).join('')}</ul></section>` : ''}
  <section><h2>Kilder og forbehold</h2><p>${src.map(esc).join('. ')}.</p><p>Rapporten er satt sammen automatisk av opplysninger i offentlige registre, lest ${esc(date(D.hentet, true))}. Personer kobles på navn og fødselsår der registrene gjør det mulig. Sjekk mot kilden før du publiserer eller tar en avgjørelse. En kobling betyr ikke at noe er galt, og at noe mangler her, betyr ikke at det ikke finnes. Rapporten er ikke en kredittvurdering eller en lovpålagt kundekontroll.</p></section></article>`;
  document.title = `Rapport: ${n.navn} – Maktkartet`;
  v.dataset.key = n.key;
}

/* ---------- Pro: hvem avgjør saken? ----------
   Et tema inn, ett ark ut: hva som ligger til behandling, hvem som har saken, hvordan partiene pleier å stemme,
   hvem som bryr seg, og hva som skal til for flertall. Alt regnes ut av Stortingets åpne data i nettleseren. */
let SAK = null, sakP = null;
async function loadSaker() {
  if (SAK) return SAK; if (D.arkiv) return (SAK = D.arkiv);
  sakP ||= fetch('saker.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null).then(x => x || { saker: [], sp: [], til: [] });
  return (SAK = await sakP);
}
/** Vanlige temaer med ordene Stortinget bruker, så «strøm» også finner nettleie og vindkraft. */
const TEMA = {
  'strøm og kraft': 'strøm, kraftpris, nettleie, vindkraft, havvind, kjernekraft, vannkraft, norgespris, elektrifisering', 'havbruk og fiske': 'havbruk, oppdrett, laks, fiskeri, kvote, sjømat',
  'olje og gass': 'petroleum, oljeselskap, norsk sokkel, gasskraft, oljefelt', 'skatt og formue': 'skatt, avgift, merverdiavgift', 'bolig': 'bolig, husleie, byggesak, plan- og bygningslov',
  'sykehus og helse': 'sykehus, helseforetak, fastlege, legemid, pasient, psykisk helse', 'skole': 'skole, elev, lærer, opplæring', 'barnehage': 'barnehage', 'eldre og omsorg': 'eldreomsorg, sykehjem, hjemmetjeneste, eldre',
  'vei og jernbane': 'jernbane, bompenger, riksvei, veibruk, tog, nasjonal transportplan', 'forsvar': 'forsvar, verneplikt, militær, beredskap', 'landbruk': 'landbruk, jordbruk, bonde, bønder, matproduksjon',
  'innvandring': 'innvandring, asyl, utlendingslov, statsborger, integrering', 'politi og kriminalitet': 'politi, kriminalitet, straffelov, fengsel', 'datasentre og teknologi': 'datasent, kunstig intelligens, digitalisering, personvern', 'næringsliv': 'næringsliv, gründer, bedrift, konkurranse, eksport',
};
const temaOrd = q => { const k = String(q || '').trim().toLowerCase(); return (TEMA[k] || k).split(/[,;]+/).map(s => s.trim()).filter(s => s.length > 1); };
/** Finner ordet inne i sammensatte ord når det har minst fire tegn («skatt» i «petroleumsskatt»), ellers bare som eget ord. */
const temaRe = q => { const L = temaOrd(q).map(w => { const e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); return w.length >= 4 ? e : `(?<![\\p{L}\\d])${e}(?![\\p{L}\\d])`; }); return L.length ? new RegExp(L.join('|'), 'iu') : null; };
const erSpm = s => /^(muntlig|ordinær) spørretime|^interpellasjon/i.test(s.t);
/** Alt arket trenger om et tema. Ren funksjon, så den kan testes. */
/** Budsjettsakene handler om alt. De telles ikke når vi regner ut hvem som bryr seg om et tema og hvem som stemmer sammen, med mindre temaet er budsjettet. */
const BUDSAK = /statsbudsjett|nasjonalbudsjett|nysaldering/i, budSak = (t, q) => BUDSAK.test(t || '') && !/budsjett/i.test(q);
function sakBrief(A, q) {
  const re = temaRe(q); if (!re) return null;
  const S = A.saker.filter(s => !erSpm(s) && (re.test(s.t) || (s.l && re.test(s.l)) || (s.e || []).some(e => re.test(e)))).sort((a, b) => (b.d || '').localeCompare(a.d || ''));
  const sp = A.sp.filter(x => re.test(x[5])).sort((a, b) => b[1].localeCompare(a[1])), tell = new Map(), hos = new Map(), kom = new Map(), parti = {};
  for (const x of sp) { tell.set(x[0], (tell.get(x[0]) || 0) + 1); const m = A.til[x[2]]; if (m) hos.set(m, (hos.get(m) || 0) + 1); }
  const E = S.filter(s => !budSak(s.t, q)), sist = L => [...L.filter(s => !budSak(s.t, q)), ...L.filter(s => budSak(s.t, q))];
  for (const s of E.length ? E : S) if (s.k) { const o = kom.get(s.k) || { navn: s.k, id: s.ki, n: 0, apne: 0 }; o.n++; if (!s.s) o.apne++; kom.set(s.k, o); }
  const V = new Map(); for (const s of E) for (const v of s.v || []) { const k = [v[0], v[1], v[3], v[4], JSON.stringify(v[5])].join('|'); if (!V.has(k)) V.set(k, { s, v }); }
  for (const { v } of V.values()) for (const [p, x] of Object.entries(v[5])) { if (x !== 'F' && x !== 'M') continue; const o = parti[p] ||= { n: 0, vant: 0 }; o.n++; if ((x === 'F') === !!v[2]) o.vant++; }
  const desc = m => [...m].sort((a, b) => b[1] - a[1]);
  return { saker: S, apne: S.filter(s => !s.s), ferdig: sist(S.filter(s => s.s)), sp, tell: desc(tell), hos: desc(hos), kom: [...kom.values()].sort((a, b) => b.apne - a.apne || b.n - a.n), vot: [...V.values()].sort((a, b) => b.v[0].localeCompare(a.v[0])), parti };
}
const TEMAL = 'eye-tema', temaList = () => { const L = store.get(TEMAL); return Array.isArray(L) ? L.filter(x => x && typeof x.q === 'string' && Array.isArray(x.ids)) : []; };
const temaNytt = (A, x) => { const b = sakBrief(A, x.q), har = new Set(x.ids); return b ? b.saker.filter(s => !har.has(String(s.id) + s.s)) : []; };
const sakForm = (q = '') => `<form class="kfind" data-sakf><input type="search" value="${esc(q)}" placeholder="Tema, for eksempel datasenter" aria-label="Hvilket tema gjelder det?" autocomplete="off" required><button type="submit" class="btn">Vis hvem som avgjør</button></form>
  <p class="meta">Prøv ${orList(['strøm og kraft', 'havbruk og fiske', 'bolig', 'sykehus og helse', 'datasentre og teknologi', 'innvandring'].map(t => `<a href="#sak-${encodeURIComponent(t)}">${esc(t)}</a>`))}.</p>`;
const sakLenke = id => `https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(id)}`;
const repLenke = r => `<a href="#rapport-p-${esc(r.h)}">${esc(r.navn)}</a> <span class="meta">${esc(short(r.parti))}</span>`;
async function sakView(q) {
  const v = $('v-sak'), h = location.hash;
  if (!q) { v.innerHTML = `<h1>Hvem avgjør saken din?</h1><p class="lede">Skriv et tema. Du får ett ark med sakene som ligger på Stortinget nå, hvem som har dem, hvordan partiene har stemt før, og hva som skal til for flertall.</p>${sakForm()}${proNote()}`; return; }
  v.innerHTML = '<p class="loading">Leser sakene på Stortinget …</p>';
  const [A, R, PA] = await Promise.all([loadSaker(), loadRadar().catch(() => null), loadPaav()]); if (location.hash !== h) return;
  const b = sakBrief(A, q), ord = temaOrd(q), T = q.charAt(0).toUpperCase() + q.slice(1);
  if (!b || (!b.saker.length && !b.sp.length)) { v.innerHTML = `<h1>${esc(T)}</h1><p>${A.saker.length ? 'Fant ingen saker eller spørsmål om dette i denne stortingsperioden. Prøv et kortere ord, eller flere ord med komma mellom.' : 'Sakene kunne ikke hentes akkurat nå. Prøv igjen om litt.'}</p>${sakForm(q)}`; return; }
  const K = b.kom[0], medl = K ? reps.filter(r => (r.kom || []).includes(K.id) || (r.kom || []).some(k => D.kom?.[k] === K.navn)) : [], tell = new Map(b.tell), ids = new Set(b.saker.map(s => String(s.id)));
  const RS_ = (R?.saker || []).filter(s => (s.ider || [s.id]).some(i => ids.has(String(i)))), egne = new Map();
  for (const s of RS_) for (const p of s.pers || []) if (byId[p.id]) { const o = egne.get(p.id) || new Set(); for (const i of p.int || []) o.add(i.sel); egne.set(p.id, o); }
  const HR = temaHoringer(PA, q, new Set(b.saker.filter(s => !budSak(s.t, q)).map(s => String(s.id)))).filter(h => !budSak(h.t, q)), FR = frister({ horinger: HR }, naaOslo()), LX = lobbyIdx(PA), org = new Map(); for (const h of HR) for (const i of h.o || []) org.set(i, (org.get(i) || 0) + 1);
  const OL = [...org].sort((a, b) => b[1] - a[1] || LX.L[a[0]].n.localeCompare(LX.L[b[0]].n, 'nb')), orgL = ([i, n]) => lobLenke(LX.L[i]) + (n > 1 ? ` (${n})` : '');
  const vent = (PA.ventet || []).filter(s => temaRe(q).test(s.t)), priv = HR.reduce((a, h) => a + (h.a || 0), 0);
  const seter = Object.fromEntries(PORDER().map(p => [p, reps.filter(r => r.parti === p).length]).filter(([, n]) => n)), fulgt = temaList().some(x => x.q === q);
  const statsr = b.hos.slice(0, 3).map(([m, n]) => { const g = govs.find(g => m && g.tittel && g.tittel.toLowerCase() === m.toLowerCase()); return `${g ? `${esc(g.navn)} (${esc(m.toLowerCase())})` : esc(m.toLowerCase())}, ${pl(n, 'spørsmål', 'spørsmål')}`; });
  const snakk = snakkMed(b, A, reps, new Map([...egne].map(([k, v]) => [k, [...v]]))).slice(0, 6), al = allianser(b, S()?.enighet), ids2 = new Set(b.saker.filter(s => !budSak(s.t, q)).map(s => String(s.id))), avv = (A.avv || []).filter(x => byId[x[0]] && ids2.has(String(x[1]))).sort((x, y) => y[2].localeCompare(x[2])), tett = b.vot.filter(({ v }) => Math.abs(v[3] - v[4]) < 10).length;
  const sakLi = s => `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${[s.k || (s.s ? '' : 'Ikke fordelt til en komité ennå'), s.d && sdate(s.d)].filter(Boolean).map(esc).join(', ')}${s.o?.length ? `. Saksordfører: ${s.o.map(i => byId[i]).filter(Boolean).map(r => `${esc(r.navn)} (${esc(short(r.parti))})`).join(', ')}` : ''}</span></li>`;
  const mer = (L, n, f) => `<ul class="rapl sakl">${L.slice(0, n).map(f).join('')}</ul>${L.length > n ? `<details class="kd1"><summary>Vis ${L.length - n} til</summary><ul class="rapl sakl">${L.slice(n, n + 150).map(f).join('')}</ul></details>` : ''}`;
  v.innerHTML = `<article class="rap"><header><p class="meta">Hvem avgjør, ${esc(new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }))}</p><h1>${esc(T)}</h1>
  <p class="lede">${b.apne.length ? `${pl(b.apne.length, 'sak ligger', 'saker ligger')} på Stortinget nå.` : 'Ingen saker ligger på Stortinget akkurat nå.'}${K ? ` ${K.apne ? (K.apne === b.apne.length ? `${esc(K.navn)} har ${K.apne === 1 ? 'den' : 'alle'}.` : K.apne > 1 ? `${esc(K.navn)} har flest av dem.` : '') : `${esc(K.navn)} har hatt de fleste sakene.`}` : ''}${b.tell.length && byId[b.tell[0][0]] ? ` ${esc(byId[b.tell[0][0]].navn)} (${esc(short(byId[b.tell[0][0]].parti))}) spør oftest om temaet.` : ''}</p>
  <p class="rapa"><button type="button" class="btn" data-rprint>Lagre som PDF</button><button type="button" class="linkbtn" data-sakfo="${esc(q)}">${fulgt ? 'Slutt å følge temaet' : 'Følg temaet'}</button><button type="button" class="linkbtn" data-sakcsv="${esc(q)}">Regneark (CSV)</button><a href="#sak">Nytt tema</a></p>${TEMA[q.toLowerCase()] ? `<p class="meta">Vi leter etter: ${esc(ord.join(', '))}.</p>` : ''}</header>
  ${snakk.length ? `<section><h2>Snakk med disse først</h2><ol class="rapl snakk">${snakk.map(x => `<li>${repLenke(x.r)}<span class="meta">${esc(x.g.join(', ').replace(/^./, c => c.toUpperCase()))}.${x.egne?.length ? ` Egne interesser: ${esc(names(x.egne, 2))}.` : ''}</span></li>`).join('')}</ol><p class="meta">Rekkefølgen bygger på hvem som leder saken, sitter i komiteen og spør om temaet.</p></section>` : ''}
  ${FR.length ? `<section><h2>Frister du må rekke</h2>${fristUl(FR.slice(0, 6))}${FR.length > 6 ? `<p><a href="#frister">Alle frister</a></p>` : ''}</section>` : ''}
  ${b.apne.length ? `<section><h2>Dette kan du påvirke nå</h2>${mer(b.apne, 8, sakLi)}</section>` : ''}
  ${medl.length ? `<section><h2>De som har saken: ${esc(K.navn)}</h2><p class="meta">Komiteen skriver innstillingen før Stortinget stemmer. Tallet viser hvor mange spørsmål medlemmet har stilt om temaet.</p><ul class="rapl sakm">${[...medl].sort((a, b) => (tell.get(b.id) || 0) - (tell.get(a.id) || 0) || a.navn.localeCompare(b.navn, 'nb')).map(r => `<li><span>${repLenke(r)}${egne.get(r.id)?.size ? `<span class="meta">Egne interesser: ${esc(names([...egne.get(r.id)], 3))}</span>` : ''}</span>${tell.get(r.id) ? `<b class="n">${nf(tell.get(r.id))}</b>` : ''}</li>`).join('')}</ul></section>` : ''}
  <section class="noprint"><h2>Får du flertall?</h2><p>Trykk på partiene du tror er med. Det trengs ${nf(Math.floor(reps.length / 2) + 1)} av ${nf(reps.length)}.</p><div class="flr" role="group" aria-label="Partier som er med">${Object.entries(seter).map(([p, n]) => `<button type="button" data-flp="${p}" data-n="${n}" aria-pressed="false" style="--pc:${col(p)}"><b>${esc(short(p))}</b> ${n}</button>`).join('')}</div><div class="flb" aria-hidden="true"><i id="flI"></i></div><p id="flT" aria-live="polite">Ingen partier valgt.</p></section>
  ${b.vot.length ? `<section><h2>Slik har partiene stemt før</h2><p>${Object.entries(b.parti).filter(([, x]) => x.n >= 3).sort((x, y) => y[1].vant / y[1].n - x[1].vant / x[1].n).map(([p, x]) => `${esc(short(p))} ${nf(x.vant)} av ${nf(x.n)}`).join(', ').replace(/^/, 'Så ofte endte det slik partiet stemte: ') || 'For få voteringer til å si noe om mønsteret'}.${tett ? ` ${nf(tett)} av ${nf(b.vot.length)} voteringer ble avgjort med under ti stemmer.` : ''}</p>${al.length ? `<h3>Uvanlige allianser</h3><ul class="rapl">${al.slice(0, 4).map(x => `<li>${esc(short(x.a))} og ${esc(short(x.b))} stemte likt i ${x.her} % av voteringene om temaet. Ellers er det ${num(x.van)} %.</li>`).join('')}</ul>` : ''}
  ${mer(b.vot, 6, ({ s, v }) => { const f = PORDER().filter(p => v[5][p] === 'F'), m = PORDER().filter(p => v[5][p] === 'M'); return `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${esc(temaTxt(v[1]).replace(/\.$/, ''))}, ${sdate(v[0])}</span><span><b class="${v[2] ? 'k' : 's'}">${v[2] ? 'Vedtatt' : 'Forkastet'}</b> ${nf(v[3])}–${nf(v[4])}. ${f.length ? `For: ${f.map(p => esc(short(p))).join(', ')}. ` : ''}${m.length ? `Mot: ${m.map(p => esc(short(p))).join(', ')}.` : ''}</span></li>`; })}</section>` : ''}
  ${avv.length ? `<section><h2>Stemte mot eget parti</h2><ul class="rapl sakl">${avv.slice(0, 8).map(x => avvLi(x, A)).join('')}</ul><p class="meta">${AVVNOTE}</p></section>` : ''}
  ${b.tell.length ? `<section><h2>De som bryr seg mest</h2><ul class="rapl sakm">${b.tell.filter(([i]) => byId[i]).slice(0, 10).map(([i, n]) => { const l = b.sp.find(x => x[0] === i); return `<li><span>${repLenke(byId[i])}<span class="meta">Sist, ${sdate(l[1])}: <a href="${url(qUrl({ t: l[3], id: l[4] }))}" rel="noopener">${esc(cut(l[5], 170))}</a></span></span><b class="n">${nf(n)}</b></li>`; }).join('')}</ul><p class="meta">Antall spørsmål om temaet til regjeringen i denne stortingsperioden.${statsr.length ? ` Mest spurt: ${statsr.join('; ')}.` : ''}</p></section>` : ''}
  ${vent.length ? `<section><h2>Varslet av regjeringen</h2><ul class="rapl sakl">${vent.map(s => `<li>${esc(s.t)}<span class="meta">${esc(s.dep)}, varslet til ${esc(s.m)}</span></li>`).join('')}</ul></section>` : ''}
  ${OL.length ? `<section><h2>Hvem andre prøver å påvirke</h2><p>${OL.slice(0, 10).map(orgL).join(', ')}.</p>${OL.length > 10 ? `<details class="kd1"><summary>Vis ${nf(Math.min(80, OL.length - 10))} til</summary><p>${OL.slice(10, 90).map(orgL).join(', ')}.</p></details>` : ''}<p class="meta">Har gitt innspill eller møtt på høring i ${pl(HR.filter(h => hAnt(h)).length, 'høring', 'høringer')} om temaet.${priv ? ` I tillegg kommer ${pl(priv, 'innsender', 'innsendere')} uten organisasjonsnavn.` : ''}</p></section>` : ''}
  ${b.ferdig.length ? `<section><h2>Avgjort tidligere i perioden</h2>${mer(b.ferdig, 5, sakLi)}</section>` : ''}
  <section><h2>Kilder og forbehold</h2><p>Stortingets åpne data (saker, voteringer, spørsmål), interesseregisteret og høringslistene, lest ${esc(date(D.hentet, true))}. Sakene er funnet på ord i tittel og emne, så noen kan mangle, og noen kan handle om noe annet. Partiene kan stemme annerledes enn før. Voteringene er de Maktkartet har hentet, ikke alle i perioden.${/budsjett/i.test(q) ? '' : ' Statsbudsjettet handler om alt, så stemmene og høringene om det er holdt utenfor her.'}</p></section></article>`;
  document.title = `${T}: hvem avgjør? – Maktkartet`;
}
function flertall() {
  const B = [...document.querySelectorAll('[data-flp]')], on = B.filter(b => b.getAttribute('aria-pressed') === 'true'), n = on.reduce((a, b) => a + +b.dataset.n, 0), tot = reps.length, m = Math.floor(tot / 2) + 1;
  $('flI').style.width = `${100 * n / tot}%`; $('flI').parentElement.classList.toggle('ok', n >= m);
  const rest = B.filter(b => !on.includes(b) && n + +b.dataset.n >= m).map(b => b.querySelector('b').textContent);
  $('flT').innerHTML = !n ? 'Ingen partier valgt.' : n >= m ? `<b>Flertall.</b> ${nf(n)} av ${nf(tot)} mandater, ${nf(n - m)} mer enn nødvendig.` : `${nf(n)} av ${nf(tot)} mandater. Mangler ${nf(m - n)}.${rest.length ? ` ${esc(orList(rest))} alene ville gitt flertall.` : ' Du trenger minst to partier til.'}`;
}
/** Lagrer eller fjerner temaet på kontoen, hvis du er logget inn. */
const temaKonto = (q, on) => KO.s ? (on ? api('temaer', { method: 'POST', headers: { prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify({ tema: q, ord: temaOrd(q).join(', ').slice(0, 400) }) }) : api(`temaer?tema=eq.${encodeURIComponent(q)}`, { method: 'DELETE' })).catch(() => null) : null;
async function temaToggle(q, btn) {
  const L = temaList(), i = L.findIndex(x => x.q === q); if (i >= 0) L.splice(i, 1); else { const b = sakBrief(await loadSaker(), q); L.unshift({ q, t: new Date().toISOString(), ids: b.saker.map(s => String(s.id) + s.s) }); }
  store.set(TEMAL, L.length ? L.slice(0, 30) : null); temaKonto(q, i < 0); if (btn) btn.textContent = i >= 0 ? 'Følg temaet' : 'Slutt å følge temaet';
}
/** Temaene du følger, med det som er nytt siden sist. Vises på vaktlisten. */
async function temaHtml() {
  const L = temaList(); if (!L.length) return ''; const [A, PA] = await Promise.all([loadSaker(), loadPaav()]);
  return L.map(x => { const N = temaNytt(A, x), FR = frister({ horinger: temaHoringer(PA, x.q, new Set((sakBrief(A, x.q)?.saker || []).map(s => String(s.id)))) }, naaOslo()).slice(0, 4); return `<section class="block vk"><div class="bh"><h2><a href="#sak-${encodeURIComponent(x.q)}">${esc(x.q.charAt(0).toUpperCase() + x.q.slice(1))}</a></h2><button type="button" class="linkbtn" data-sakfo="${esc(x.q)}">Fjern</button></div>${N.length ? `<ul class="rapl">${N.slice(0, 20).map(s => `<li><b>${s.s ? 'Avgjort.' : 'Ny sak.'}</b> <a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a></li>`).join('')}</ul><p><button type="button" class="linkbtn" data-sakfs="${esc(x.q)}">Marker som sett</button></p>` : `<p>Ingen nye saker siden ${esc(date(x.t, true))}.</p>`}${FR.length ? `<h3>Frister</h3>${fristUl(FR)}` : ''}</section>`; }).join('');
}
async function sakClick(e) {
  const f = e.target.closest('[data-flp]'), t = e.target.closest('[data-sakfo]'), s = e.target.closest('[data-sakfs]'), c = e.target.closest('[data-sakcsv]');
  if (f) { f.setAttribute('aria-pressed', String(f.getAttribute('aria-pressed') !== 'true')); flertall(); }
  if (t) { await temaToggle(t.dataset.sakfo, t); if (location.hash === '#vakt') vaktView(); }
  if (s) { const q = s.dataset.sakfs, L = temaList().filter(x => x.q !== q); store.set(TEMAL, L.length ? L : null); await temaToggle(q); vaktView(); }
  if (c) { const b = sakBrief(await loadSaker(), c.dataset.sakcsv); csvSave([['type', 'tittel', 'komite_eller_representant', 'status', 'dato', 'lenke'], ...b.saker.map(s => ['sak', s.t, s.k || '', s.s ? 'avgjort' : 'til behandling', s.d, sakLenke(s.id)]), ...b.sp.map(x => ['spørsmål', x[5], byId[x[0]]?.navn || '', SAK.til[x[2]] || '', x[1], qUrl({ t: x[3], id: x[4] })])], slug(c.dataset.sakcsv)); }
}
/** Til bakgrunnsrapporten om en politiker: hva personen spør om, og sakene han eller hun leder arbeidet med. */
function repSaker(A, id) { return { avv: (A.avv || []).filter(x => x[0] === id).sort((a, b) => b[2].localeCompare(a[2])), ord: A.saker.filter(s => s.o?.includes(id)).sort((a, b) => a.s - b.s || (b.d || '').localeCompare(a.d || '')), sp: A.sp.filter(x => x[0] === id).sort((a, b) => b[1].localeCompare(a[1])) }; }

/* ---------- Pro: det de færreste ser. Avvikere, uvanlige allianser, hvem du bør snakke med, og temaer på vei opp ---------- */
/** Hvem du bør snakke med først om et tema, med grunnene. Ren funksjon. */
function snakkMed(b, A, folk, egne = new Map()) {
  const apneKom = new Set(b.apne.map(s => s.ki).filter(Boolean)), tell = new Map(b.tell), ids = new Set(b.saker.map(s => String(s.id))), ut = [];
  for (const r of folk) {
    const nu = b.apne.filter(s => s.o?.includes(r.id)), for_ = b.ferdig.filter(s => s.o?.includes(r.id)), n = tell.get(r.id) || 0, kom = (r.kom || []).some(k => apneKom.has(k)), av = (A.avv || []).filter(x => x[0] === r.id && ids.has(String(x[1]))).length;
    const p = nu.length * 6 + for_.length * 2 + Math.min(n, 6) + (kom ? 3 : 0) + Math.min(av, 2) * 2; if (p < 3) continue;
    const g = []; if (nu.length) g.push(nu.length === 1 ? `saksordfører for «${cut(nu[0].t, 70)}»` : `saksordfører for ${nu.length} åpne saker`); if (kom && !nu.length) g.push('sitter i komiteen som har saken'); if (n) g.push(`har stilt ${pl(n, 'spørsmål', 'spørsmål')} om temaet`); if (for_.length) g.push(`ledet ${pl(for_.length, 'tidligere sak', 'tidligere saker')}`); if (av) g.push(`har stemt mot eget parti ${av === 1 ? 'én gang' : av + ' ganger'} her`);
    ut.push({ r, p, g, egne: egne.get(r.id) });
  }
  return ut.sort((a, b) => b.p - a.p || a.r.navn.localeCompare(b.r.navn, 'nb'));
}
/** Partier som stemmer mye oftere (eller sjeldnere) likt om temaet enn de pleier. */
function allianser(b, enighet, min = 8, gap = 15) {
  const P = [...new Set(b.vot.flatMap(({ v }) => Object.keys(v[5])))], ut = [];
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { let n = 0, lik = 0; for (const { v } of b.vot) { const x = v[5][P[i]], y = v[5][P[j]]; if ((x === 'F' || x === 'M') && (y === 'F' || y === 'M')) { n++; if (x === y) lik++; } } const van = enighet?.[P[i]]?.[P[j]]; if (n >= min && van != null && Math.abs(100 * lik / n - van) >= gap) ut.push({ a: P[i], b: P[j], n, her: Math.round(100 * lik / n), van }); }
  return ut.sort((x, y) => Math.abs(y.her - y.van) - Math.abs(x.her - x.van));
}
const IKKETEMA = /(?:elt|ske|ende|lige|lig|isk|iske)$/; // tilleggsord: generelt, ukrainske, gjeldende, årlig
const TOMORD = new Set('kommer handler prosessen prosess skjer konkrete konkret planlegger planer raskt snarest vurdere vurderer vurdering foreta bidra bidrar grep viste vist fullmakt fullmakta fullmakten budsjettforlik budsjettforliket budsjettenighet enighet enigheten enigheita program programmet stortingsprogram grunnlag grunnlaget oversikt overslag effekt effekten betydning redegjøre redegjørelse regjeringen regjeringens statsråden ministeren norske norsk norge nordmenn mellom under etter blant andre andres ulike flere mange første gjennom hvordan hvorfor hvilke tiltak oppfølging status ordning ordningen ordninger spørsmål konsekvenser knyttet bruk bruken endring endringer behov behovet manglende videre personer kommuner kommunen kommunene kommune kommunal statlig statlige offentlig offentlige arbeid arbeidet situasjonen utvikling innen forbindelse forhold forslag krav kravet tilgang sikre sikring økonomisk økonomiske konsekvensene ansvar bedre større mindre barn unge folk mulig mulighet regler reglene vedtak nasjonal nasjonale nasjonalt midler støtte tilskudd behandling plan planer planen rapport rapporten avtale avtalen system systemet svar praksis innføring gjennomføring finansiering vurdering kostnader forskrift lovverk rettigheter tjenester tjenesten hensyn januar februar mars april juni juli august september oktober november desember neste inngå inngår utvikle utvikler utviklet siste senere tidligere følge følger ifølge gjøre gjort finne finnes legge legges mener mente statsminister statsministeren arbeiderpartiet høyre venstre fremskrittspartiet senterpartiet stortinget representanten statsbudsjettet budsjett budsjettet forklare redegjøre vurdere innebærer igangsette bidra konkrete konkret helt videreføre uttalt opplyser fremgår prosent millioner milliarder kroner innbyggere unntak unntaket avvik avviket trekke trekkes vurdert samtidig derfor likevel allerede dersom hvilken nylig viktig viktige store stort hverandre'.split(' '));
/** Ord politikerne har begynt å spørre om: mange spørsmål siste 30 dager mot det vanlige de tre månedene før. */
function paaVeiOpp(A, naa = null) {
  const siste = naa || A.sp.reduce((a, x) => (x[1] > a ? x[1] : a), ''); if (!siste) return [];
  const dag = n => new Date(Date.parse(siste) - n * 864e5).toISOString().slice(0, 10), d30 = dag(30), d120 = dag(120), m = new Map();
  // Står ordet med «å» foran, er det et verb og ikke et tema
  const verb = new Set(A.sp.flatMap(x => x[1] > d120 ? [...x[5].toLowerCase().matchAll(/(?<![a-zæøå])å (?:ikke )?([a-zæøå]{4,})/g)].map(m => m[1]) : []));
  for (const x of A.sp) { if (x[1] <= d120 || x[1] > siste) continue; const ny = x[1] > d30;
    for (const w of new Set((x[5].toLowerCase().match(/[a-zæøå][a-zæøå-]{4,}/g) || []))) { if (TOMORD.has(w) || verb.has(w) || IKKETEMA.test(w) || /minister(en|ens)?$|statsråd/.test(w)) continue; const k = w.replace(/(?:ene|ane|ens|ets|en|et|er|ar|a|e|s)$/, ''); if (k.length < 4) continue; const o = m.get(k) || { ord: new Map(), ny: 0, gml: 0, hvem: new Set(), sp: [] }; o.ord.set(w, (o.ord.get(w) || 0) + 1); if (ny) { o.ny++; o.hvem.add(x[0]); o.sp.push(x); } else o.gml++; m.set(k, o); } }
  const L = [...m.values()].map(o => ({ ...o, w: [...o.ord].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0], x: o.ny / (o.gml / 3 + 1) })).filter(o => o.ny >= 4 && o.hvem.size >= 3 && o.x >= 1.8 && o.gml < 9).sort((a, b) => b.x * Math.sqrt(b.ny) - a.x * Math.sqrt(a.ny));
  // To ord fra de samme spørsmålene er samme tema
  const ut = []; for (const o of L) { const s = new Set(o.sp.map(x => x[4])); if (ut.some(u => (o.w.length > 9 && u.w.slice(0, 8) === o.w.slice(0, 8)) || u.sp.filter(x => s.has(x[4])).length > Math.min(u.sp.length, s.size) / 2)) continue; ut.push(o); if (ut.length >= 10) break; }
  return ut;
}
const avvLi = (x, A, navn = true) => { const r = byId[x[0]], s = A.saker.find(s => String(s.id) === String(x[1])); return `<li>${navn && r ? `<span>${repLenke(r)} stemte ${x[4] === 'F' ? 'for' : 'mot'}, partiet ${x[4] === 'F' ? 'mot' : 'for'}</span>` : `<span>Stemte ${x[4] === 'F' ? 'for' : 'mot'}, partiet ${x[4] === 'F' ? 'mot' : 'for'}</span>`}<span class="meta">${s ? `<a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a>. ` : ''}${esc(temaTxt(x[3]).replace(/\.$/, ''))}, ${sdate(x[2])}</span></li>`; };
const AVVNOTE = 'Regnet ut av stemmene til hver representant. Noen avvik er feiltrykk som rettes muntlig i salen, så sjekk referatet før du bruker det.';
/** Kjøp samlet per person og selskap. Samme beløp i samme selskap samme dag er én handel meldt for flere personer. */
function storeKjop(L, min = 5e6) {
  const m = new Map(), en = new Map();
  for (const x of L) { const k = [x.sel, x.d, x.ver].join('|'), o = en.get(k); if (o) { if (x.navn && !o.hvem.includes(x.navn)) o.hvem.push(x.navn); } else en.set(k, { ...x, hvem: x.navn ? [x.navn] : [] }); }
  for (const x of en.values()) { const k = [x.sel, x.via || '', x.hvem.join('+')].join('|'), o = m.get(k); if (o) { o.ver += x.ver; o.n++; if (x.d > o.d) o.d = x.d; } else m.set(k, { ...x, n: 1 }); }
  return [...m.values()].filter(x => x.ver >= min).sort((a, b) => b.ver - a.ver);
}
/** Listene bak dagens funn: [nøkkel, tittel, antall, innhold]. De som er tomme, er ikke med. */
async function funnMer() {
  const [A, R, PA] = await Promise.all([loadSaker(), loadRadar().catch(() => null), loadPaav()]);
  const FR = frister(PA, naaOslo()).filter(x => x.type !== 'horing' && x.d <= naaOslo(Date.now() + 14 * DAY)), HV = PA.horinger.filter(h => hAnt(h) >= 10 && h.d >= naaOslo(Date.now() - 45 * DAY) && !/^statsbudsjettet/i.test(h.t)).sort((a, b) => hAnt(b) - hAnt(a)).slice(0, 6), LX = lobbyIdx(PA);
  const dag = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10), opp = paaVeiOpp(A), avv = (A.avv || []).filter(x => byId[x[0]]).sort((a, b) => b[2].localeCompare(a[2])), nye = A.saker.filter(s => !s.s && !erSpm(s) && s.d >= dag(21)).sort((a, b) => b.d.localeCompare(a.d));
  const uten = nye.filter(s => !s.o?.length), naer = (R?.saker || []).filter(s => s.nær && s.d >= dag(60)).slice(0, 6), store = storeKjop((D.innside || []).filter(x => x.k === 'K' && x.ver && x.d >= dag(21))).slice(0, 6);
  const topp = new Map(); for (const x of avv) topp.set(x[0], (topp.get(x[0]) || 0) + 1);
  return [
    ['temaer', 'Temaer på vei opp', opp.length, () => `<p class="meta">Ord representantene har spurt mye mer om de siste 30 dagene med spørsmål enn i månedene før.</p><ul class="rapl sakm tema">${opp.map(o => `<li><span><a href="#sak-${encodeURIComponent(o.w)}">${esc(o.w.charAt(0).toUpperCase() + o.w.slice(1))}</a><span class="meta">${pl(o.hvem.size, 'representant', 'representanter')} fra ${esc(orList([...new Set([...o.hvem].map(i => byId[i]?.parti).filter(Boolean))].map(short), 'og'))}. Sist: ${esc(cut(o.sp.sort((a, b) => b[1].localeCompare(a[1]))[0][5], 170))}</span></span><b class="n">${nf(o.ny)}<small>${o.gml < 3 ? 'nesten ingen før' : `før: ${nf(Math.round(o.gml / 3))} i måneden`}</small></b></li>`).join('')}</ul>`],
    ['nye', 'Nye saker uten saksordfører ennå', uten.length, () => `<p class="meta">Her er det tidligst mulig å ta kontakt med komiteen.</p><ul class="rapl sakl">${uten.slice(0, 100).map(s => `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${esc([s.k || 'Ikke fordelt til en komité ennå', sdate(s.d)].join(', '))}</span></li>`).join('')}</ul>`],
    ['frister', 'Frister de neste to ukene', FR.length, () => `${fristUl(FR)}<p><a href="#frister">Alle frister og høringer</a></p>`],
    ['horinger', 'Høringer med mange innspill', HV.length, () => `<p class="meta">Høringer de siste seks ukene som mange har brydd seg om.</p><ul class="rapl sakm tema">${HV.map(h => `<li><span><a href="${horUrl(h.id)}" rel="noopener">${esc(h.t)}</a><span class="meta">${esc(h.k)}${h.o?.length ? `. Blant andre ${orList(h.o.slice(0, 3).map(i => lobLenke(LX.L[i])), 'og')}` : ''}</span></span><b class="n">${nf(hAnt(h))}</b></li>`).join('')}</ul>`],
    ['avvik', 'Stemte mot eget parti', avv.length, () => `<ul class="rapl sakl">${avv.slice(0, 150).map(x => avvLi(x, A)).join('')}</ul>${topp.size > 1 ? `<p>Oftest siden ${esc(date(avv.at(-1)[2], true))}: ${[...topp].filter(([i]) => byId[i]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([i, n]) => `${repLenke(byId[i])} ${nf(n)}`).join(', ')}.</p>` : ''}<p class="meta">${AVVNOTE}</p>`],
    ['votering', 'Aksjehandel tett på votering', naer.length, () => `<p class="meta">De siste 60 dagene. Et treff betyr ikke at noe er galt.</p><ul class="rapl sakl">${naer.map(s => `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${esc(names(s.pers.filter(p => p.naer != null && p.naer <= 30).map(p => byId[p.id]?.navn).filter(Boolean), 3))}. ${s.d ? sdate(s.d) : ''}</span></li>`).join('')}</ul><p><a href="#radar">Alle i habilitetsradaren</a></p>`],
    ['kjop', 'Store kjøp fra innsiden', store.length, () => `<p class="meta">Ledere, styremedlemmer og deres nærstående som har kjøpt aksjer i selskapet for minst fem millioner kroner de siste tre ukene.</p><ul class="rapl sakm tema">${store.map(x => `<li><span>${x.hvem.length > 1 ? orList(x.hvem.map(insiderLink), 'og') : hvemHandlet(x)}<span class="meta">${stockLink(x.sel)}, ${x.n > 1 ? `${x.n} kjøp, sist ` : ''}${sdate(x.d)}</span></span><b class="n">${kr(x.ver)} kr</b></li>`).join('')}</ul>`],
  ].filter(x => x[2]).map(([k, t, n, f]) => [k, t, n, safe(f, '')]);
}

/* ---------- sjekk en liste ---------- */
const csvSave = (rows, navn) => { const c = x => { let s = String(x ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `maktkartet-${navn}-${new Date().toISOString().slice(0, 10)}.csv`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
const nameKey = s => String(s).toLowerCase().normalize('NFC').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
/** Slår opp en liste med navn og org.nr. «sikker» = hele navnet stemmer, «mulig» = fornavn og etternavn stemmer, men mellomnavn skiller. */
/** «Yara» og «Nordic Semiconductor» → børsselskapet, når bare ett passer. */
function kortSel(g, q) { const st = typeof stockByName === 'function' && !/^\S+\s+\S+\s+\S+\s/.test(q) && stockByName(q), n = st && [...g.nodes.values()].find(x => x.sk === st.k); return n ? [n] : null; }
function checkList(g, text) {
  const byName = new Map(), byEnds = new Map(), byCo = new Map(), kort = new Map(), nr = new Map(), push = (m, k, n) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(n); };
  for (const n of g.nodes.values()) { push(byName, nameKey(n.navn), n); if (KPERS(n.t)) { const w = nameKey(n.navn).split(' '); if (w.length > 1) push(byEnds, w[0] + ' ' + w.at(-1), n); } else { push(byCo, coKey(n.navn), n); const f = n.navn.match(/\(([A-ZÆØÅ]{2,8})\)$/)?.[1]; if (f) push(kort, f, n); if (n.tick && n.tick !== f) push(kort, n.tick, n); if (/\sSF$/.test(n.navn)) push(kort, coKey(n.navn.slice(0, -3)), n); } if (n.nr) nr.set(n.nr, n); }
  const items = [...new Set(String(text).split(/[\n;\t]+/).map(s => s.trim()).filter(s => s.length > 1))].slice(0, 300);
  return items.map(q => { const d = q.replace(/\s/g, ''); if (/^\d{9}$/.test(d)) { const n = nr.get(d); return { q, hits: n ? [n] : [], s: n ? 'sikker' : '' }; }
    const k = nameKey(q.replace(/^(.+?),\s*(.+)$/, (m, a, b) => /\b(as|asa|sa|ab|plc|ltd)\b/i.test(b) ? m : `${b} ${a}`)), w = k.split(' ');
    const co = byName.get(k) || byCo.get(coKey(q)), kt = kort.get(q.trim()) || kort.get(coKey(q)), form = /\s(?:AS|ASA|SF|SA|HF|KF)$/i.test(q);
    // «DNB» er både et gammelt holdingselskap og børskoden til banken, og «Statkraft» er både et SF og et AS. Uten selskapsform velges det med flest koblinger.
    if (kt && !form && (!co || !KPERS(co[0].t))) { const n = [...new Set([...kt, ...(co || [])])].sort((a, b) => b.deg - a.deg)[0]; return { q, hits: [n], s: 'sikker' }; }
    const ex = co || kt || kortSel(g, q); if (ex) return { q, hits: ex, s: ex.length > 1 ? 'mulig' : 'sikker' };
    const m = w.length > 1 && byEnds.get(w[0] + ' ' + w.at(-1)); return m ? { q, hits: m, s: 'mulig' } : { q, hits: [], s: '' }; });
}
/** Hvor de på listen møtes: noder som minst to av dem er koblet til (ikke parti, komité, staten eller Folketrygdfondet), og direkte koblinger. */
function meetings(g, nodes) {
  const inn = new Set(nodes.map(n => n.key)), at = new Map(), dir = new Set();
  for (const n of nodes) for (const e of g.adj.get(n.key) || []) { if (KWEAK.has(e.k)) continue; const o = e.a === n ? e.b : e.a; if (inn.has(o.key)) { dir.add(e); continue; } if (KT[o.t][2] === 'd' || o.t === 'parti') continue; if (!at.has(o.key)) at.set(o.key, new Map()); if (!at.get(o.key).has(n.key)) at.get(o.key).set(n.key, e); }
  return { dir: [...dir], at: [...at].filter(([, m]) => m.size > 1).map(([k, m]) => [g.nodes.get(k), m]).sort((a, b) => b[1].size - a[1].size || a[0].deg - b[0].deg) };
}
let CHK = null;
function sjekkView() {
  const v = $('v-sjekk'); if (v.dataset.ok) return; v.dataset.ok = '1';
  v.innerHTML = `<h1>Sjekk en liste</h1><p class="lede">Lim inn navn eller organisasjonsnumre, ett per linje. Opptil 300 om gangen. Listen sendes ikke noe sted, alt skjer i nettleseren din.</p>
  <form id="sjForm"><label class="sr" for="sjIn">Navn eller organisasjonsnumre</label><textarea id="sjIn" rows="8" spellcheck="false" autocomplete="off" placeholder="Ett navn per linje"></textarea><p class="rapa"><button type="submit" class="btn">Sjekk listen</button><button type="button" class="linkbtn" id="sjEx">Prøv med et eksempel</button></p></form><div id="sjOut" aria-live="polite"></div>${proNote()}`;
  $('sjForm').addEventListener('submit', async e => { e.preventDefault(); const t = $('sjIn').value; if (!t.trim()) return $('sjIn').focus(); $('sjOut').innerHTML = '<p class="meta">Sjekker …</p>'; const g = await proGraph(); sjekkRun(g, t); });
  v.addEventListener('click', async e => {
    if (e.target.id === 'sjEx') { const g = await proGraph(), x = strongest(g, 1)[0]; if (!x) return; const p = kGroups(g, x).filter(k => k.side === 'l').flatMap(k => k.rows.slice(0, 3).map(r => r[0].navn)); $('sjIn').value = [...new Set([...p.slice(0, 8), x.navn, 'Et navn som ikke finnes'])].join('\n'); sjekkRun(g, $('sjIn').value); }
    if (e.target.id === 'sjBrief') { BRF.t = $('sjIn').value; BRF.ny = 1; location.hash = 'brief'; }
    if (e.target.id === 'sjCsv' && CHK) csvSave([['søkt', 'treff', 'type', 'sikkerhet', 'koblinger', 'kort'], ...CHK.L.flatMap(r => r.hits.length ? r.hits.map(n => [r.q, n.navn, KT[n.t][3], r.s, n.sdeg, kSay(CHK.g, n)]) : [[r.q, '', '', 'ikke i kartet', '', '']])], 'liste');
  });
}
function sjekkRun(g, text) {
  const L = checkList(g, text), F = L.filter(r => r.hits.length), sure = [...new Set(L.filter(r => r.s === 'sikker').map(r => r.hits[0]))], M = meetings(g, sure); CHK = { g, L };
  $('sjOut').innerHTML = `<section class="block"><div class="bh"><h2>${nf(F.length)} av ${nf(L.length)} er i registrene over makt</h2>${F.length ? `<span class="rapa">${sure.length && sure.length <= 20 ? '<button type="button" class="linkbtn" id="sjBrief">Lag møtebrief</button>' : ''}<button type="button" class="linkbtn" id="sjCsv">Last ned (CSV)</button></span>` : ''}</div>
  ${F.length ? `<div class="tw"><table class="list nofold"><thead><tr><th>Navn</th><th>Det vi finner</th><th class="n hide-s">Koblinger</th></tr></thead><tbody>${F.flatMap(r => r.hits.map(n => `<tr><td>${kMark(n)} <a href="#rapport-${esc(n.key)}">${esc(n.navn)}</a>${r.s === 'mulig' ? `<div class="meta">Mulig treff på «${esc(r.q)}». Kan være en annen person.</div>` : ''}</td><td>${esc([KT[n.t][3], kSay(g, n, 3)].filter(Boolean).join('. '))}</td><td class="n hide-s">${nf(n.sdeg)}</td></tr>`)).join('')}</tbody></table></div>` : ''}
  ${L.length > F.length ? `<details class="kd1"><summary>${nf(L.length - F.length)} uten treff</summary><p>${L.filter(r => !r.hits.length).map(r => esc(r.q)).join(', ')}</p><p class="meta">Uten treff betyr bare at navnet ikke står i registrene vi følger over personer med makt. Det er ikke en kontroll av om personen er politisk eksponert.</p></details>` : ''}</section>
  ${M.dir.length || M.at.length ? `<section class="block"><div class="bh"><h2>Her møtes de</h2></div><ul class="rapl">${M.dir.slice(0, 40).map(e => `<li>${kSentence(e, x => `<b>${esc(x.navn)}</b>`, true)}</li>`).join('')}${M.at.slice(0, 40).map(([o, m]) => `<li><b>${esc(o.navn)}</b>: ${[...m].map(([k, e]) => { const s = kShort(e); return esc(g.nodes.get(k).navn) + (s ? ` (${esc(s)})` : ''); }).join(', ')}</li>`).join('')}</ul><p class="meta">Bygger bare på sikre treff.</p></section>` : sure.length > 1 ? '<p>Fant ingen selskaper der to av dem møtes.</p>' : ''}`;
}

/* ---------- Pro: møtebrief. Deltakerne i et møte inn, ett ark ut ---------- */
const IKKEDELTAKER = /^(?:møterom|teams|zoom|sted|tid|dato|rom|konferanserom)\b|^(?:konsern|administrerende |adm\.? ?|finans|kommunikasjons|avdelings|fag|salgs|drifts)?(?:sjef|direktør|dir\.?)$|^(?:daglig leder|styreleder|styremedlem|rådgiver|seniorrådgiver|partner|statssekretær|statsråd|stortingsrepresentant|leder|nestleder|prosjektleder|møteleder|referent|ap|h|frp|sp|sv|v|krf|mdg|r)$/i;
const POSTFELLES = new Set('gmail hotmail outlook live online icloud yahoo msn me proton protonmail kommune stortinget regjeringen dep com co'.split(' '));
/** Navnene i en møteinnkalling eller en liste. Tåler «Etternavn, Fornavn <epost>; …», nummererte lister og bare e-postadresser. Ren funksjon.
    Gir { q, alt, fra }: alt er en annen lesemåte når komma kan bety to ting, fra = 'post' når navnet er lest ut av e-postadressen. */
function deltakere(text) {
  const ut = new Map(), stor = w => w.charAt(0).toUpperCase() + w.slice(1), ta = (q, x = {}) => { q = q.replace(/\s+/g, ' ').replace(/^[\s.,:–-]+|[\s,:–-]+$/g, ''); if (/\s/.test(q)) q = q.replace(/^(?:konsernsjef|administrerende direktør|adm\.? ?dir\.?|daglig leder|styreleder|direktør|leder|rådgiver|seniorrådgiver|partner)\s+(?:i|for|hos)?\s*/i, ''); const k = nameKey(q); if (q.length > 1 && k && !ut.has(k) && !IKKEDELTAKER.test(q)) ut.set(k, { q, ...x }); };
  for (let bit of String(text).split(/[\n;]+|>\s*,/)) {
    bit = bit.replace(/^\s*(?:fra|til|kopi|from|to|cc|deltakere|deltagere|påkrevd|valgfritt|valgfri|required|optional|attendees|organizer|arrangør)\s*:/i, '').replace(/^\s*(?:\d{1,3}[.)]\s+|[-–•*]\s*)/, '');
    const post = bit.match(/([\w.+-]+)@([\w.-]+\.[a-z]{2,})/i), par = [...bit.matchAll(/\(([^)@]{2,60})\)/g)].map(m => m[1]);
    const navn = bit.replace(/<[^>]*(?:>|$)/g, ' ').replace(/[\w.+-]+@[\w.-]+/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/["«»]/g, ' ').trim();
    if (navn.replace(/[^\p{L}\d]/gu, '')) {
      const d = navn.split(/,(?!\s*(?:AS|ASA|SA|Inc|Ltd|LLC)\b)/).map(x => x.trim()).filter(Boolean);
      if (d.length === 2 && !/\s/.test(d[0]) && d[1].split(/\s+/).length <= 3) ta(`${d[1]} ${d[0]}`, { alt: d }); else d.forEach(x => ta(x));
    } else if (post) { const w = post[1].split(/[._+-]+/).filter(x => /^\p{L}{2,}$/u.test(x)); if (w.length > 1) ta(w.map(stor).join(' '), { fra: 'post' }); }
    par.forEach(x => ta(x));
    const firma = post?.[2].toLowerCase().split('.').at(-2); if (firma && firma.length > 2 && !POSTFELLES.has(firma)) ta(stor(firma), { fra: 'post' });
  }
  return [...ut.values()].slice(0, 60);
}
/** Temaene en representant spør mest om, av de vanlige temaene i Pro. */
const opptattAv = sp => Object.keys(TEMA).map(k => { const re = temaRe(k); return [k, sp.filter(x => re.test(x[5])).length]; }).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
const BRF = { t: '', om: '' };
function briefView() {
  const v = $('v-brief'); if (v.dataset.ok) { if (BRF.ny) { $('brIn').value = BRF.t; BRF.ny = 0; briefLag(); } return; } v.dataset.ok = '1';
  v.innerHTML = `<h1>Hvem skal du møte?</h1><p class="lede">Lim inn møteinnkallingen eller navnene. Du får ett ark om hvem de er, hva de er opptatt av, hva som er nytt, og hvor de møtes fra før.</p>
  <form id="brF" class="veif"><label for="brIn">Deltakerne</label><textarea id="brIn" rows="6" spellcheck="false" autocomplete="off" placeholder="Navn, selskaper eller hele deltakerlisten fra innkallingen">${esc(BRF.t)}</textarea><label for="brOm">Hva handler møtet om? <span class="meta">Valgfritt</span></label><input id="brOm" type="search" autocomplete="off" placeholder="For eksempel strøm, bolig eller skole"><p class="rapa"><button type="submit" class="btn">Lag møtebrief</button><button type="button" class="linkbtn" id="brEx">Prøv med et eksempel</button></p></form>
  <p class="meta noprint">Navnene du limer inn, forlater aldri nettleseren din.</p><div id="brO" aria-live="polite"></div>${proNote()}`;
  $('brF').addEventListener('submit', e => { e.preventDefault(); if (!$('brIn').value.trim()) return $('brIn').focus(); briefLag(); });
  v.addEventListener('click', async e => {
    if (e.target.id === 'brEx') { const [SK, PA] = await Promise.all([loadSaker(), loadPaav(), proGraph()]), b = sakBrief(SK, 'strøm og kraft'), re = temaRe('strøm og kraft'), LX = lobbyIdx(PA), org = new Map(); for (const h of PA.horinger) if (re.test(h.t)) for (const i of h.o || []) org.set(i, (org.get(i) || 0) + 1);
      const o = [...org].sort((a, b) => b[1] - a[1])[0]; const spør = b?.tell?.length ? b.tell : [...SK.sp.reduce((m, s) => m.set(s[0], (m.get(s[0]) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
      $('brIn').value = [...spør.filter(([i]) => byId[i]).slice(0, 2).map(([i]) => byId[i].navn), o && LX.L[o[0]].n, 'Equinor ASA'].filter(Boolean).join('\n'); $('brOm').value = 'strøm og kraft'; briefLag(); }
    if (e.target.id === 'brKop') kCopy([...$('brO').querySelectorAll('h1,h2,.lede,.rapl>li,.kfacts dt,.kfacts dd,section>p:not(.noprint)')].map(x => { const t = x.innerText.trim(); return x.matches('h2') ? `\n${t}` : x.matches('dt') ? `${t}:` : x.matches('dd') ? t.replace(/^/gm, '  ') : x.matches('li') ? `- ${t}` : t; }).join('\n'), e.target);
  });
  if (BRF.ny) { BRF.ny = 0; briefLag(); }
}
/** Det vi vet om én deltaker, som rader [merkelapp, innhold]. x = { SK, R, PA, A, om, fra (dato), K (org.nr. → leverandør) }. */
function briefRader(g, n, x) {
  const ut = [], ta = (k, h) => h && ut.push([k, h]), lenke = o => `<a href="#rapport-${esc(o.key)}">${esc(o.navn)}</a>`, re = x.om && temaRe(x.om), rep = n.t === 'pol' && byId[n.id], uten = t => { const p = esc(n.navn) + ' '; return t.startsWith(p) ? t.slice(p.length).replace(/^./, c => c.toUpperCase()) : t; };
  let vist = null, spurt = null; const RS = rep ? repSaker(x.SK, n.id) : null, LO = n.lob && x.PA ? lobbyIdx(x.PA).bySlug.get(n.lob) : null, spL = s => `<a href="${url(qUrl({ t: s[3], id: s[4] }))}" rel="noopener">${esc(cut(s[5], 140))}</a> <span class="meta">${sdate(s[1])}</span>`;
  const G = kGroups(g, n), kom = G.find(k => k.k === 'komite' && KPERS(n.t)); if (kom) ta('Komité', kom.rows.map(([o]) => esc(o.navn)).join(', '));
  if (re && RS) { const L = RS.sp.filter(s => re.test(s[5])), O = RS.ord.filter(s => re.test(s.t) || (s.e || []).some(e => re.test(e))); vist = O[0]; spurt = L[0]; ta(`Om ${x.om}`, [L.length && `Har stilt ${pl(L.length, 'spørsmål', 'spørsmål')}. Sist: ${spL(L[0])}`, O.length && `${O[0].s ? 'Har vært' : 'Er'} saksordfører${O.length > 1 ? ` i ${nf(O.length)} saker, sist` : ''}: <a href="${sakLenke(O[0].id)}" rel="noopener">${esc(cut(O[0].t, 110))}</a>`].filter(Boolean).join('<br>') || 'Har ikke spurt om dette i perioden.'); }
  if (re && LO) { const L = LO.H.filter(h => re.test(h.t)).sort((a, b) => b.d.localeCompare(a.d)); if (L.length) ta(`Om ${x.om}`, `Har gitt innspill i ${pl(L.length, 'høring', 'høringer')}. Sist: <a href="${horUrl(L[0].id)}" rel="noopener">${esc(cut(L[0].t, 110))}</a> <span class="meta">${sdate(L[0].d)}</span>`); }
  if (RS) {
    const T = opptattAv(RS.sp); if (T.length) ta('Spør mest om', T.map(([k, c]) => `<a href="#sak-${encodeURIComponent(k)}">${esc(k)}</a> (${nf(c)})`).join(', '));
    const nu = RS.ord.filter(s => !s.s), nu2 = nu.filter(s => s !== vist); if (nu2.length) ta('Saksordfører nå', nu2.slice(0, 3).map(s => `<a href="${sakLenke(s.id)}" rel="noopener">${esc(cut(s.t, 110))}</a>`).join('<br>'));
    if (nu[0]) x.tips.push([re && nu.some(s => re.test(s.t)) ? 0 : 1, `<b>${esc(n.navn)}</b> er saksordfører, og komiteen er ikke ferdig: <a href="${sakLenke(nu[0].id)}" rel="noopener">${esc(cut(nu[0].t, 120))}</a>`]);
    const sist = (re ? RS.sp.filter(s => re.test(s[5])) : RS.sp)[0]; if (sist && sist[1] >= x.fra) x.tips.push([re ? 0 : 2, `<b>${esc(n.navn)}</b> spurte regjeringen${re ? ' om dette' : ''} ${sdate(sist[1])}: <a href="${url(qUrl({ t: sist[3], id: sist[4] }))}" rel="noopener">${esc(cut(sist[5], 130))}</a>`]);
  }
  const gv = n.t === 'pol' && govById[n.id], mk = !gv && !KPERS(n.t) && moteKey(n.navn), MO = gv || mk ? (D.moter?.moter || []).filter(m => (gv ? moteHvem(m.hvem).some(g => g.id === n.id) : m.mot.some(o => moteKey(o) === mk))) : [];
  if (MO.length) ta(gv ? 'Har møtt' : 'Møter med statsråder', `<ul>${MO.slice(0, 4).map(m => `<li>${esc(gv ? names(m.mot, 3) : moteHvem(m.hvem).map(g => g.navn).join(' og ') || m.hvem)} <span class="meta"><a href="${url(m.u)}" rel="noopener">${sdate(m.d)}</a></span></li>`).join('')}</ul>${MO.length > 4 ? `<span class="meta">og ${nf(MO.length - 4)} til siden ${esc(date(D.moter.fra))}</span>` : ''}`);
  // Nytt: handler, flagging, innspill, kontrakter og spørsmål siden datoen
  const nytt = (g.adj.get(n.key) || []).filter(e => e.d && e.d >= x.fra && e.k !== 'horing' && !(e.k === 'mote' && MO.length) && !(e.k === 'kontrakt' && KON?.levNr.has(String(n.nr)))).map(e => [e.d, uten(kSentence(e, o => (o === n ? esc(o.navn) : lenke(o)), true))]);
  if (LO) { const h = [...LO.H].sort((a, b) => b.d.localeCompare(a.d))[0]; const hr0 = re ? LO.H.filter(y => re.test(y.t)).sort((a, b) => b.d.localeCompare(a.d))[0] : null, hr = re ? hr0 : h; if (hr) x.tips.push([re ? 0 : 2, `<b>${esc(n.navn)}</b> har skrevet hva de mener. Les innspillet før møtet: <a href="${horUrl(hr.id)}" rel="noopener">${esc(cut(hr.t, 120))}</a>`]); if (h && h.d >= x.fra && h !== hr0) nytt.push([h.d, `Ga innspill om <a href="${horUrl(h.id)}" rel="noopener">${esc(cut(h.t, 110))}</a> <span class="meta">${sdate(h.d)}</span>`]); }
  if (RS) { const a = RS.avv[0], s = a && x.SK.saker.find(s => String(s.id) === String(a[1])); if (a && a[2] >= x.fra) nytt.push([a[2], `Stemte mot eget parti${s ? ` i <a href="${sakLenke(s.id)}" rel="noopener">${esc(cut(s.t, 100))}</a>` : ''} <span class="meta">${sdate(a[2])}</span>`]); if (RS.sp[0]?.[1] >= x.fra && RS.sp[0] !== spurt) nytt.push([RS.sp[0][1], `Spurte: <a href="${url(qUrl({ t: RS.sp[0][3], id: RS.sp[0][4] }))}" rel="noopener">${esc(cut(RS.sp[0][5], 120))}</a> <span class="meta">${sdate(RS.sp[0][1])}</span>`]); }
  const li = n.nr && x.A ? KON.levNr.get(String(n.nr)) : null; if (li != null) {
    const b = konkBrief(x.A, KON, li, x.idag), ny = b.R.filter(r => r[1] >= x.fra); if (ny[0]) x.tips.push([1, `<b>${esc(n.navn)}</b> vant nylig en stor kontrakt hos ${esc(KON.kjop[ny[0][3]][1])}.`]); if (ny[0]) nytt.push([ny[0][1], `Vant ${ny.length > 1 ? `${nf(ny.length)} store kontrakter, sist hos` : 'en stor kontrakt hos'} ${esc(KON.kjop[ny[0][3]][1])} <span class="meta">${sdate(ny[0][1])}</span>`]);
    ta('Offentlige kontrakter', `<a href="${konkId(KON.lev[li])}">${pl(b.R.length, 'stor kontrakt', 'store kontrakter')} siden 2024</a>${b.snart.length ? `. ${pl(b.snart.length, 'avtale går', 'avtaler går')} ut de neste to årene` : ''}`);
  }
  const N = [...new Map(nytt.sort((a, b) => b[0].localeCompare(a[0])).map(y => [y[1], y])).values()].slice(0, 4); if (N.length) ta('Nytt i det siste', `<ul>${N.map(y => `<li>${y[1]}</li>`).join('')}</ul>`);
  const eg = n.t === 'pol' ? [...new Set((x.R?.saker || []).flatMap(s => s.pers.filter(p => p.id === n.id).flatMap(p => p.int.map(i => i.sel))))] : []; if (eg.length) ta('Interesser i saker de behandler', esc(names(eg, 5)));
  for (const k of G.filter(k => !KWEAK.has(k.k) && k.k !== 'horing' && !(k.k === 'mote' && MO.length)).slice(0, 5)) ta(k.l, `${k.rows.slice(0, 4).map(([o, e]) => { const s = kShort(e); return lenke(o) + (s ? ` <span class="meta">${esc(s)}</span>` : ''); }).join(', ')}${k.rows.length > 4 ? ` og ${nf(k.rows.length - 4)} til` : ''}`);
  return ut;
}
async function briefLag() {
  const t = $('brIn').value, om = $('brOm').value.trim().toLowerCase(), O = $('brO'); BRF.t = t; O.innerHTML = '<p class="loading">Leser registrene …</p>';
  const g = await proGraph(), [SK, R, PA, A] = await Promise.all([loadSaker(), loadRadar(), loadPaav(), loadAnbud()].map(p => Promise.resolve(p).catch(() => null))); if (location.hash !== '#brief') return;
  const idag = naaOslo().slice(0, 10), tema = Object.keys(TEMA).find(k => k === om || k.split(/\s+/).includes(om)), x = { tips: [], SK, R, PA, A, om: tema || om, idag, fra: new Date(Date.now() - 120 * DAY).toISOString().slice(0, 10) };
  const slaa = d => { const [r] = checkList(g, d.q); const en = [{ ...d, hits: r?.hits || [], s: r?.s || '' }]; if (en[0].s === 'sikker' || !d.alt) return en; const to = checkList(g, d.alt.join('\n')); return to.some(y => y.s === 'sikker') ? to : en; };
  const L = deltakere(t).flatMap(slaa), med = new Set(L.filter(r => r.s === 'sikker').map(r => r.hits[0].key));
  for (const r of L) if (r.s === 'mulig') { const h = r.hits.filter(n => (g.adj.get(n.key) || []).some(e => ['leder', 'rolle', 'statsrad'].includes(e.k) && med.has((e.a === n ? e.b : e.a).key))); if (h.length === 1) { r.hits = h; r.s = 'sikker'; } }
  const F = [...new Set(L.filter(r => r.s === 'sikker').map(r => r.hits[0]))], P = F.slice(0, 20), U = L.filter(r => r.s === 'mulig' && !(r.fra === 'post' && !/\s/.test(r.q))), ikke = L.filter(r => !r.hits.length && r.fra !== 'post');
  if (!F.length && !U.length) { O.innerHTML = '<h2>Ingen av dem står i registrene</h2><p>Vi følger folk og selskaper med makt: politikere, ledere og styrer i store selskaper, dommere, eiere, givere og organisasjoner. Sjekk skrivemåten, eller prøv selskapet de jobber i.</p>'; return; }
  const M = meetings(g, F), nett = nettTekst(), venn = nett ? checkList(g, nett).filter(r => r.s === 'sikker').map(r => r.hits[0]).filter(n => !F.includes(n)) : [];
  const via = n => { if (!venn.length) return ''; const K = kNaer(g, n.key), b = venn.map(y => ({ y, es: K.vei(y.key) })).filter(r => r.es?.length && r.es.length <= 2).sort((a, b) => a.es.length - b.es.length)[0]; return b ? `<a href="#veien-${esc(n.key)}">${esc(b.y.navn)}</a> fra listen din er ${b.es.length === 1 ? 'direkte koblet' : 'to ledd unna'}` : ''; };
  const del = P.map(n => ({ n, rad: safe(() => briefRader(g, n, x), []), via: safe(() => via(n), '') }));
  const tips = x.tips.sort((a, b) => a[0] - b[0]).map(y => y[1]).slice(0, 5);
  const motes = [...M.dir.map(e => `<li>${kSentence(e, o => `<b>${esc(o.navn)}</b>`, true)}</li>`), ...M.at.map(([o, m]) => `<li><b>${esc(o.navn)}</b>: ${[...m].map(([k, e]) => { const s = kShort(e); return esc(g.nodes.get(k).navn) + (s ? ` (${esc(s)})` : ''); }).join(', ')}</li>`)];
  const re = x.om && temaRe(x.om), best = re && SK ? F.filter(n => n.t === 'pol' && byId[n.id]).map(n => [n, SK.sp.filter(s => s[0] === n.id && re.test(s[5])).length]).sort((a, b) => b[1] - a[1])[0] : null;
  const kort = [ikke.length || U.length ? `Vi kjenner igjen ${nf(F.length)} av ${nf(F.length + U.length + ikke.length)}.` : F.length > 1 ? 'Alle står i registrene.' : '', motes.length ? `${pl(motes.length, 'kobling', 'koblinger')} binder dem sammen fra før.` : F.length > 1 ? 'Vi finner ingenting som binder dem sammen fra før.' : '', best?.[1] ? `${esc(best[0].navn)} har spurt mest om ${esc(x.om)}.` : ''].filter(Boolean);
  O.innerHTML = `<article class="rap bred brief"><header><p class="meta">Møtebrief, ${esc(new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }))}</p><h1>${F.length ? `Møte med ${esc(F.length > 3 ? `${F.slice(0, 2).map(n => n.navn).join(', ')} og ${nf(F.length - 2)} til` : orList(F.map(n => n.navn), 'og'))}` : 'Møtebrief'}</h1><p class="lede">${kort.join(' ')}</p>
  <p class="rapa"><button type="button" class="btn" data-rprint>Lagre som PDF</button><button type="button" class="linkbtn" id="brKop">Kopier som tekst</button></p></header>
  ${tips.length ? `<section><h2>Dette kan du ta opp</h2><ul class="rapl">${tips.map(y => `<li>${y}</li>`).join('')}</ul></section>` : ''}
  ${motes.length ? `<section><h2>Her møtes de fra før</h2><ul class="rapl">${motes.slice(0, 8).join('')}</ul>${motes.length > 8 ? `<details class="kd1"><summary>Vis ${nf(motes.length - 8)} til</summary><ul class="rapl">${motes.slice(8, 48).join('')}</ul></details>` : ''}</section>` : ''}
  ${del.map(({ n, rad, via }) => `<section class="bdel"><h2>${esc(n.navn)}</h2><p class="meta">${esc([n.t === 'pol' && n.parti ? `${n.rolle || 'Politiker'}, ${pname(n.parti)}` : n.rolle || KT[n.t][3], n.t === 'sel' && kSay(g, n, 3)].filter(Boolean).join('. '))}</p>${rad.length || via ? `<dl class="kfacts">${[...rad, ...(via ? [['Du kjenner', via]] : [])].map(([k, h]) => `<dt>${esc(k)}</dt><dd>${h}</dd>`).join('')}</dl>` : ''}<p class="noprint"><a href="#rapport-${esc(n.key)}">Hele rapporten</a></p></section>`).join('')}
  ${U.length ? `<section><h2>Usikre treff</h2><p>Navnet stemmer ikke helt, eller flere heter det samme. Sjekk hvem det er før du bruker det.</p><ul class="rapl">${U.map(r => `<li>${esc(r.q)}: ${orList(r.hits.slice(0, 4).map(n => `<a href="#rapport-${esc(n.key)}">${esc(n.navn)}</a> <span class="meta">${esc(n.rolle || KT[n.t][3])}</span>`))}</li>`).join('')}</ul></section>` : ''}
  ${ikke.length ? `<section><h2>Ikke i registrene</h2><p>${ikke.map(r => esc(r.q)).join(', ')}.</p><p class="meta">Det betyr bare at vi ikke følger dem. Vi har folk og selskaper med makt, ikke privatpersoner.</p></section>` : ''}
  <section><h2>Kilder og forbehold</h2><p>Satt sammen automatisk av Stortingets åpne data, interesseregisteret, Aksjonærregisteret, Oslo Børs, Enhetsregisteret, TED og andre offentlige registre, lest ${esc(date(D.hentet, true))}. «Nytt i det siste» er de siste fire månedene. Folk med samme navn kan bli forvekslet, så sjekk før du bruker noe i møtet. En kobling betyr ikke at noe er galt.</p></section></article>`;
  O.firstElementChild.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

/* ---------- vaktliste ---------- */
const VAKT = 'eye-vakt';
const watchList = () => { const L = store.get(VAKT); return Array.isArray(L) ? L.filter(x => x && typeof x.k === 'string' && x.s && typeof x.s === 'object') : []; };
const watched = k => watchList().some(x => x.k === k);
/** Øyeblikksbilde av koblingene: nøkkel → setningen, så vi også kan si hva som er borte. */
const watchSnap = (g, k) => Object.fromEntries((g.adj.get(k) || []).flatMap(e => e.hs && e.a.key === k ? e.hs.map(h => [`${k}|horing|${h.id}`, `${e.a.navn} har gitt innspill om «${cut(h.t, 90)}» til ${komLiten(h.k)}.`]) : e.k === 'horing' ? [] : [[`${e.a.key}|${e.b.key}|${e.k}|${e.label}`, kSentence(e)]]));
/** Hva som er nytt og borte siden øyeblikksbildet. Samme kobling med ny tekst er «endret» og vises bare som ny. */
function watchDiff(old, now) {
  const base = k => k.split('|').slice(0, 3).join('|'), have = new Set(Object.keys(now).map(base));
  return { nye: Object.keys(now).filter(k => !(k in old)).map(k => now[k]), borte: Object.keys(old).filter(k => !(k in now) && !have.has(base(k))).map(k => old[k]) };
}
async function watchToggle(key, btn) {
  const L = watchList(), i = L.findIndex(x => x.k === key), act = btn?.classList.contains('act'), sett = on => { btn.setAttribute('aria-pressed', String(on)); btn.querySelector('span').textContent = on ? 'Følger' : 'Følg'; };
  if (act) sett(i < 0); // vises med én gang; registrene leses i bakgrunnen
  if (i >= 0) L.splice(i, 1); else { const g = await proGraph(), n = g.nodes.get(key); if (!n) return; L.unshift({ k: key, n: n.navn, t: new Date().toISOString(), s: watchSnap(g, key) }); }
  store.set(VAKT, L.length ? L : null);
  const ok = watched(key) === (i < 0);
  if (act) { sett(watched(key)); toast(!ok ? 'Kunne ikke lagre i nettleseren' : i < 0 ? 'Lagt på vaktlisten <a href="#vakt">Åpne</a>' : 'Fjernet fra vaktlisten'); }
  else if (btn) btn.textContent = !ok ? 'Kunne ikke lagre' : i < 0 ? 'Fjern fra vaktlisten' : 'Sett på vaktlisten';
}
async function vaktView() {
  const v = $('v-vakt'); v.innerHTML = '<p class="meta">Sammenligner med registrene …</p>';
  const g = await proGraph(); if (location.hash !== '#vakt') return; kNames();
  const TH = await temaHtml().catch(() => ''); if (location.hash !== '#vakt') return;
  const L = watchList(), since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  v.innerHTML = `<h1>Vaktliste</h1><p class="lede">${L.length || TH ? 'Dette har endret seg siden du sist så på det.' : 'Velg navn du vil følge. Neste gang du er her, ser du hva som har endret seg i registrene.'}</p>
  <form class="kfind" id="vaktForm"><input type="search" list="kartNames" placeholder="Person, selskap eller parti" aria-label="Legg til på vaktlisten" autocomplete="off" required><button type="submit" class="btn">Legg til</button></form><p class="meta" data-prom role="status"></p>
  ${TH}
  ${L.map(x => { const n = g.nodes.get(x.k), d = n ? watchDiff(x.s, watchSnap(g, x.k)) : { nye: [], borte: [] }, last = n ? (g.adj.get(x.k) || []).filter(e => e.d >= since && !/-12-31$/.test(e.d)).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 3) : [];
    return `<section class="block vk"><div class="bh"><h2>${n ? `<a href="#rapport-${esc(x.k)}">${esc(n.navn)}</a>` : esc(x.n)}</h2><button type="button" class="linkbtn" data-vakt="${esc(x.k)}">Fjern</button></div>
    ${!n ? '<p>Finnes ikke i registrene våre lenger.</p>' : d.nye.length || d.borte.length ? `<ul class="rapl">${d.nye.slice(0, 30).map(s => `<li><b>Nytt.</b> ${esc(s)}</li>`).join('')}${d.nye.length > 30 ? `<li>Og ${d.nye.length - 30} nye til.</li>` : ''}${d.borte.slice(0, 30).map(s => `<li class="gone"><b>Borte.</b> ${esc(s)}</li>`).join('')}</ul><p><button type="button" class="linkbtn" data-sett="${esc(x.k)}">Marker som sett</button></p>` : `<p>Ingen endringer siden ${esc(date(x.t, true))}.</p>${last.length ? `<details class="kd1"><summary>Siste 90 dager</summary><ul class="rapl">${last.map(e => `<li>${esc(kSentence(e))}</li>`).join('')}</ul></details>` : ''}`}</section>`; }).join('')}
  <p class="meta">Listen lagres bare i denne nettleseren. Varsel på e-post kommer når kontoer er på plass.</p>`;
}
function proWire() {
  if (proWire.ok) return; proWire.ok = 1;
  document.addEventListener('change', async e => { if (!e.target.matches?.('[data-fylke]')) return; store.set(FYL, e.target.value || null); const y = scrollY, m = decodeURIComponent(location.hash.slice(1)).match(/^anbud(?:-(.+))?$/); await (location.hash === '#idag' ? idagView() : anbudView(m?.[1] || '')); scrollTo(0, y); document.querySelector('[data-fylke]')?.focus({ preventScroll: true }); });
  document.addEventListener('submit', async e => {
    pro2Submit(e);
    const f = e.target; if (f.matches('[data-sakf]')) { e.preventDefault(); const q = f.querySelector('input').value.trim(); if (q.length > 1) location.hash = 'sak-' + encodeURIComponent(q.slice(0, 110)); return; }
    if (!f.matches('[data-prof],#vaktForm,[data-vaktf]')) return; e.preventDefault();
    const q = f.querySelector('input').value, n = kFind(q); if (!n) { f.parentElement.querySelector('[data-prom]').textContent = `Fant ikke «${q}» i registrene vi følger.`; return; }
    if (!f.matches('[data-prof]')) { if (!watched(n.key)) await watchToggle(n.key); location.hash === '#idag' ? idagView() : vaktView(); } else location.hash = 'rapport-' + n.key;
  });
  document.addEventListener('click', async e => {
    pro2Click(e);
    if (e.target.closest('[data-flp],[data-sakfo],[data-sakfs],[data-sakcsv]')) return sakClick(e);
    const w = e.target.closest('[data-vakt]'); if (w) { await watchToggle(w.dataset.vakt, w); if (location.hash === '#vakt') vaktView(); return; }
    const s = e.target.closest('[data-sett]'); if (s) { const g = await proGraph(), L = watchList(), x = L.find(y => y.k === s.dataset.sett); if (x) { x.s = watchSnap(g, x.k); x.t = new Date().toISOString(); store.set(VAKT, L); } vaktView(); return; }
    const mr = e.target.closest('[data-rmer]'); if (mr) { const ul = mr.parentElement.previousElementSibling; ul.classList.remove('kutt'); mr.parentElement.remove(); ul.children[10]?.querySelector('a')?.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-rprint]')) { print(); return; }
    const key = $('v-rapport').dataset.key, g = G, n = key && g?.nodes.get(key); if (!n) return;
    if (e.target.closest('[data-rcsv]')) csvSave([['kobling', 'type', 'fra', 'til', 'dato', 'kilde'], ...(g.adj.get(key) || []).map(x => [kSentence(x), KE[x.k][0], x.a.navn, x.b.navn, x.d || '', KE[x.k][3]])], slug(n.navn));
    const c = e.target.closest('[data-rcopy]'); if (c) kCopy(kCiteText(`${n.navn} (${KT[n.t][3]}):`, g.adj.get(key) || []), c);
  });
}

/* ================= Pro: anbud og kontrakter =================
   En bransje inn, ett ark ut: hva som er lyst ut nå, hvem som hadde avtalen sist, hvilke kontrakter som går ut,
   hvem som kjøper, hvem som vinner, og hvor lite konkurranse det er. Alt regnes ut i nettleseren fra TED. */
let ANB = null, anbP = null;
async function loadAnbud() {
  if (ANB) return ANB; if (!D.anbud && !D.anbudInfo) return null;
  anbP ||= (D.anbud ? Promise.resolve(D.anbud) : fetch('anbud.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null))).catch(() => null);
  const [x, K] = await Promise.all([anbP, loadKon()]); if (!x?.aapne || !K) { anbP = null; return null; }
  x.bud ||= {}; x.kjNr = new Map(K.kjop.map((k, i) => [k[0], i]).filter(([k]) => k)); x.kjNavn = new Map(K.kjop.map((k, i) => [nameKey(k[1]), i]));
  x.hos = new Map(); for (const r of K.rader) { if (!x.hos.has(r[3])) x.hos.set(r[3], []); x.hos.get(r[3]).push(r); }
  return (ANB = x);
}
/** Regel for ord i titler: ord på inntil fire tegn må stå alene, lengre ord kan stå inni andre. Samme regel som iBransje i src/anbud.js. */
const anbRe = ord => { const L = String(ord || '').split(',').map(o => o.trim()).filter(o => o.length > 1); return L.length ? new RegExp(L.map(o => { const e = o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return o.length > 4 ? e : `(?<![\\p{L}\\d])${e}(?![\\p{L}\\d])`; }).join('|'), 'iu') : null; };
const anbBransje = (B, q) => { const k = String(q || '').trim().toLowerCase(), i = s => s.toLowerCase().split(/,| og /).some(x => x.trim() === k); return k ? B.find(b => b.navn.toLowerCase() === k) || B.find(b => i(b.navn)) || null : null; };
/** TED viser norske kunngjøringer på engelsk. Norske søkeord får med seg det engelske ordet, så «sykehjem» også finner «nursing home». */
const anbEn = (E, q) => String(q || '').split(',').flatMap(o => { const k = o.trim().toLowerCase(); return [k, ...(E && Object.hasOwn(E, k) ? E[k].split(',') : [])]; }).join(',');
/** Hører kontrakten til søket? En bransje treffer på varekode eller ord i tittelen, andre søk på tittel eller oppdragsgiver. */
function anbTreff(A, q) { const b = anbBransje(A.bransjer, q), re = anbRe(b ? b.ord : anbEn(A.engelsk, q)); return re ? (t, c, k = '') => (b ? b.cpv.some(x => String(c || '').startsWith(x)) || re.test(t) : re.test(t) || re.test(k)) : null; }
/** Når avtalen går ut og må lyses ut på nytt. null for engangsprosjekter: en bro eller et fengsel blir ferdig, og kjøpes ikke en gang til.
    Bygg og prosjektering (45, 71) teller derfor bare når det er en rammeavtale, eller drift og vedlikehold. */
const anbUt = (A, r) => !/^(45|71)/.test(A.cpv[r[0]] || '') || r[6] || /mainten|operation|servic|drift|vedlikehold|snow|winter/i.test(r[2]) ? A.slutt[r[0]] : null;
const plussMnd = (d, m) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };
/** Alt arket trenger om et søk. Ren funksjon, så den kan testes. K = kontraktene, A = anbudene. */
function anbBrief(A, K, q, idag, mnd = 18) {
  const er = anbTreff(A, q); if (!er) return null;
  const R = K.rader.filter(r => er(r[2], A.cpv[r[0]], K.kjop[r[3]][1])), apne = A.aapne.filter(a => a.f >= idag && er(a.t, a.c, a.k)), til = plussMnd(idag, mnd);
  const snart = R.map(r => ({ r, s: anbUt(A, r) })).filter(x => x.s && x.s[0] >= idag && x.s[0] <= til).sort((a, b) => a.s[0].localeCompare(b.s[0]) || b.r[5] - a.r[5]);
  const kj = new Map(), lev = new Map(), ta = (m, i, b, d) => { const o = m.get(i) || { i, n: 0, sum: 0, d: '' }; o.n++; o.sum += b; if (d > o.d) o.d = d; m.set(i, o); };
  for (const r of R) { ta(kj, r[3], r[5], r[1]); for (const i of r[4]) ta(lev, i, r[4].length === 1 && !r[7] ? r[5] : 0, r[1]); }
  const V = R.map(r => r[5]).filter(Boolean).sort((a, b) => a - b), p = t => V[Math.floor((V.length - 1) * t)], T = R.map(r => A.bud?.[r[0]]).filter(Boolean), topp = m => [...m.values()].sort((a, b) => b.n - a.n || b.sum - a.sum);
  return { R, apne, snart, kj: topp(kj), lev: topp(lev), sum: V.reduce((a, x) => a + x, 0), verdi: V.length >= 5 ? [p(.25), p(.5), p(.75)] : null, bud: T.length >= 8 ? { n: T.length, snitt: T.reduce((a, x) => a + x, 0) / T.length, en: T.filter(x => x === 1).length } : null, lite: R.filter(r => A.bud?.[r[0]] === 1) };
}
const ANBSTOPP = new Set('rammeavtale rammeavtaler avtale avtaler levering leveranse leveranser anskaffelse anskaffelsen kjøp kommune kommunen kommuner fylkeskommune tjenester tjeneste diverse utstyr drift arbeid norge system konkurranse parallell parallelle samt inkludert framework agreement agreements contract contracts service services procurement purchase purchases delivery supply supplies municipality municipal county council norway norwegian university hospital hospitals health trust trusts authority agency directorate department office offices various other others related associated including equipment operation operations system systems competition parallel regional national district region centre center school schools building buildings project projects works design build construction general renewal acquisition within which their between under south north eastern western'.split(' '));
const anbOrd = t => new Set((String(t).toLowerCase().match(/[a-zæøå]{5,}/g) || []).filter(w => !ANBSTOPP.has(w)).map(w => w.slice(0, 8)));
/** Den kontrakten som ligner mest: samme oppdragsgiver, samme varegruppe og minst ett eget ord felles i tittelen. null når vi ikke er sikre nok.
    Bygg og prosjektering (45, 71) kjøpes for hvert prosjekt, så der må begge være rammeavtaler. */
function anbForrige(A, K, a) {
  const i = A.kjNr.get(a.kn) ?? A.kjNavn.get(nameKey(a.k)); if (i == null || !a.c) return null; const hos = anbOrd(`${a.k} ${K.kjop[i][1]}`), O = new Set([...anbOrd(a.t)].filter(w => !hos.has(w))), prosjekt = /^(45|71)/.test(a.c); let best = null;
  for (const r of A.hos.get(i) || []) {
    const c = A.cpv[r[0]] || ''; if (c.slice(0, 3) !== a.c.slice(0, 3) || (prosjekt && !(a.r && r[6]))) continue;
    const s1 = A.sted?.[a.id], s2 = A.sted?.[r[0]]; if (s1?.length && s2?.length && !s1.some(x => s2.includes(x))) continue; // et annet fylke er en annen avtale
    let n = 0; for (const w of anbOrd(r[2])) if (O.has(w)) n++; if (!n) continue;
    const p = n + (c.slice(0, 5) === a.c.slice(0, 5) ? 1 : 0); if (p >= 2 && (!best || p > best.p)) best = { r, p };
  }
  return best && best.r;
}
/** Bransjenavnet inne i en setning: «renhold», men «IT og programvare». */
const iSetning = t => /^\p{Lu}{2}/u.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
const mndAar = d => new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('nb-NO', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const varer = (m, f) => m ? `Varer i ${m % 12 ? pl(m, 'måned', 'måneder') : pl(m / 12, 'år', 'år')}${f ? `, kan forlenges ${f === 1 ? 'én gang' : `${nf(f)} ganger`}` : ''}` : '';
const levNavnene = (r, max = 2) => `${r[4].slice(0, max).map(i => konkLenke(KON.lev[i])).join(', ')}${r[4].length > max ? ` og ${r[4].length - max} til` : ''}`;
/** Det norske navnet på varegruppen, siden titlene i TED er på engelsk. */
const anbKode = c => c ? [5, 4, 3, 2].map(n => ANB.grupper[c.slice(0, n)]).find(Boolean) || '' : '';
/** Overskriften på norsk: «Vaskeri for Moss kommune». Uten varekode brukes tittelen i kunngjøringen. */
const anbTit = (c, k, t) => { const g = anbKode(c); return g && k ? `${g} for ${k}` : t || 'Kontrakt'; };
const anbId = id => `#tilbud-${encodeURIComponent(id)}`;
/** Leverandøren som konkurrent. Selskaper uten norsk org.nr. får navnet i adressen. */
const konkId = l => `#konkurrent-${/^\d{9}$/.test(l[0]) ? l[0] : slug(l[1])}`;
const konkLenke = l => `<a href="${konkId(l)}">${esc(l[1])}</a>`;
/** Fylket du har valgt. Det gjelder i alle markedene og huskes i nettleseren. */
const FYL = 'eye-fylke', anbFylke = () => { const f = store.get(FYL); return typeof f === 'string' && ANB?.fylker?.includes(f) ? f : ''; };
const anbSted = id => (ANB.sted?.[id] || []).map(i => ANB.fylker[i]);
/** Anbud uten oppgitt sted, eller for hele landet, er med uansett hvilket fylke du velger. */
const iFylke = (id, f) => { const s = anbSted(id); return !f || !s.length || s.includes(f); };
const fylkeValg = (A, fy) => A.fylker?.length ? `<label class="fyv">Hvor? <select data-fylke><option value="">Hele landet</option>${A.fylker.map(f => `<option${f === fy ? ' selected' : ''}>${esc(f)}</option>`).join('')}</select></label>` : '';
const stedTxt = id => { const s = anbSted(id); return s.length > 3 ? `${s.slice(0, 2).join(', ')} og ${s.length - 2} fylker til` : orList(s, 'og'); };
function anbLi(a, vis = true) {
  const f = vis ? anbForrige(ANB, KON, a) : null, T = anbTit(a.c, a.k, a.t);
  return `<li><time datetime="${esc(a.f)}">${esc(fDag(a.f))}</time><div><a href="${anbId(a.id)}">${esc(T)}</a>${T === a.t ? '' : `<span class="meta">${esc(a.t)}</span>`}<span class="meta">${esc([stedTxt(a.id), a.b && `Anslått til ${money2(a.b * 1000)}`, varer(a.m, a.fo)].filter(Boolean).join('. '))}</span>${f ? `<span class="meta forr">Forrige lignende kontrakt gikk til <b>${levNavnene(f)}</b>${f[5] ? `, ${money2(f[5] * 1000)}` : ''} (${esc(mndAar(f[1]))}).</span>` : ''}</div><b class="n">${esc(omDager(a.f))}</b></li>`;
}
const slippLi = ({ r, s }) => { const k = KON.kjop[r[3]][1], T = anbTit(ANB.cpv[r[0]], k, r[2]); return `<li><time datetime="${esc(s[0])}">${esc(mndAar(s[0]))}${s[1] ? '<small>beregnet</small>' : ''}</time><div><a href="${anbId(r[0])}">${esc(T)}</a>${T === r[2] ? '' : `<span class="meta">${esc(r[2])}</span>`}<span class="meta forr">${r[4].length > 1 ? 'Leverandørene' : 'Leverandøren'} i dag: <b>${levNavnene(r, 3)}</b>${s[2] ? `. Kan forlenges ${s[2] === 1 ? 'én gang' : `${nf(s[2])} ganger`}` : ''}</span></div><b class="n">${r[5] ? money2(r[5] * 1000) : ''}</b></li>`; };
const merLi = (L, n, f, kl, maks = 80) => `<ul class="rapl ${kl}">${L.slice(0, n).map(x => f(x)).join('')}</ul>${L.length > n ? `<details class="kd1"><summary>Vis ${nf(Math.min(maks, L.length - n))} til</summary><ul class="rapl ${kl}">${L.slice(n, n + maks).map(x => f(x)).join('')}</ul></details>` : ''}`;
const ANBL = 'eye-anbud', anbList = () => { const L = store.get(ANBL); return Array.isArray(L) ? L.filter(x => x && typeof x.q === 'string' && Array.isArray(x.ids)) : []; };
const anbFulgt = q => anbList().some(x => x.q === q);
async function anbToggle(q) {
  const A = await loadAnbud(); if (!A) return false; const L = anbList(), i = L.findIndex(x => x.q === q);
  if (i >= 0) L.splice(i, 1); else L.unshift({ q, t: new Date().toISOString(), ids: anbBrief(A, KON, q, naaOslo().slice(0, 10)).apne.map(a => a.id) });
  store.set(ANBL, L.length ? L.slice(0, 30) : null); return i < 0;
}
const anbForm = (q = '') => `<form class="kfind" data-anbf><input type="search" value="${esc(q)}" list="anbForslag" placeholder="Bransje, vare, kunde eller konkurrent" aria-label="Hva selger du?" autocomplete="off" required><button type="submit" class="btn">Vis markedet</button></form>`;
const ANBNOTE = 'Gjelder kontrakter over EØS-terskelen, som må lyses ut i hele Europa. Mindre anbud ligger bare på <a href="https://doffin.no/" rel="noopener">Doffin</a>. TED viser norske kunngjøringer på engelsk.';
async function anbudView(q) {
  const v = $('v-anbud'), h = location.hash; if (!v.firstChild || q) v.innerHTML = '<p class="loading">Leser anbudene …</p>';
  const A = await loadAnbud(); if (location.hash !== h) return;
  if (!A) { v.innerHTML = '<h1>Anbud og kontrakter</h1><p>Anbudene er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  const idag = naaOslo().slice(0, 10), fy = anbFylke(), forslag = `<datalist id="anbForslag">${[...A.bransjer.map(b => b.navn), ...[...KON.lev].sort((a, b) => b[2] - a[2]).slice(0, 150).map(l => l[1])].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`, fyVelg = fylkeValg(A, fy);
  if (!q) {
    const ar = plussMnd(idag, 12), S = KON.rader.map(r => ({ r, s: anbUt(A, r) })).filter(x => x.s && x.s[0] >= idag && x.s[0] <= ar && iFylke(x.r[0], fy)), sum = S.reduce((a, x) => a + x.r[5], 0), store_ = [...S].filter(x => x.r[4].length === 1 && !x.r[7]).sort((a, b) => b.r[5] - a.r[5]), nye = A.aapne.filter(a => a.f >= idag && iFylke(a.id, fy)).sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id)), svak = anbSvak(A, KON);
    const B = A.bransjer.map(b => { const er = anbTreff(A, b.navn); return [b, A.aapne.filter(a => a.f >= idag && iFylke(a.id, fy) && er(a.t, a.c)).length]; }).sort((x, y) => y[1] - x[1]), bLi = ([b, n]) => `<li><a href="#anbud-${encodeURIComponent(b.navn)}">${esc(b.navn)}</a> <span class="meta">${n ? `${nf(n)} åpne` : ''}</span></li>`;
    v.innerHTML = `<h1>Vit hvem du møter før du gir tilbud</h1><p class="lede">Skriv hva du selger. For hvert anbud ser du hvem som har avtalen i dag, hvem som pleier å vinne, hva det pleier å koste, og hvem du kjenner som er nær kunden.</p>${anbForm()}${forslag}${fyVelg}
    <p>${pl(nye.length, 'konkurranse er åpen', 'konkurranser er åpne')} nå${fy ? ` for deg som vil jobbe i ${esc(fy)}, medregnet dem som gjelder hele landet eller ikke oppgir sted` : ''}.${S.length ? ` ${nf(S.length)} kontrakter${sum ? ` verdt inntil <b>${money2(sum * 1000)}</b>` : ''} går ut de neste tolv månedene.` : ''}</p>
    <section class="block"><div class="bh"><h2>Velg bransje</h2></div><ul class="brl">${B.slice(0, 12).map(bLi).join('')}</ul><details class="kd1"><summary>Vis ${nf(B.length - 12)} bransjer til</summary><ul class="brl">${B.slice(12).map(bLi).join('')}</ul></details></section>
    ${store_.length ? `<section class="block"><div class="bh"><h2>De største kontraktene som går ut det neste året</h2></div>${merLi(store_, 6, slippLi, 'fr slipp', 24)}</section>` : ''}
    ${svak.length ? `<section class="block"><div class="bh"><h2>Her er det minst konkurranse</h2></div><p>Andelen kontrakter der oppdragsgiveren bare fikk ett tilbud. Her er det plass til flere.</p><ul class="rapl sakm tema">${svak.slice(0, 8).map(x => `<li><span><a href="#anbud-${encodeURIComponent(x.b.navn)}">${esc(x.b.navn)}</a><span class="meta">${nf(x.en)} av ${nf(x.n)} kontrakter, i snitt ${fmtNum(x.snitt, 1)} tilbud</span></span><b class="n">${nf(Math.round(100 * x.en / x.n))} %</b></li>`).join('')}</ul></section>` : ''}
    ${nye.length ? `<section class="block"><div class="bh"><h2>Sist lyst ut</h2></div>${merLi(nye, 5, anbLi, 'fr', 20)}</section>` : ''}
    <p class="meta">Kilde: <a href="https://ted.europa.eu/" rel="noopener">TED</a>, © Den europeiske union, lest ${esc(date(A.hentet, true))}. ${ANBNOTE}</p>${proNote()}`;
    return;
  }
  const b = anbBrief(A, KON, q, idag), br = anbBransje(A.bransjer, q), T = br?.navn || q.charAt(0).toUpperCase() + q.slice(1), key = br?.navn || q.trim(), fulgt = anbFulgt(key);
  if (b && fy) { b.apne = b.apne.filter(a => iFylke(a.id, fy)); b.snart = b.snart.filter(x => iFylke(x.r[0], fy)); }
  const somLev = KON.lev.find(l => coKey(l[1]) === coKey(q)), vekt = b ? b.apne.map(a => A.vekt?.[a.id]).filter(x => x != null) : [];
  if (somLev && !br && !b?.R.length) { location.replace(konkId(somLev)); return; }
  if (!b || !(b.R.length + b.apne.length)) { v.innerHTML = `<h1>${esc(T)}</h1><p>Fant ingen store offentlige kontrakter eller åpne anbud om dette. Prøv et kortere ord, eller flere ord med komma mellom.</p>${anbForm(q)}${forslag}<p class="meta">${ANBNOTE}</p>`; return; }
  const kal = br && A.kalender?.[br.navn], kalU = D.site && kal ? `${D.site}/${kal}` : '', topp = b.lev[0], ar1 = b.snart.filter(x => x.s[0] <= plussMnd(idag, 12)), sum1 = ar1.reduce((a, x) => a + x.r[5], 0), L = K => o => `<li><span>${K === 'kj' ? `<a href="#anbud-${encodeURIComponent(KON.kjop[o.i][1])}">${esc(KON.kjop[o.i][1])}</a>` : konkLenke(KON.lev[o.i])}<span class="meta">${pl(o.n, 'kontrakt', 'kontrakter')}, sist ${esc(mndAar(o.d))}</span></span><b class="n">${o.sum ? money2(o.sum * 1000) : ''}</b></li>`;
  v.innerHTML = `<article class="rap bred"><header><p class="meta">Marked, ${esc(new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' }))}</p><h1>${esc(T)}</h1>
  <p class="lede">${b.apne.length ? `${pl(b.apne.length, 'konkurranse er åpen', 'konkurranser er åpne')} nå${fy ? ` for ${esc(fy)}` : ''}.` : 'Ingen store konkurranser er åpne akkurat nå.'}${ar1.length ? ` ${pl(ar1.length, 'kontrakt', 'kontrakter')}${sum1 ? ` verdt inntil ${money2(sum1 * 1000)}` : ''} går ut det neste året.` : ''}${topp && topp.n > 1 ? ` ${esc(KON.lev[topp.i][1])} har vunnet oftest.` : ''}</p>
  <p class="rapa"><button type="button" class="btn" data-anbfo="${esc(key)}" aria-pressed="${fulgt}">${fulgt ? 'Slutt å følge' : 'Følg markedet'}</button><button type="button" class="linkbtn" data-rprint>Lagre som PDF</button><button type="button" class="linkbtn" data-anbcsv="${esc(q)}">Regneark (CSV)</button><a href="#anbud">Nytt søk</a></p>${fyVelg}${fy ? '<p class="meta">Anbud for hele landet eller uten oppgitt fylke er med. Tallene om vinnere og priser gjelder hele landet.</p>' : ''}</header>
  ${somLev ? `<p>Leter du etter selskapet? <a href="${konkId(somLev)}">Se konkurrentarket til ${esc(somLev[1])}</a>.</p>` : ''}
  ${b.apne.length ? `<section><h2>Lyst ut nå</h2>${merLi(b.apne, 6, anbLi, 'fr')}</section>` : ''}
  ${b.snart.length ? `<section><h2>Går ut snart</h2><p>Når en avtale går ut, må det som regel lyses ut en ny. Bygg som bare settes opp én gang, er ikke med. Snakk med oppdragsgiveren før det skjer, mens behovet fortsatt beskrives.</p>${merLi(b.snart, 8, slippLi, 'fr slipp')}</section>` : ''}
  ${b.bud || b.verdi ? `<section><h2>Konkurransen og prisene</h2>${b.bud ? `<p>Oppdragsgiverne får i snitt <b>${fmtNum(b.bud.snitt, 1)} tilbud</b>. ${b.bud.en ? `I ${nf(b.bud.en)} av ${nf(b.bud.n)} kontrakter (${nf(Math.round(100 * b.bud.en / b.bud.n))} %) var det bare ett.` : 'Ingen av kontraktene hadde bare ett tilbud.'}</p>` : ''}${b.verdi ? `<p>En vanlig kontrakt er på <b>${money2(b.verdi[1] * 1000)}</b>. Halvparten ligger mellom ${money2(b.verdi[0] * 1000)} og ${money2(b.verdi[2] * 1000)}.</p>` : ''}${vekt.length >= 4 ? `<p>Prisen teller i snitt <b>${nf(Math.round(vekt.reduce((x, y) => x + y, 0) / vekt.length))} %</b> i de ${nf(vekt.length)} åpne konkurransene som oppgir det.</p>` : ''}${b.lite.length ? `<h3>Bare ett tilbud sist</h3>${merLi(b.lite, 4, r => konRad(r, true), 'sakm tema', 30)}` : ''}</section>` : ''}
  <div class="cols2 even"><section><h2>De som vinner</h2>${merLi(b.lev, 8, L('lev'), 'sakm tema', 40)}</section><section><h2>De som kjøper</h2>${merLi(b.kj, 8, L('kj'), 'sakm tema', 40)}</section></div>
  ${kalU ? `<section class="noprint"><h2>Få nye anbud i kalenderen</h2><p>Abonner på ${esc(iSetning(T))}, så dukker nye anbud opp av seg selv med fristen som avtale. Virker i Outlook, Google Kalender og Apple Kalender.</p><p class="rapa"><a class="btn" href="${url(kalU).replace(/^https:/, 'webcal:')}">Åpne i kalenderen</a><button type="button" class="linkbtn" data-kopi="${esc(kalU)}">Kopier adressen</button></p></section>` : ''}
  <section><h2>Kilder og forbehold</h2><p>TED (Tenders Electronic Daily), © Den europeiske union, lest ${esc(date(A.hentet, true))}. ${ANBNOTE} Verdiene er de oppdragsgiveren har oppgitt. For rammeavtaler er det ofte et tak, ikke det som faktisk blir brukt. Kontrakter med flere leverandører teller ikke i summene. «Beregnet» betyr at vi har regnet ut slutten fra varigheten i kunngjøringen. «Lignende kontrakt» er funnet på oppdragsgiver, tittel og varekode, og kan gjelde noe annet. Sjekk alltid kunngjøringen.</p></section></article>`;
  document.title = `${T}: anbud og kontrakter – Maktkartet`;
}
/** Alt tilbudsarket trenger om én konkurranse eller kontrakt. Ren funksjon. o = { id, t, k, kn, c, b, ki? }. */
function tilbudBrief(A, K, o, idag) {
  const ki = o.ki ?? A.kjNr.get(o.kn) ?? A.kjNavn.get(nameKey(o.k)), hos = ki == null ? [] : (A.hos.get(ki) || []).filter(r => r[0] !== o.id), kode = String(o.c || '').replace(/0+$/, '').padEnd(2, '0');
  // Den smaleste varegruppen med nok kontrakter til at tallene betyr noe
  let lik = [], gr = ''; if (o.c) for (let n = Math.min(5, kode.length); n >= 2; n--) { gr = kode.slice(0, n); lik = K.rader.filter(r => r[0] !== o.id && (A.cpv[r[0]] || '').startsWith(gr)); if (lik.length >= 12) break; }
  const lev = new Map(); for (const r of lik) for (const i of r[4]) { const x = lev.get(i) || { i, n: 0, hos: 0, d: '' }; x.n++; if (r[3] === ki) x.hos++; if (r[1] > x.d) x.d = r[1]; lev.set(i, x); }
  const V = lik.map(r => r[5]).filter(Boolean).sort((a, b) => a - b), p = t => V[Math.floor((V.length - 1) * t)], bud = L => { const T = L.map(r => A.bud?.[r[0]]).filter(Boolean); return T.length >= 5 ? { n: T.length, snitt: T.reduce((a, x) => a + x, 0) / T.length, en: T.filter(x => x === 1).length } : null; };
  return { ki, gr, lik, lev: [...lev.values()].sort((a, b) => b.n + 2 * b.hos - a.n - 2 * a.hos || b.d.localeCompare(a.d)), verdi: V.length >= 5 ? [p(.25), p(.5), p(.75)] : null, bud: bud(lik), hos, hosBud: bud(hos), snart: hos.map(r => ({ r, s: anbUt(A, r) })).filter(x => x.s && x.s[0] >= idag && x.s[0] <= plussMnd(idag, 18)).sort((a, b) => a.s[0].localeCompare(b.s[0])) };
}
/** Brevet som ber om vinnertilbudet. Etter at leverandøren er valgt, gjelder ikke unntaket i offentleglova § 23 tredje ledd lenger. */
const innsynBrev = r => ({ emne: `Krav om innsyn i anskaffelse, TED ${r[0]}`, tekst: `Hei

Jeg ber om innsyn etter offentleglova § 3 i dokumentene fra denne anskaffelsen:

${r[2]}
Kunngjort i TED ${date(r[1])}, nummer ${r[0]}
Leverandør: ${r[4].map(i => KON.lev[i][1]).join(', ')}

Jeg ber om:
1. anskaffelsesprotokollen
2. tilbudet fra den som vant, med totalprisen
3. begrunnelsen for valget og poengene hvert tilbud fikk
4. kontrakten, og eventuelle endringer og forlengelser

Leverandøren er valgt, så unntaket for tilbud og protokoll i offentleglova § 23 tredje ledd gjelder ikke lenger. Må noe unntas, ber jeg om å få resten, og om å få vite hvilken bestemmelse dere bruker.

Vennlig hilsen` });
const innsynHtml = r => { const b = innsynBrev(r); return `<details class="kd1 innsyn"><summary>Be om å få se vinnertilbudet</summary><p>Når leverandøren er valgt, kan alle be om å få se protokollen og tilbudene. Forretningshemmeligheter blir sladdet, ofte også enhetspriser, men totalprisen er som hovedregel åpen. Send brevet til kundens postmottak. Noen offentlig eide selskaper er ikke omfattet av loven.</p><pre>${esc(b.tekst)}</pre><p class="rapa"><a class="btn" href="mailto:?subject=${encodeURIComponent(b.emne)}&amp;body=${encodeURIComponent(b.tekst)}">Åpne i e-post</a><button type="button" class="linkbtn" data-kopi="${esc(b.tekst)}">Kopier brevet</button><a href="https://lovdata.no/lov/2006-05-19-16/§23" rel="noopener">Les loven</a></p></details>`; };
const fakta = L => `<dl class="fak">${L.filter(x => x[1]).map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${x}</dd></div>`).join('')}</dl>`;
/** Hvem du møter i én konkurranse: den som har avtalen, de andre som pleier å vinne, prisene, kunden, og hvem du kjenner. */
async function tilbudView(nr) {
  const v = $('v-anbud'), h = location.hash; v.innerHTML = '<p class="loading">Lager tilbudsarket …</p>';
  const A = await loadAnbud(); if (location.hash !== h) return;
  const a = A?.aapne.find(x => x.id === nr), r = !A || a ? null : KON.rader.find(x => x[0] === nr), id = a ? a.id : r?.[0];
  if (!a && !r) { v.innerHTML = '<h1>Fant ikke konkurransen</h1><p>Den kan ha gått ut, eller være trukket tilbake. <a href="#anbud">Se hva som er åpent nå</a>.</p>'; return; }
  const idag = naaOslo().slice(0, 10), o = a || { id, t: r[2], k: KON.kjop[r[3]][1], kn: KON.kjop[r[3]][0], c: A.cpv[id] || '', b: r[5], ki: r[3] }, B = tilbudBrief(A, KON, o, idag), T = anbTit(o.c, o.k, o.t), sitter = a ? anbForrige(A, KON, a) : r, s = r ? A.slutt[id] : sitter && A.slutt[sitter[0]], hva = anbKode(B.gr) ? iSetning(anbKode(B.gr)) : 'slike kontrakter', vekt = A.vekt?.[id], kj = B.ki == null ? null : KON.kjop[B.ki];
  const leder = (D.styring?.etater || []).find(e => (o.kn && e.nr === o.kn) || coKey(e.navn) === coKey(o.k))?.leder?.[0], uteSitter = B.lev.filter(x => !sitter?.[4].includes(x.i)), nav = sitter ? (sitter[4].length > 3 ? levNavnene(sitter, 3) : orList(sitter[4].map(i => konkLenke(KON.lev[i])), 'og')) : '', stor = a?.b && B.verdi ? (a.b > 1.5 * B.verdi[2] ? 'høyere enn' : a.b < B.verdi[0] / 1.5 ? 'lavere enn' : 'omtrent som') : '';
  const kort = [sitter ? (a ? `${nav} vant sist en lignende kontrakt her, i ${esc(mndAar(sitter[1]))}.` : `${nav} har avtalen i dag${s?.[0] >= idag ? `, og den går ut i ${esc(mndAar(s[0]))}` : ''}.`) : uteSitter[0] ? `Vi finner ingen tidligere avtale som ligner hos denne kunden. ${konkLenke(KON.lev[uteSitter[0].i])} har vunnet flest kontrakter om ${esc(hva)}.` : '',
    B.bud ? `Det kommer i snitt ${fmtNum(B.bud.snitt, 1)} tilbud på ${esc(hva)}.` : '', stor ? `Anslaget er ${stor} det en slik kontrakt pleier å være på.` : ''].filter(Boolean);
  v.innerHTML = `<article class="rap bred"><p class="meta noprint"><a href="#anbud">← Anbud og kontrakter</a></p><header><p class="meta">${a ? 'Tilbudsark' : 'Kontraktsark'}</p><h1>${esc(T)}</h1>${T === o.t ? '' : `<p class="lede">${esc(o.t)}</p>`}
  ${fakta(a ? [['Tilbudsfrist', `${esc(fDag(a.f, true))}, ${esc(omDager(a.f))}`], ['Anslått verdi', a.b ? money2(a.b * 1000) : ''], ['Varighet', esc(varer(a.m, a.fo).replace(/^Varer i /, ''))], ['Hvor', esc(stedTxt(id))], ['Prisen teller', vekt == null ? '' : `${nf(vekt)} %`]] : [['Går ut', s ? `${esc(mndAar(s[0]))}${s[1] ? ' (beregnet)' : ''}` : ''], ['Kan forlenges', s?.[2] ? (s[2] === 1 ? 'én gang' : `${nf(s[2])} ganger`) : ''], ['Verdi', r[5] ? `${r[6] ? 'inntil ' : ''}${money2(r[5] * 1000)}` : ''], ['Tilbud sist', A.bud[id] ? nf(A.bud[id]) : ''], ['Hvor', esc(stedTxt(id))]])}
  <p class="rapa">${a ? `${a.u ? `<a class="btn" href="${url(a.u)}" rel="noopener">Åpne konkurransen</a>` : ''}<button type="button" class="${a.u ? 'linkbtn' : 'btn'}" data-anbics="${esc(id)}">Legg fristen i kalenderen</button>` : ''}<button type="button" class="linkbtn" data-rprint>Lagre som PDF</button><a href="${tedUrl(id)}" rel="noopener">Kunngjøringen i TED</a></p></header>
  ${kort.length ? `<section><h2>Kort sagt</h2><p class="kortsagt">${kort.join(' ')}</p></section>` : ''}
  ${sitter ? `<section><h2>${a ? 'Den som vant sist' : 'Den som har avtalen'}</h2>${sitter[4].slice(0, 4).map(i => { const l = KON.lev[i], K1 = KON.rader.filter(x => x[4].includes(i)); return `<p><b>${konkLenke(l)}</b> har vunnet ${pl(l[2], 'stor kontrakt', 'store kontrakter')} siden 2024, ${pl(K1.filter(x => x[3] === sitter[3]).length, 'av dem', 'av dem')} hos denne kunden.</p>`; }).join('')}<ul class="rapl sakm tema">${konRad(sitter)}</ul>${a && s?.[0] ? `<p class="meta">Den avtalen ${s[0] >= idag ? 'går ut' : 'gikk ut'} i ${esc(mndAar(s[0]))}${s[1] ? ', regnet ut fra varigheten' : ''}.</p>` : ''}${a && A.bud[sitter[0]] ? `<p class="meta">Kunden fikk ${pl(A.bud[sitter[0]], 'tilbud', 'tilbud')} den gangen.</p>` : ''}${innsynHtml(sitter)}</section>` : ''}
  ${uteSitter.length ? `<section><h2>${sitter ? 'Andre som kan levere tilbud' : 'De som pleier å vinne'}</h2><p>De som har vunnet flest kontrakter om ${esc(hva)} siden 2024.</p>${merLi(uteSitter, 5, x => `<li><span>${konkLenke(KON.lev[x.i])}<span class="meta">${pl(x.n, 'kontrakt', 'kontrakter')}, sist ${esc(mndAar(x.d))}${x.hos ? `. ${nf(x.hos)} hos denne kunden` : ''}</span></span></li>`, 'sakm tema', 15)}</section>` : ''}
  ${B.verdi || B.bud ? `<section><h2>Prisene og konkurransen</h2>${B.verdi ? `<p>En vanlig kontrakt om ${esc(hva)} er på <b>${money2(B.verdi[1] * 1000)}</b>. Halvparten ligger mellom ${money2(B.verdi[0] * 1000)} og ${money2(B.verdi[2] * 1000)}.</p>` : ''}${B.bud ? `<p>${B.bud.en ? `I ${nf(B.bud.en)} av ${nf(B.bud.n)} kontrakter (${nf(Math.round(100 * B.bud.en / B.bud.n))} %) kom det bare ett tilbud.` : `Ingen av de ${nf(B.bud.n)} kontraktene vi har tall for, fikk bare ett tilbud.`}</p>` : ''}${vekt == null ? '' : `<p>Prisen teller ${nf(vekt)} % her. ${vekt >= 60 ? 'Da er det vanskelig å vinne uten å være blant de billigste.' : vekt <= 40 ? 'Da kan kvaliteten i tilbudet avgjøre.' : 'Pris og kvalitet teller omtrent like mye.'}</p>`}</section>` : ''}
  <section><h2>Kunden</h2><p>${kj ? `<a href="#anbud-${encodeURIComponent(kj[1])}">${esc(kj[1])}</a> har inngått ${pl(kj[2], 'stor kontrakt', 'store kontrakter')} siden 2024.${B.hosBud ? ` Den får i snitt ${fmtNum(B.hosBud.snitt, 1)} tilbud.` : ''}` : `${esc(o.k)} har ingen andre store kontrakter i registeret siden 2024.`}${leder ? ` ${esc(leder.navn)} er øverste leder.` : ''}</p><div id="tilV" class="noprint"></div>${B.snart.length ? `<h3>Går også ut hos kunden</h3>${merLi(B.snart, 3, slippLi, 'fr slipp', 20)}` : ''}</section>
  <section><h2>Kilder og forbehold</h2><p>TED (Tenders Electronic Daily), © Den europeiske union, lest ${esc(date(A.hentet, true))}. Bare kontrakter over EØS-terskelen er med. «Lignende» er funnet på kunde, varegruppe og ord i tittelen, og kan gjelde noe annet. Vi vet ikke hvem som faktisk leverer tilbud, bare hvem som har vunnet før. Verdien av en rammeavtale er ofte et tak. Sjekk alltid kunngjøringen.</p></section></article>`;
  document.title = `${T} – Maktkartet`; tilbudVei(o.k, h);
}
/** Fyller inn hvem du kjenner som er nær kunden. Nettverket er stort, så resten av arket vises først. */
async function tilbudVei(navn, h) {
  const g = await proGraph(); if (location.hash !== h || !$('tilV')) return; kNames(); const n = kFind(navn.replace(/ v\/ .*$/, '')), t = nettTekst(); if (!n) return;
  const K = t && kNaer(g, n.key), F = t ? checkList(g, t).filter(r => r.s === 'sikker' && r.hits[0] !== n).map(r => ({ x: r.hits[0], es: K.vei(r.hits[0].key) })).filter(r => r.es?.length && r.es.length <= 3).sort((a, b) => a.es.length - b.es.length)[0] : null;
  $('tilV').innerHTML = F ? `<p><b>${esc(F.x.navn)}</b> i listen din er ${F.es.length === 1 ? 'direkte koblet til kunden' : `${nf(F.es.length)} ledd fra kunden`}. <a href="#veien-${esc(n.key)}">Se veien inn</a></p>` : `<p><a href="#veien-${esc(n.key)}">Se hvem du kjenner som er nær kunden</a></p>`;
}
/** Alt konkurrentarket trenger om én leverandør. Ren funksjon. */
function konkBrief(A, K, i, idag) {
  const R = K.rader.filter(r => r[4].includes(i)), tell = f => { const m = new Map(); for (const r of R) { const k = f(r); if (k === '' || k == null) continue; const o = m.get(k) || { k, n: 0, sum: 0, d: '' }; o.n++; if (r[4].length === 1 && !r[7]) o.sum += r[5]; if (r[1] > o.d) o.d = r[1]; m.set(k, o); } return [...m.values()].sort((a, b) => b.n - a.n || b.sum - a.sum); };
  const T = R.map(r => A.bud?.[r[0]]).filter(Boolean), gr = tell(r => (A.cpv[r[0]] || '').slice(0, 3)), mine = new Set(gr.filter((x, j) => !j || x.n >= R.length / 5).slice(0, 3).map(x => x.k)), kj = tell(r => r[3]), mot = new Map();
  for (const r of K.rader) if (mine.has((A.cpv[r[0]] || '').slice(0, 3))) for (const j of r[4]) if (j !== i) mot.set(j, (mot.get(j) || 0) + 1);
  return { R, gr, kj, snart: R.map(r => ({ r, s: anbUt(A, r) })).filter(x => x.s && x.s[0] >= idag && x.s[0] <= plussMnd(idag, 24)).sort((a, b) => a.s[0].localeCompare(b.s[0])), bud: T.length >= 4 ? { n: T.length, snitt: T.reduce((a, x) => a + x, 0) / T.length, en: T.filter(x => x === 1).length } : null, mot: [...mot].sort((a, b) => b[1] - a[1]).slice(0, 8) };
}
async function konkurrentView(key) {
  const v = $('v-anbud'), h = location.hash; v.innerHTML = '<p class="loading">Lager konkurrentarket …</p>';
  const A = await loadAnbud(); if (location.hash !== h) return;
  const i = A ? KON.levNr.get(key) ?? KON.lev.findIndex(l => !/^\d{9}$/.test(l[0]) && slug(l[1]) === key) : -1, l = i >= 0 && KON.lev[i];
  if (!l) { v.innerHTML = '<h1>Fant ikke selskapet</h1><p>Det har ikke vunnet noen store offentlige kontrakter siden 2024. <a href="#anbud">Søk på nytt</a>.</p>'; return; }
  const idag = naaOslo().slice(0, 10), B = konkBrief(A, KON, i, idag), alle = Object.values(A.bud), snitt = alle.reduce((a, x) => a + x, 0) / (alle.length || 1), ar = B.snart.filter(x => x.s[0] <= plussMnd(idag, 12)).length, G = B.gr.filter(x => anbKode(x.k)), maks = G[0]?.n || 1, harNr = /^\d{9}$/.test(l[0]);
  v.innerHTML = `<article class="rap bred"><p class="meta noprint"><a href="#anbud">← Anbud og kontrakter</a></p><header><p class="meta">Konkurrentark</p><h1>${esc(l[1])}</h1><p class="lede">Har vunnet ${pl(l[2], 'stor offentlig kontrakt', 'store offentlige kontrakter')} siden 2024.${l[3] ? ` De selskapet har alene, er verdt inntil <b>${money2(l[3] * 1000)}</b>.` : ''}${ar ? ` ${pl(ar, 'av avtalene går', 'av avtalene går')} ut det neste året.` : ''}</p>
  <p class="rapa">${harNr ? `<a class="btn" href="#org-${esc(l[0])}">Eiere, styre og regnskap</a>` : ''}<button type="button" class="linkbtn" data-rprint>Lagre som PDF</button>${harNr ? `<a href="#penger-${esc(l[0])}">Pengesporet</a>` : ''}</p></header>
  ${B.snart.length ? `<section><h2>Her kan du slå dem</h2><p>Avtalene som går ut de neste to årene. Kunden må som regel lyse ut på nytt.</p>${merLi(B.snart, 6, slippLi, 'fr slipp', 40)}</section>` : ''}
  <div class="cols2 even">${G.length ? `<section><h2>Det de vinner</h2><ul class="stolp ant">${G.slice(0, 7).map(x => `<li><span>${esc(anbKode(x.k))}</span><i style="--w:${Math.round(100 * x.n / maks)}%"></i><b>${nf(x.n)}</b></li>`).join('')}</ul></section>` : ''}<section><h2>Kundene deres</h2>${merLi(B.kj, 6, x => `<li><span><a href="#anbud-${encodeURIComponent(KON.kjop[x.k][1])}">${esc(KON.kjop[x.k][1])}</a><span class="meta">${pl(x.n, 'kontrakt', 'kontrakter')}, sist ${esc(mndAar(x.d))}</span></span><b class="n">${x.sum ? money2(x.sum * 1000) : ''}</b></li>`, 'sakm tema', 40)}</section></div>
  ${B.bud ? `<section><h2>Hvor hard konkurranse de møter</h2><p>Når selskapet vinner, har kunden i snitt fått <b>${fmtNum(B.bud.snitt, 1)} tilbud</b>. Snittet for alle er ${fmtNum(snitt, 1)}.${B.bud.en ? ` I ${nf(B.bud.en)} av ${nf(B.bud.n)} kontrakter var tilbudet deres det eneste.` : ''}</p></section>` : ''}
  ${B.mot.length ? `<section><h2>Andre i de samme markedene</h2><p>${orList(B.mot.map(([j, n]) => `${konkLenke(KON.lev[j])} (${nf(n)})`), 'og')}. Tallet er antall kontrakter i varegruppene der ${esc(l[1])} vinner mest.</p></section>` : ''}
  <section><h2>De siste kontraktene</h2>${merLi(B.R, 5, x => konRad(x), 'sakm tema', 40)}${B.R[0] ? innsynHtml(B.R[0]) : ''}</section>
  <section><h2>Kilder og forbehold</h2><p>TED (Tenders Electronic Daily), © Den europeiske union, lest ${esc(date(A.hentet, true))}. Bare kontrakter over EØS-terskelen er med. Vi ser hvem som vant, ikke hvem som tapte. Verdien av en rammeavtale er ofte et tak, og avtaler med flere leverandører teller ikke i summene. Datterselskaper står for seg selv.</p></section></article>`;
  document.title = `${l[1]}: konkurrentark – Maktkartet`;
}
/** Bransjene der oppdragsgiverne oftest får bare ett tilbud. Minst 20 kontrakter, så tallet betyr noe. */
function anbSvak(A, K, min = 20) {
  return A.bransjer.map(b => { const er = anbTreff(A, b.navn), T = K.rader.filter(r => A.bud?.[r[0]] && er(r[2], A.cpv[r[0]])).map(r => A.bud[r[0]]); return { b, n: T.length, en: T.filter(x => x === 1).length, snitt: T.reduce((a, x) => a + x, 0) / (T.length || 1) }; }).filter(x => x.n >= min && x.en).sort((a, b) => b.en / b.n - a.en / a.n);
}
/** En avtale som varer hele dagen, som kalenderfil med påminnelse en uke og en dag før. */
function dagIcs({ id, d, tittel, tekst }) {
  const e = s => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n'), al = t => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Frist', `TRIGGER:-P${t}D`, 'END:VALARM'];
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Maktkartet//Frister//NO', 'BEGIN:VEVENT', `UID:${id}@maktkartet`, `DTSTAMP:${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`, `DTSTART;VALUE=DATE:${d.replace(/-/g, '')}`, `SUMMARY:${e(tittel)}`, `DESCRIPTION:${e(tekst)}`, ...al(7), ...al(1), 'END:VEVENT', 'END:VCALENDAR'];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n') + '\r\n'], { type: 'text/calendar' })); a.download = `frist-${slug(tittel).slice(0, 40)}.ics`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function anbClick(e) {
  const f = e.target.closest('[data-anbfo]'), i = e.target.closest('[data-anbics]'), c = e.target.closest('[data-anbcsv]'), A = await loadAnbud(); if (!A) return;
  if (f) { const on = await anbToggle(f.dataset.anbfo); if (location.hash === '#idag') return idagView(); f.setAttribute('aria-pressed', String(on)); if (f.classList.contains('btn')) f.textContent = on ? 'Slutt å følge' : 'Følg markedet'; toast(on ? 'Du følger markedet <a href="#idag">Min dag</a>' : 'Du følger ikke markedet lenger'); }
  if (i) { const a = A.aapne.find(x => x.id === i.dataset.anbics); if (a) dagIcs({ id: 'anbud-' + a.id, d: a.f, tittel: `Tilbudsfrist: ${anbTit(a.c, a.k, a.t)}`, tekst: `${a.t}. ${a.k}. Sjekk klokkeslettet i kunngjøringen.\n${tedUrl(a.id)}` }); }
  if (c) { const b = anbBrief(A, KON, c.dataset.anbcsv, naaOslo().slice(0, 10)), LV = r => r[4].map(i => KON.lev[i][1]).join(', ');
    csvSave([['type', 'hva', 'tittel', 'fylke', 'oppdragsgiver', 'leverandor', 'verdi_kr', 'kunngjort', 'frist_eller_slutt', 'antall_tilbud', 'lenke'], ...b.apne.map(a => ['åpen', anbKode(a.c), a.t, anbSted(a.id).join(', '), a.k, '', a.b ? a.b * 1000 : '', a.d, a.f, '', tedUrl(a.id)]), ...b.R.map(r => ['kontrakt', anbKode(A.cpv[r[0]]), r[2], anbSted(r[0]).join(', '), KON.kjop[r[3]][1], LV(r), r[5] ? r[5] * 1000 : '', r[1], A.slutt[r[0]]?.[0] || '', A.bud[r[0]] || '', tedUrl(r[0])])], 'marked-' + slug(c.dataset.anbcsv)); }
}

/* ---------- Pro: innsideradaren. Når flere ledere kjøper samtidig, og hva andre gjør i samme aksje ---------- */
/** Handlene de siste dagene samlet per selskap. Samme beløp samme dag er én handel meldt for flere.
    Meldingene staver mellomnavn ulikt, så samme for- og etternavn i samme selskap telles som én. Ren funksjon. */
function innsideRadar(L, fra) {
  const m = new Map(), sett = new Map();
  for (const x of L) {
    if (!['K', 'S'].includes(x.k) || x.d < fra) continue; const o = m.get(x.sel) || { sel: x.sel, kj: new Map(), se: new Map(), sumK: 0, sumS: 0, d: '', rader: [] }; m.set(x.sel, o);
    const hvem = x.via && !x.navn ? x.via : x.navn || (x.flere ? 'Flere innsidere' : ''), k = [x.sel, x.d, x.k, x.ver || x.ant || x.id].join('|'), til = x.k === 'K' ? o.kj : o.se, ord = hvem.toLowerCase().split(/\s+/), hk = x.navn && ord.length > 2 ? `${ord[0]} ${ord.at(-1)}` : ord.join(' ');
    if (hvem) { const p = til.get(hk) || { navn: hvem, rolle: x.rolle || '', ver: 0, x }; if (!sett.has(k)) p.ver += x.ver || 0; til.set(hk, p); }
    if (!sett.has(k)) { sett.set(k, 1); if (x.k === 'K') o.sumK += x.ver || 0; else o.sumS += x.ver || 0; o.rader.push(x); }
    if (x.d > o.d) o.d = x.d;
  }
  return [...m.values()].map(o => ({ ...o, nK: o.kj.size, nS: o.se.size }));
}
const TOPPSJEF = /\b(ceo|chief executive|konsernsjef|daglig leder|administrerende|adm\. ?dir|chair(man|person|woman)?|styreleder|styrets leder|cfo|finansdirektør)\b/i;
/** Det som gjør et kjøp mer interessant, i klartekst. */
function innsideTegn(o) {
  const st = stockByName(o.sel), sh = shortFor(o.sel), T = [], dag = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
  if (o.nK >= 2) T.push(`${nf(o.nK)} forskjellige har kjøpt`);
  const sj = [...o.kj.values()].find(p => TOPPSJEF.test(p.rolle)); if (sj) T.push('toppledelsen er med');
  if (o.nK && !o.nS && o.nK > 1) T.push('ingen har solgt');
  if (sh?.pst >= 0.5) T.push(`fond har shortet ${pctx(sh.pst)} av aksjene`);
  const fl = (st?.flag || []).filter(f => f.retning === 'opp' && f.d >= dag(90) && f.eier); if (fl.length) T.push(`${fl[0].eier} har kjøpt seg opp${fl[0].pst ? ` til ${pctx(fl[0].pst)}` : ''}`);
  const pol = (D.trades || []).filter(t => t.k === 'K' && !t.arkiv && t.d >= dag(180) && stockByName(t.sel) === st && st); if (pol.length) T.push(`${pl(new Set(pol.map(t => t.rep)).size, 'politiker', 'politikere')} har kjøpt siste halvår`);
  return T;
}
const IR = { v: 'kj' };
const IRV = { kj: ['Kjøper', 'Selskapene der ledere og styremedlemmer kjøper aksjer selv. Øverst står de der flest har kjøpt.', o => o.nK && o.sumK > o.sumS], flere: ['Flere samtidig', 'Minst tre forskjellige innsidere har kjøpt de siste 60 dagene.', o => o.nK >= 3], mot: ['Mot shorterne', 'Innsiderne kjøper, mens fond har veddet på at kursen skal falle.', o => o.nK && o.sumK > o.sumS && (shortFor(o.sel)?.pst || 0) >= 0.5], se: ['Selger', 'Selskapene der innsiderne selger mer enn de kjøper.', o => o.nS && o.sumS > o.sumK] };
function radarInnside(v) {
  const fra = new Date(Date.now() - 60 * DAY).toISOString().slice(0, 10), selg = v === 'se';
  return innsideRadar(D.innside || [], fra).filter(IRV[v][2]).sort((a, b) => selg ? b.sumS - a.sumS : b.nK - a.nK || b.sumK - a.sumK);
}
function innsideKort(o, selg = false) {
  const P = [...(selg ? o.se : o.kj).values()].sort((a, b) => b.ver - a.ver), T = selg ? [] : innsideTegn(o), siste = o.rader.filter(x => x.k === (selg ? 'S' : 'K')).sort((a, b) => b.d.localeCompare(a.d))[0];
  return `<li><span><b>${stockLink(o.sel)}</b>${T.length ? `<span class="tegn">${T.map(t => esc(t.replace(/^./, c => c.toUpperCase()))).join('. ')}.</span>` : ''}<span class="meta">${P.slice(0, 4).map(p => `${p.x.naer ? 'En nærstående til ' : ''}${insiderLink(p.navn)}${p.ver ? ` ${kr(p.ver)}` : ''}`).join(', ')}${P.length > 4 ? ` og ${P.length - 4} til` : ''}</span><span class="meta">Sist ${sdate(o.d)}${siste?.u ? `, <a href="${url(siste.u)}" rel="noopener">børsmeldingen</a>` : ''}.</span></span><b class="n">${money2(selg ? o.sumS : o.sumK)}</b></li>`;
}
function kjopView() {
  const v = $('v-kjop'), L = radarInnside(IR.v), n = Object.fromEntries(Object.keys(IRV).map(k => [k, radarInnside(k).length]));
  v.innerHTML = `<h1>Hva kjøper sjefene selv?</h1><p class="lede">Ledere og styremedlemmer kjenner selskapet best, og må melde fra når de handler aksjene. Vi leser alle meldingene på Oslo Børs og viser hvor flere kjøper samtidig, og hva fond, storeiere og politikere gjør i samme aksje.</p>
  <div class="row filt" role="group" aria-label="Velg liste">${Object.entries(IRV).map(([k, [l]]) => `<button type="button" class="ghost" data-ir="${k}" aria-pressed="${IR.v === k}">${l} (${nf(n[k])})</button>`).join('')}</div>
  <section class="block"><p>${esc(IRV[IR.v][1])}</p>${L.length ? merLi(L, 12, o => innsideKort(o, IR.v === 'se'), 'sakm tema ir', 60) : '<p class="empty">Ingen akkurat nå.</p>'}</section>
  <p class="meta">Gjelder de siste 60 dagene. Handler uten oppgitt beløp er med i listen, men ikke i summen. Program for alle ansatte og selskapets egne tilbakekjøp er holdt utenfor. Meldingene tolkes automatisk, så sjekk originalen. Innsidere kan handle av mange grunner. Dette er opplysninger, ikke råd om å kjøpe eller selge. Kilder: Oslo Børs (NewsWeb), Finanstilsynets shortregister og Stortingets interesseregister.</p>${proNote()}`;
}

/* ---------- Pro: pengesporet. Fra det offentlige, gjennom selskapet, til eierne og partiene ---------- */
/** Selskapene med mest fra det offentlige: tilskudd + kontrakter de har alene. Kr. */
function pengeTopp() {
  const m = new Map(), ta = (nr, navn) => { if (!m.has(nr)) m.set(nr, { nr, navn, til: 0, kon: 0 }); return m.get(nr); };
  for (const r of STO?.mott || []) if (r[2] > 0) ta(r[0], r[1]).til = r[2] * 1000;
  for (const l of KON?.lev || []) if (/^\d{9}$/.test(l[0]) && l[3]) { const o = ta(l[0], l[1]); o.kon = l[3] * 1000; }
  return [...m.values()].map(o => ({ ...o, sum: o.til + o.kon })).sort((a, b) => b.sum - a.sum);
}
const eierKant = e => e.k === 'stat' || e.k === 'ftf' || e.k === 'flagg' || e.k === 'eide';
const pstAv = e => { const m = /(\d+(?:,\d+)?)\s?%/.exec(e.label || ''); return m ? parseFloat(m[1].replace(',', '.')) : /over halvparten/.test(e.label || '') ? 50.1 : 0; };
/** Bånd videre fra et selskap: hvem som eier, hvem av dem som har gitt til partier, og hvem selskapet har møtt. Ren funksjon av grafen. */
function pengeBand(g, n) {
  const L = g.adj.get(n.key) || [], E = L.filter(e => eierKant(e) && e.b === n).map(e => ({ o: e.a, e, p: pstAv(e) })).filter(x => x.p >= 1 || x.e.k === 'stat').sort((a, b) => b.p - a.p), ut = [...new Map(E.map(x => [x.o.key, x])).values()];
  const gaver = [...L.filter(e => e.k === 'bidrag' && e.a === n).map(e => ({ fra: n, e })), ...ut.filter(x => x.p >= 5).flatMap(x => (g.adj.get(x.o.key) || []).filter(e => e.k === 'bidrag' && e.a === x.o).map(e => ({ fra: x.o, e, p: x.p })))];
  return { eiere: ut, gaver, moter: L.filter(e => e.k === 'mote'), horing: L.filter(e => e.k === 'horing').flatMap(e => e.hs || []), pol: L.filter(e => ['rolle', 'oppgitt', 'aksje'].includes(e.k) && e.a.t === 'pol') };
}
const PEF = { alle: ['Alle', () => true], parti: ['Har gitt til et parti', b => b.gaver.length], mote: ['Har møtt en statsråd', b => b.moter.length], horing: ['Har gitt innspill til Stortinget', b => b.horing.length], pol: ['Politikere er eiere eller i styret', b => b.pol.some(e => e.k !== 'aksje')] };
const PES = { f: 'alle' };
async function pengeView(nr) {
  const v = $('v-penger'), h = location.hash; v.innerHTML = '<p class="loading">Følger pengene …</p>';
  const g = await proGraph(); if (location.hash !== h) return; kNames();
  const find = `<form class="kfind" data-pengf><input type="search" list="kartNames" placeholder="Navn på et selskap" aria-label="Hvilket selskap?" autocomplete="off" required><button type="submit" class="btn">Følg pengene</button></form><p class="meta" data-prom role="status"></p>`;
  if (!nr) {
    const T = pengeTopp(), band = new Map(), B = o => { if (!band.has(o.nr)) { const n = g.nodes.get('c-' + o.nr); band.set(o.nr, n ? pengeBand(g, n) : null); } return band.get(o.nr); }, F = PEF[PES.f][1], L = PES.f === 'alle' ? T : T.slice(0, 3000).filter(o => { const b = B(o); return b && F(b); });
    v.innerHTML = `<h1>Følg pengene</h1><p class="lede">Hvor mye har et selskap fått fra det offentlige? Hvem eier det? Og hvor har eierne sendt penger videre? Vi har koblet Støtteregisteret, de offentlige kontraktene, Aksjonærregisteret og partienes regnskap.</p>${find}
    <section class="block"><div class="bh"><h2>Mest fra det offentlige</h2></div><p>Tilskudd pluss verdien av kontraktene. For rammeavtaler er verdien ofte et tak, ikke det som faktisk blir brukt.</p><div class="row filt" role="group" aria-label="Vis bare selskaper som">${Object.entries(PEF).map(([k, [l]]) => `<button type="button" class="ghost" data-pef="${k}" aria-pressed="${PES.f === k}">${l}</button>`).join('')}</div>
    ${L.length ? merLi(L, 12, o => { const b = B(o), t = b ? [b.gaver.length && `penger til ${esc(names([...new Set(b.gaver.map(x => short(x.e.b.parti || x.e.b.navn)))], 4))}`, b.moter.length && `møtt ${pl(b.moter.length, 'statsråd', 'statsråder')}`, b.horing.length && pl(b.horing.length, 'innspill til Stortinget', 'innspill til Stortinget')].filter(Boolean) : []; return `<li><span><a href="#penger-${esc(o.nr)}">${esc(o.navn)}</a><span class="meta">${[o.til && `${money2(o.til)} i tilskudd`, o.kon && `${money2(o.kon)} i kontrakter`].filter(Boolean).join(', ')}${t.length ? `. ${t.join(', ').replace(/^./, c => c.toUpperCase())}` : ''}</span></span><b class="n">${money2(o.sum)}</b></li>`; }, 'sakm tema', 100) : '<p class="empty">Ingen selskaper med dette.</p>'}</section>
    <p class="meta">At to ting står i samme liste, betyr ikke at det ene har ført til det andre. Kilder: Støtteregisteret, TED (kontrakter over EØS-terskelen siden 2024, bare de med én leverandør), Aksjonærregisteret, partifinansiering.no og Stortinget. Datterselskaper står for seg selv.</p>${proNote()}`;
    return;
  }
  const n = g.nodes.get('c-' + nr), S = await stotteFor(nr).catch(() => null), k = konFor(nr); if (location.hash !== h) return;
  const navn = n?.navn || STO?.by.get(nr)?.[1] || k?.l[1]; if (!navn) { v.innerHTML = `<h1>Følg pengene</h1><p>Fant ikke dette selskapet i registrene over støtte, kontrakter eller makt.</p>${find}`; return; }
  const b = n ? pengeBand(g, n) : { eiere: [], gaver: [], moter: [], horing: [], pol: [] }, s = S?.x[0] || [0, 0, 0, 0], kon = (k?.l[3] || 0) * 1000, inn = s[0] + kon, rs = RS(nr), giv = new Map();
  for (const r of S?.x[3] || []) if (r[3] === 0 && r[4]) { const x = STO.giver[r[1]]?.[0] || 'Ikke oppgitt'; giv.set(x, (giv.get(x) || 0) + r[4] * (r[4] >= 1e7 ? 1 : r[7] || 1)); }
  for (const r of k?.R || []) if (r[5] && r[4].length === 1 && !r[7]) { const x = KON.kjop[r[3]][1]; giv.set(x, (giv.get(x) || 0) + r[5] * 1000); }
  const G_ = [...giv].sort((a, b) => b[1] - a[1]), maks = G_[0]?.[1] || 1, tot = b.gaver.reduce((a, x) => a + (parseBelop(x.e.label) || 0), 0), stolpe = ([l, x]) => `<li><span>${esc(l)}</span><i style="--w:${(100 * x / maks).toFixed(1)}%"></i><b>${money2(x)}</b></li>`;
  const steg = (nrr, t, sum, html) => `<li><h2>${t}${sum ? ` <span>${sum}</span>` : ''}</h2>${html}</li>`;
  v.innerHTML = `<article class="rap"><a class="back" href="#penger">← Alle selskapene</a><header><p class="meta">Pengesporet</p><h1>${esc(navn)}</h1><p class="lede">${inn ? `Har ${[s[0] && `fått ${money2(s[0])} i tilskudd`, kon && `${s[0] ? '' : 'fått '}avtaler verdt inntil ${money2(kon)}`].filter(Boolean).join(' og ')} fra det offentlige.` : 'Vi finner ingen tilskudd eller store kontrakter fra det offentlige.'}${b.gaver.length ? ` ${b.gaver.some(x => x.fra === n) ? 'Selskapet' : 'Store eiere'} har gitt penger til ${esc(andList([...new Set(b.gaver.map(x => short(x.e.b.parti || x.e.b.navn)))]))}.` : ''}</p>
  <p class="rapa"><button type="button" class="btn" data-rprint>Lagre som PDF</button>${n ? `<a href="#rapport-${esc(n.key)}">Full rapport</a><a href="#kart-${esc(n.key)}">Se i kartet</a>` : ''}</p></header>
  <ol class="spor">${steg(1, 'Fra det offentlige', inn ? `${kon ? 'inntil ' : ''}${money2(inn)}` : '', `${G_.length ? `<ul class="stolp">${G_.slice(0, 6).map(stolpe).join('')}</ul>` : '<p>Ingen tilskudd eller kontrakter over EØS-terskelen.</p>'}<p class="meta">${[s[0] && `${money2(s[0])} i tilskudd`, kon && `${money2(kon)} i oppgitt verdi på kontraktene`, s[1] && `${money2(s[1])} i skattelettelser`, s[2] && `${money2(s[2])} i garantier`, s[3] && `${money2(s[3])} i lån`].filter(Boolean).join(', ')}${s[1] || s[2] || s[3] ? '. Skattelettelser, garantier og lån er ikke med i summen' : ''}.</p>`)}
  ${steg(2, 'Selskapet', rs?.inn ? money2(rs.inn, rs.valuta) : '', `<p>${rs ? `Hadde ${money2(rs.inn, rs.valuta)} i driftsinntekter i ${esc(rs.aar)}${rs.res != null ? `, og ${rs.res < 0 ? 'et underskudd' : 'et overskudd'} på ${money2(Math.abs(rs.res), rs.valuta)}` : ''}.` : 'Vi har ikke regnskapet til dette selskapet.'} ${n?.href ? `<a href="${hashLink(n.href)}">Se selskapssiden</a>` : ''}</p>`)}
  ${steg(3, 'Eierne', '', b.eiere.length ? `<ul class="rapl sakm">${b.eiere.slice(0, 8).map(x => `<li><span><a href="${nodeHref(x.o)}">${esc(x.o.navn)}</a></span><b class="n">${esc(kShort(x.e) || '')}</b></li>`).join('')}</ul><p class="meta">Eiere vi kjenner fra staten, flaggemeldinger og Aksjonærregisteret. Listen er ikke fullstendig.</p>` : '<p>Vi kjenner ikke eierne. Aksjonærregisteret viser alle, men vi viser bare personer og selskaper med makt.</p>')}
  ${steg(4, 'Videre til partiene', tot ? money2(tot) : '', b.gaver.length ? `<ul class="rapl">${b.gaver.map(x => `<li>${kSentHtmlLenke(x.e)}${x.p ? ` <span class="meta">${esc(x.fra.navn)} eier ${pctx(x.p)}</span>` : ''}</li>`).join('')}</ul>` : '<p>Verken selskapet eller de store eierne vi kjenner, står med bidrag til partier. Private bidrag under 100 000 kroner vises ikke med navn.</p>')}
  ${steg(5, 'Møter og innspill', '', b.moter.length || b.horing.length || b.pol.length ? `<ul class="rapl">${b.moter.map(e => `<li>${kSentHtmlLenke(e)}</li>`).join('')}${b.pol.slice(0, 8).map(e => `<li>${kSentHtmlLenke(e)}</li>`).join('')}${b.horing.length ? `<li>Har gitt innspill eller møtt på høring i ${pl(b.horing.length, 'sak', 'saker')}, sist om «${esc(cut([...b.horing].sort((a, c) => c.d.localeCompare(a.d))[0].t, 110))}».</li>` : ''}</ul>` : '<p>Ingen møter med statsråder eller innspill til Stortinget i registrene våre.</p>')}</ol>
  <section><h2>Forbehold</h2><p>Trinnene viser hva som står i hvert register. De sier ikke at det ene har ført til det andre. Kontraktene er de over EØS-terskelen siden 2024 der selskapet er eneste leverandør. Datterselskaper og morselskap står for seg selv. Kilder: Støtteregisteret, TED, Regnskapsregisteret, Aksjonærregisteret, partifinansiering.no, regjeringens kalender og Stortinget.</p></section></article>`;
  document.title = `${navn}: pengesporet – Maktkartet`;
}
/** «1,5 mill. kr (2023–2025)» → 1500000 */
const parseBelop = s => { const m = /([\d\s\u00a0]+(?:,\d+)?)\s*(mrd|mill)?/i.exec(String(s || '')); return m ? Math.round(parseFloat(m[1].replace(/[\s\u00a0]/g, '').replace(',', '.')) * (/mrd/i.test(m[2] || '') ? 1e9 : /mill/i.test(m[2] || '') ? 1e6 : 1)) || 0 : 0; };
const kSentHtmlLenke = e => kSentence(e, x => `<a href="${nodeHref(x)}">${esc(x.navn)}</a>`, true);

/* ---------- Pro: veien inn. Hvem du kjenner som er nærmest den du vil nå ---------- */
/** Koblinger som ikke betyr at noen har møtt noen, og som derfor aldri er en vei inn: små aksjeposter, handler, shortposisjoner,
    støtte fra samme etat, tillatelser og bistand. En kontrakt teller bare når den er med den du vil nå, for to leverandører kjenner ikke hverandre. */
const LOST = (e, til) => (e.k === 'eide' && e.w < 3) || ['aksje', 'short', 'dommer', 'ftf', 'oppgitt', 'tilsk', 'stotte', 'bistand', 'bigiv', 'havbruk', 'olje'].includes(e.k) || (e.k === 'kontrakt' && e.a.key !== til && e.b.key !== til);
/** Avstanden fra ett navn til alle andre, med samme vekter som kPath: store knutepunkter og parti/komité koster mer. */
function kNaer(g, til, maks = 14) {
  const dist = new Map([[til, 0]]), neste = new Map(), done = new Set(), Q = [[0, til]];
  while (Q.length) {
    const top = Q[0], end = Q.pop(); if (Q.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= end[0]) break; Q[i] = Q[c]; i = c; } Q[i] = end; }
    const [d, k] = top; if (done.has(k)) continue; done.add(k); if (d > maks) break; const her = g.nodes.get(k); if (k !== til && (her.t === 'kom' || her.t === 'domst')) continue;
    // Å gå gjennom et stort knutepunkt koster. Prisen legges på når vi går videre fra det, så endepunktet selv er gratis
    const pris = k === til ? 0 : Math.log2(1 + her.deg) * 0.4;
    for (const e of g.adj.get(k) || []) { if (LOST(e, til)) continue; const m = e.a.key === k ? e.b : e.a; if (done.has(m.key)) continue; const nd = d + 1 + pris + (KWEAK.has(e.k) ? 2 : 0) + (KSTRUCT.has(e.k) ? 0.3 : 0); if (nd < (dist.get(m.key) ?? Infinity)) { dist.set(m.key, nd); neste.set(m.key, [k, e]); let i = Q.length; const x = [nd, m.key]; while (i) { const u = (i - 1) >> 1; if (Q[u][0] <= nd) break; Q[i] = Q[u]; i = u; } Q[i] = x; } }
  }
  return { dist, vei: fra => { const es = []; let k = fra; while (k !== til) { const p = neste.get(k); if (!p) return null; es.push(p[1]); k = p[0]; } return es; } };
}
const NETT = 'eye-nett', nettTekst = () => { const s = store.get(NETT); return typeof s === 'string' ? s : ''; };
let VEI = null;
async function veienView(key) {
  const v = $('v-veien'), h = location.hash; v.innerHTML = '<p class="loading">Henter registrene …</p>';
  const g = await proGraph(); if (location.hash !== h) return; kNames(); const n = key && g.nodes.get(key), t = nettTekst();
  v.innerHTML = `<h1>${n ? `Veien inn til ${esc(n.navn)}` : 'Hvem kjenner noen som kjenner noen?'}</h1><p class="lede">Lim inn navnene på folk du kjenner: kunder, kolleger, styret, kontaktlisten. Skriv hvem du vil nå. Du får vite hvem i nettverket ditt som er nærmest, og hvorfor.</p>
  <form id="veiF" class="veif"><label for="veiT">Hvem vil du nå?</label><input id="veiT" type="search" list="kartNames" placeholder="Person, selskap eller departement" autocomplete="off" required value="${esc(n?.navn || '')}"><label for="veiN">Hvem kjenner du?</label><textarea id="veiN" rows="7" spellcheck="false" autocomplete="off" placeholder="Ett navn eller selskap per linje">${esc(t)}</textarea><label class="chk"><input type="checkbox" id="veiL"${t ? ' checked' : ''}> Husk listen i denne nettleseren</label><p class="rapa"><button type="submit" class="btn">Finn veien inn</button><button type="button" class="linkbtn" data-veieks>Prøv med et eksempel</button></p></form>
  <p class="meta" data-prom role="status"></p><div id="veiO" aria-live="polite"></div><p class="meta">Navnene du limer inn, forlater aldri nettleseren din.</p>${proNote()}`;
  if (n) veiRun(g, n, t);
}
function veiRun(g, n, tekst) {
  const O = $('veiO'), L = checkList(g, tekst), F = L.filter(r => r.s === 'sikker' && r.hits[0] !== n), K = kNaer(g, n.key), T = [...new Map(F.map(r => [r.hits[0].key, r.hits[0]])).values()].map(x => ({ x, d: K.dist.get(x.key), es: K.vei(x.key) })).filter(r => r.es?.length).sort((a, b) => a.es.length - b.es.length || a.d - b.d).slice(0, 12);
  const nær = [...K.dist].filter(([k]) => k !== n.key).map(([k, d]) => ({ x: g.nodes.get(k), d })).filter(r => KPERS(r.x.t) && r.d < 5).sort((a, b) => a.d - b.d).slice(0, 10).map(r => ({ ...r, es: K.vei(r.x.key) })).filter(r => r.es).filter((r, i, A) => A.findIndex(y => nameKey(y.x.navn) === nameKey(r.x.navn)) === i); // samme person kan stå i to registre
  const kjede = es => `<ol class="kjede">${es.map(e => `<li>${kSentHtmlLenke(e)}</li>`).join('')}</ol>`, ledd = r => r.es.length === 1 ? 'Direkte koblet' : `${nf(r.es.length)} ledd unna`;
  VEI = { n, T };
  O.innerHTML = `${tekst.trim() ? T.length ? `<section class="block"><div class="bh"><h2>${esc(T[0].x.navn)} ${T[0].es.length <= 3 ? 'er veien inn' : `er nærmest, men ${nf(T[0].es.length)} ledd unna`}</h2></div>${kjede(T[0].es)}</section>${T.length > 1 ? `<section class="block"><div class="bh"><h2>Andre du kan spørre</h2></div>${T.slice(1).map(r => `<details class="kd1"><summary>${esc(r.x.navn)} <span class="meta">${ledd(r).toLowerCase()}</span></summary>${kjede(r.es)}</details>`).join('')}</section>` : ''}` : `<section class="block"><p>${F.length ? `Ingen av de ${nf(F.length)} vi kjenner igjen, er nær ${esc(n.navn)}.` : 'Ingen av navnene står i registrene våre. Prøv med hele navn, eller med selskaper og organisasjoner du kjenner.'}</p></section>` : ''}
  ${nær.length ? `<section class="block"><div class="bh"><h2>De som er nærmest</h2></div><p>Personene med de sterkeste koblingene til ${esc(n.navn)}. Kjenner du en av dem?</p>${nær.map(r => `<details class="kd1"><summary>${esc(r.x.navn)} <span class="meta">${esc((r.x.rolle || KT[r.x.t][3]).replace(/^./, c => c.toUpperCase()))}, ${ledd(r).toLowerCase()}</span></summary>${kjede(r.es)}</details>`).join('')}</section>` : ''}
  ${tekst.trim() ? `<p class="meta">${nf(F.length)} av ${nf(L.length)} navn sto i registrene. En kobling betyr ikke at de kjenner hverandre, bare at de møtes i et offentlig register. Personer med samme navn kan bli forvekslet, så sjekk før du ringer.</p>` : ''}`;
}

/* ---------- Pro: dagens funn. Det mest oppsiktsvekkende i registrene akkurat nå, skrevet som én setning ---------- */
/** Hvert funn: { id, g: gruppe, t: [før, tallet, etter], h: lenke, k: kilde }. Regnes ut av de samme tallene som sidene viser. */
async function finnFunn() {
  const g = await proGraph(), [A, SK, PA, R] = await Promise.all([loadAnbud(), loadSaker(), loadPaav(), loadRadar().catch(() => null)].map(p => Promise.resolve(p).catch(() => null)));
  const idag = naaOslo().slice(0, 10), F = [], ta = (id, gr, t, h, k) => F.push({ id, g: gr, t, h, k }), dag = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
  if (A) safe(() => {
    const ar = plussMnd(idag, 12), S = KON.rader.map(r => ({ r, s: anbUt(A, r) })).filter(x => x.s && x.s[0] >= idag && x.s[0] <= ar), sum = S.reduce((a, x) => a + x.r[5], 0);
    if (sum) ta('utlop', 'Anbud', ['Offentlige avtaler verdt inntil ', money2(sum * 1000), ' går ut de neste tolv månedene. Hvem vinner dem neste gang?'], '#anbud', 'TED');
    const st = S.filter(x => x.r[4].length === 1 && !x.r[7] && x.r[5]).sort((a, b) => b.r[5] - a.r[5])[0]; if (st) ta('storst', 'Anbud', [`${KON.lev[st.r[4][0]][1]} har en ${st.r[6] ? 'rammeavtale verdt inntil' : 'kontrakt på'} `, money2(st.r[5] * 1000), ` hos ${KON.kjop[st.r[3]][1]}. Den går ut i ${mndAar(st.s[0])}.`], `#anbud-${encodeURIComponent(KON.kjop[st.r[3]][1])}`, 'TED');
    const T = Object.values(A.bud), en = T.filter(x => x === 1).length; if (T.length > 100 && en) ta('ettbud', 'Anbud', ['', `${nf(Math.round(100 * en / T.length))} prosent`, ' av de store offentlige kontraktene vi har tall for, fikk bare ett tilbud.'], '#anbud', 'TED');
    const O = A.aapne.filter(a => a.f >= idag), ap = O.length, sist = O.filter(a => anbForrige(A, KON, a)).length; if (ap) ta('apne', 'Anbud', ['', pl(ap, 'stort anbud', 'store anbud'), ` er åpne akkurat nå.${sist > 9 ? ` For ${nf(sist)} av dem ser du også hvem som sist vant en lignende kontrakt.` : ''}`], '#anbud', 'TED');
  });
  safe(() => {
    const L = radarInnside('kj'), x = L[0]; if (x && x.nK >= 2) ta('innside', 'Børs', ['', `${nf(x.nK)} ledere og styremedlemmer`, ` i ${x.sel} har kjøpt aksjer${x.sumK ? ` for ${money2(x.sumK)}` : ''} de siste 60 dagene.`], '#kjop', 'Oslo Børs');
    const m = radarInnside('mot')[0]; if (m) ta('mot', 'Børs', [`Fond har shortet `, pctx(shortFor(m.sel).pst), ` av ${m.sel}. Innsiderne kjøper likevel.`], '#kjop', 'Oslo Børs og Finanstilsynet');
  });
  safe(() => { const x = pengeTopp().sort((a, b) => b.til - a.til)[0]; if (x?.til) ta('penger', 'Penger', [`${x.navn} har fått `, money2(x.til), ' i tilskudd fra det offentlige.'], `#penger-${x.nr}`, 'Støtteregisteret'); });
  safe(() => { const n = R?.antall?.saker || R?.saker?.length, p = R?.antall?.personer; if (n && p) ta('radar', 'Politikk', ['', pl(p, 'stortingsrepresentant', 'stortingsrepresentanter'), ` har behandlet saker om selskaper eller bransjer de selv har interesser i. Det er lov, men greit å vite.`], '#radar', 'Stortinget og interesseregisteret'); });
  if (SK?.sp) safe(() => { const o = paaVeiOpp(SK).find(o => !/budsjett|forlik/.test(o.w)); if (o) ta('tema', 'Politikk', [`«${o.w.charAt(0).toUpperCase() + o.w.slice(1)}» er på vei opp på Stortinget: `, pl(o.ny, 'spørsmål', 'spørsmål'), ` på 30 dager, mot ${o.gml < 3 ? 'nesten ingen' : `${nf(Math.round(o.gml / 3))} i måneden`} før.`], `#sak-${encodeURIComponent(o.w)}`, 'Stortinget'); });
  if (PA) safe(() => { const x = frister(PA, naaOslo()).find(x => x.type === 'innspill' || x.type === 'mote'); if (x) ta('frist', 'Politikk', [`Fristen for innspill om «${cut(x.h.t, 90)}» går ut `, omDager(x.d), `.${hAnt(x.h) ? ` ${nf(hAnt(x.h))} har gitt innspill.` : ''}`], `#innspill-${x.h.id}`, 'Stortinget'); });
  if (SK?.avv?.length) safe(() => { const S = SK.avv.filter(x => byId[x[0]] && x[2] >= dag(120)).length; if (S > 3) ta('avvik', 'Politikk', ['', `${nf(S)} ganger`, ' har en representant stemt mot sitt eget parti de siste fire månedene. Vi vet hvem, og i hvilke saker.'], '#funn-avvik', 'Stortinget'); });
  safe(() => { const n = [...g.nodes.values()].filter(x => x.deg).length; ta('kart', 'Nettverk', ['Vi har koblet ', `${nf(n)} navn`, ` med ${nf(g.edges.length)} koblinger. Se hvem du kjenner som er nærmest den du vil nå.`], '#veien', 'Offentlige registre'); });
  return F;
}
/** Lenke innad på siden, også når søkeordet i den er kodet (%C3%B8). Alt annet blir til Pro-forsiden. */
const intern = h => /^#[\wæøåÆØÅ%().,!~*'-]*$/.test(h) ? esc(h) : '#pro';
const funnTekst = f => f.t.join(''), funnHtml = f => `${esc(f.t[0])}<b>${esc(f.t[1])}</b>${esc(f.t[2])}`;
const funnLi = f => `<li><p><a href="${intern(f.h)}">${funnHtml(f)}</a></p><p class="meta">Kilde: ${esc(f.k)}. <button type="button" class="linkbtn" data-funnbilde="${esc(f.id)}">Lag bilde</button></p></li>`;
/** Tar ett funn fra hvert tema på rundgang, så listen ikke blir bare anbud. */
const spredt = L => { const m = new Map(); for (const f of L) { const a = m.get(f.g) || []; m.set(f.g, a); a.push(f); } return Array.from({ length: L.length }, (_, i) => [...m.values()].map(a => a[i])).flat().filter(Boolean); };
let FUNN = null;
async function funnView(apen = '') {
  const v = $('v-funn'), h = location.hash; if (!v.firstChild) v.innerHTML = '<p class="loading">Leter i registrene …</p>';
  const [F, M] = await Promise.all([finnFunn(), funnMer().catch(() => [])]); FUNN = F; if (location.hash !== h) return;
  v.innerHTML = `<h1>Dagens funn</h1><p class="lede">Det som skiller seg ut i registrene akkurat nå, regnet ut på nytt hver gang siden oppdateres. Trykk på et funn for å se tallene bak, eller lag et bilde du kan dele.</p><ul class="funn">${FUNN.map(funnLi).join('')}</ul>
  ${M.length ? `<section class="block mer"><div class="bh"><h2>Se hele listene</h2><button type="button" class="linkbtn" data-rprint>Lagre som PDF</button></div>${M.map(([k, t, n, f]) => `<details class="kd1" id="funn-${k}"${k === apen ? ' open' : ''}><summary>${t} <span class="meta">${nf(n)}</span></summary>${f}</details>`).join('')}</section>` : ''}
  <p class="meta">Kilder: Stortingets åpne data, interesseregisteret, Oslo Børs, TED og Støtteregisteret. Utvalget er laget av regler, ikke av en redaksjon, og sier ikke at noe er galt. Lest ${esc(date(D.hentet, true))}.</p>${proNote()}`;
  if (apen) $(`funn-${apen}`)?.scrollIntoView({ block: 'start' });
}
// I PDF-en skal listene være åpne. De lukkes igjen etterpå.
addEventListener('beforeprint', () => document.querySelectorAll('.view:not([hidden]) .mer details:not([open])').forEach(d => { d.open = true; d.dataset.pdf = '1'; }));
addEventListener('afterprint', () => document.querySelectorAll('details[data-pdf]').forEach(d => { d.open = false; delete d.dataset.pdf; }));
/** Funnet som et kvadratisk bilde for sosiale medier: mørk bunn, stor tekst, tallet i gult, kilde og adresse nederst. */
async function funnBilde(f) {
  await document.fonts?.ready; const S = 1080, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), F = '"Schibsted Grotesk",system-ui,sans-serif';
  x.fillStyle = '#0e141c'; x.fillRect(0, 0, S, S);
  // Salen i miniatyr, som i logoen: ett sete er gult
  for (let r = 0; r < 7; r++) { const R = 210 + r * 48, n = 9 + r * 3; for (let i = 0; i < n; i++) { const a = Math.PI * (1 - i / (n - 1)), gul = r === 3 && i === 7; x.beginPath(); x.arc(S - 150 + R * Math.cos(a), S + 40 - R * Math.sin(a), gul ? 17 : 12, 0, 7); x.fillStyle = gul ? '#f5d443' : `rgba(239,234,224,${.05 + r * .018})`; x.fill(); } }
  x.textBaseline = 'alphabetic'; x.fillStyle = '#efeae0'; x.font = `800 40px ${F}`; x.fillText('Maktkartet', 80, 118);
  const O = f.t.flatMap((t, i) => t.split(/(\s+)/).filter(Boolean).map(w => [w, i === 1])); let fs = 88, L;
  for (; fs >= 46; fs -= 3) { x.font = `760 ${fs}px ${F}`; L = [[]]; let b = 0; for (const [w, g] of O) { const lw = x.measureText(w).width; if (b + lw > S - 160 && w.trim()) { L.push([]); b = 0; } if (!b && !w.trim()) continue; L.at(-1).push([w, g, b]); b += lw; } if (L.length * fs * 1.14 < 640) break; }
  L.forEach((l, i) => l.forEach(([w, g, b]) => { x.fillStyle = g ? '#f5d443' : '#efeae0'; x.fillText(w, 80 + b, 260 + i * fs * 1.14); }));
  x.fillStyle = '#c9cdd0'; x.font = `500 30px ${F}`; x.fillText(`Kilde: ${f.k}, ${new Date(D.hentet).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })}`, 80, S - 84);
  return c;
}
async function funnLagre(id) {
  const f = (FUNN || (FUNN = await finnFunn())).find(x => x.id === id); if (!f) return; const c = await funnBilde(f);
  c.toBlob(async b => {
    const fil = new File([b], `maktkartet-${id}.png`, { type: 'image/png' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [fil] })) { try { await navigator.share({ files: [fil], text: funnTekst(f) }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fil.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Bildet er lagret');
  }, 'image/png');
}

/* ---------- Pro: min dag. Alt du følger, på én side ---------- */
async function idagView() {
  const v = $('v-idag'); if (!v.firstChild) v.innerHTML = '<p class="loading">Samler det du følger …</p>';
  const g = await proGraph(), [A, SK, PA] = await Promise.all([loadAnbud(), loadSaker(), loadPaav()]), F = FUNN || (FUNN = await finnFunn()); if (location.hash !== '#idag') return; kNames();
  const idag = naaOslo().slice(0, 10), AL = anbList(), TL = temaList(), WL = watchList(), til = naaOslo(Date.now() + 21 * DAY), nytt = [], fr = [], mark = AL.map(x => ({ x, b: A && anbBrief(A, KON, x.q, idag) })).filter(o => o.b), fy = A ? anbFylke() : '';
  for (const { x, b } of mark) { const har = new Set(x.ids), N = b.apne.filter(a => !har.has(a.id) && iFylke(a.id, fy)); if (N.length) nytt.push(`<li><span><b>${pl(N.length, 'nytt anbud', 'nye anbud')}</b> i <a href="#anbud-${encodeURIComponent(x.q)}">${esc(x.q)}</a></span><span class="meta">${N.slice(0, 3).map(a => `<a href="${anbId(a.id)}">${esc(anbTit(a.c, a.k, a.t))}</a>`).join(', ')}</span></li>`); for (const a of b.apne) if (a.f <= til.slice(0, 10) && iFylke(a.id, fy)) fr.push({ d: a.f, h: `<a href="${anbId(a.id)}">${esc(anbTit(a.c, a.k, a.t))}</a><span class="meta">Tilbudsfrist. ${esc(a.t)}</span>` }); }
  for (const t of TL) { const N = temaNytt(SK, t), b = sakBrief(SK, t.q); if (N.length) nytt.push(`<li><span><b>${pl(N.length, 'nyhet', 'nyheter')}</b> om <a href="#sak-${encodeURIComponent(t.q)}">${esc(t.q)}</a></span><span class="meta">${N.slice(0, 2).map(s => `${s.s ? 'Avgjort' : 'Ny sak'}: ${esc(s.t)}`).join('. ')}</span></li>`); for (const x of frister({ horinger: temaHoringer(PA, t.q, new Set((b?.saker || []).map(s => String(s.id)))) }, naaOslo())) if (x.d <= til) fr.push({ d: x.d, h: `<a href="#innspill-${esc(x.h.id)}">${esc(x.h.t)}</a><span class="meta">${esc(FTXT[x.type])}</span>` }); }
  for (const w of WL) { const n = g.nodes.get(w.k), d = n ? watchDiff(w.s, watchSnap(g, w.k)) : null; if (d && (d.nye.length || d.borte.length)) nytt.push(`<li><span><b>${pl(d.nye.length + d.borte.length, 'endring', 'endringer')}</b> hos <a href="#rapport-${esc(w.k)}">${esc(n.navn)}</a></span><span class="meta">${esc(cut([...d.nye, ...d.borte.map(s => 'Borte: ' + s)][0], 170))}</span></li>`); }
  fr.sort((a, b) => a.d.localeCompare(b.d)); const FR = [...new Map(fr.map(x => [x.d + x.h, x])).values()], ut = mark.flatMap(o => o.b.snart).filter(x => iFylke(x.r[0], fy)).sort((a, b) => a.s[0].localeCompare(b.s[0])), UT = [...new Map(ut.map(x => [x.r[0], x])).values()], tomt = !AL.length && !TL.length && !WL.length, time = +naaOslo().slice(11, 13), hils = time < 5 ? 'God natt' : time < 10 ? 'God morgen' : time < 18 ? 'God dag' : 'God kveld';
  const valg = (L, har, attr, max) => `<div class="chips" role="group">${L.slice(0, max).map(t => `<button type="button" class="ghost" ${attr}="${esc(t)}" aria-pressed="${har(t)}">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</button>`).join('')}${L.length > max ? `<details class="kd1"><summary>Vis ${L.length - max} til</summary><div class="chips">${L.slice(max).map(t => `<button type="button" class="ghost" ${attr}="${esc(t)}" aria-pressed="${har(t)}">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</button>`).join('')}</div></details>` : ''}</div>`;
  const oppsett = `${A ? `<h3>Hva selger du?</h3>${valg(A.bransjer.map(b => b.navn), anbFulgt, 'data-anbfo', 10)}${fylkeValg(A, fy)}` : ''}<h3>Hvilke saker følger du?</h3>${valg(Object.keys(TEMA), t => TL.some(x => x.q === t), 'data-sakfo2', 10)}<h3>Hvem vil du følge?</h3><form class="kfind" data-vaktf><input type="search" list="kartNames" placeholder="Person, selskap eller parti" aria-label="Legg til navn" autocomplete="off" required><button type="submit" class="btn">Legg til</button></form><p class="meta" data-prom role="status"></p>${WL.length ? `<p>Du følger ${WL.map(w => `<a href="#rapport-${esc(w.k)}">${esc(w.n)}</a>`).join(', ')}. <a href="#vakt">Endre</a></p>` : ''}`;
  v.innerHTML = `<h1>${hils}</h1><p class="lede">${tomt ? 'Velg hva du er opptatt av, så blir dette din egen morgenbrief: nye anbud, frister, saker og endringer, uten at du må lete.' : nytt.length ? `${pl(nytt.length, 'ting har', 'ting har')} skjedd siden sist.` : 'Ingenting nytt siden sist. Her er det som kommer.'}</p>
  ${tomt ? `<section class="block">${oppsett}</section>` : ''}
  ${nytt.length ? `<section class="block"><div class="bh"><h2>Nytt for deg</h2><button type="button" class="linkbtn" data-dagsett>Marker som sett</button></div><ul class="rapl sakl">${nytt.join('')}</ul></section>` : ''}
  ${FR.length ? `<section class="block"><div class="bh"><h2>Frister de neste tre ukene</h2></div>${merLi(FR, 8, x => `<li><time datetime="${esc(x.d)}">${esc(fDag(x.d))}</time><div>${x.h}</div><b class="n">${esc(omDager(x.d))}</b></li>`, 'fr')}</section>` : ''}
  ${UT.length ? `<section class="block"><div class="bh"><h2>Kontrakter som går ut i markedene dine</h2></div>${merLi(UT, 5, slippLi, 'fr slipp', 30)}</section>` : ''}
  <section class="block"><div class="bh"><h2>Dagens funn</h2><a href="#funn">Alle</a></div><ul class="funn">${spredt(F).slice(0, 4).map(funnLi).join('')}</ul></section>
  ${tomt ? '' : `<section class="block"><details class="kd1"><summary>Endre hva du følger</summary>${oppsett}</details></section>`}
  <p class="meta">Det du følger, lagres bare i denne nettleseren. Varsel på e-post kommer når kontoer er på plass. Til da kan du abonnere på <a href="#frister">frister</a> og <a href="#anbud">anbud</a> i kalenderen din.</p>${proNote()}`;
}
/** Alt nytt er lest: ta nye øyeblikksbilder av det du følger. */
async function dagSett() {
  const g = await proGraph(), A = await loadAnbud(), SK = await loadSaker(), t = new Date().toISOString();
  if (A) { const L = anbList().map(x => ({ ...x, t, ids: (anbBrief(A, KON, x.q, naaOslo().slice(0, 10))?.apne || []).map(a => a.id) })); store.set(ANBL, L.length ? L : null); }
  const T = temaList().map(x => ({ ...x, t, ids: (sakBrief(SK, x.q)?.saker || []).map(s => String(s.id) + s.s) })); store.set(TEMAL, T.length ? T : null);
  const W = watchList().map(x => (g.nodes.has(x.k) ? { ...x, t, s: watchSnap(g, x.k) } : x)); store.set(VAKT, W.length ? W : null); idagView();
}

/* ---------- Pro: forsiden ---------- */
/** Ett søk på tvers av alt: anbud, Stortinget, navn og penger. Viser hva som finnes, så du ser verdien med dine egne ord. */
async function proSok(q) {
  const O = $('proO'); O.innerHTML = '<p class="loading">Leter i alle registrene …</p>';
  const g = await proGraph(), [A, SK] = await Promise.all([loadAnbud(), loadSaker()]), idag = naaOslo().slice(0, 10), U = [], s = q.trim().toLowerCase(), e = encodeURIComponent, stor = t => t.charAt(0).toUpperCase() + t.slice(1);
  const n = [...g.nodes.values()].find(x => x.navn.toLowerCase() === s || coKey(x.navn) === coKey(q) && coKey(q).length > 3) || (s.length > 3 ? [...g.nodes.values()].filter(x => x.navn.toLowerCase().split(/[\s-]+/).join(' ').startsWith(s + ' ')).sort((a, b) => b.deg - a.deg)[0] : null);
  if (n) { U.push([`#rapport-${n.key}`, `Bakgrunnsrapport om ${n.navn}`, `${pl(n.deg, 'kobling', 'koblinger')}. ${kSay(g, n, 3)}`]); U.push([`#veien-${n.key}`, `Veien inn til ${n.navn}`, 'Finn ut hvem du kjenner som er nærmest.']); { const l = A && n.nr && KON.lev[KON.levNr.get(String(n.nr))]; if (l) U.push([konkId(l), `${l[1]} som konkurrent`, `${pl(l[2], 'offentlig kontrakt', 'offentlige kontrakter')} siden 2024, når de går ut, og hvem som er kundene.`]); } if (n.nr) { const b = pengeTopp().find(x => x.nr === n.nr); if (b) U.push([`#penger-${n.nr}`, 'Pengesporet', `Tilskudd og avtaler med det offentlige verdt inntil ${money2(b.sum)}.`]); } }
  const b = A && s.length > 1 && anbBrief(A, KON, q, idag); if (b && (b.R.length || b.apne.length)) { const br = anbBransje(A.bransjer, q); U.push([`#anbud-${e(br?.navn || q)}`, `Markedet for ${iSetning(br?.navn || q)}`, `${[b.apne.length && pl(b.apne.length, 'åpent anbud', 'åpne anbud'), b.snart.length && `${pl(b.snart.length, 'kontrakt', 'kontrakter')} som går ut snart`, b.R.length && `${pl(b.R.length, 'kontrakt', 'kontrakter')} siden 2024${b.sum ? ` verdt inntil ${money2(b.sum * 1000)}` : ''}`].filter(Boolean).join(', ')}.`]); }
  const k = s.length > 2 && sakBrief(SK, q); if (k && (k.apne.length || k.sp.length)) U.push([`#sak-${e(q)}`, `${stor(q)} på Stortinget`, `${[k.apne.length && pl(k.apne.length, 'åpen sak', 'åpne saker'), k.sp.length && `${pl(k.sp.length, 'spørsmål', 'spørsmål')} til regjeringen`].filter(Boolean).join(', ')}${k.tell[0] && byId[k.tell[0][0]] ? `. ${byId[k.tell[0][0]].navn} spør oftest` : ''}.`]);
  if (location.hash !== '#pro') return;
  O.innerHTML = U.length ? `<ul class="prou">${U.map(([h, t, m]) => `<li><a href="${intern(h)}"><b>${esc(t)}</b><span>${esc(m)}</span></a></li>`).join('')}</ul>` : `<p class="empty">Fant ingenting om «${esc(q)}». Prøv et firmanavn, en person, en bransje som renhold, eller en sak som bolig.</p>`;
}
async function proView() {
  const v = $('v-pro'); if (!v.firstChild) v.innerHTML = '<p class="loading">Henter registrene …</p>';
  const g = await proGraph(); if (location.hash !== '#pro') return; kNames();
  const [A, SK, PA] = await Promise.all([loadAnbud(), loadSaker(), loadPaav()]); FUNN ||= await finnFunn(); if (location.hash !== '#pro') return;
  const navn = [...g.nodes.values()].filter(x => x.deg).length, idag = naaOslo().slice(0, 10), LEST = [[D.stotteInfo?.n || D.stotte?.n, 'støttetildelinger'], [g.edges.length, 'koblinger mellom folk og selskaper'], [D.aksjonaerMeta?.antall || Object.keys(D.aksjonaer?.personer || {}).length, 'maktpersoner i Aksjonærregisteret'], [KON?.n, 'offentlige kontrakter'], [SK?.sp?.length, 'spørsmål til regjeringen'], [PA?.horinger?.length, 'høringer'], [(D.innside?.length || 0) + (D.flagging?.length || 0), 'børsmeldinger']].filter(([n]) => n > 0), tot = LEST.reduce((a, [n]) => a + n, 0), aarsverk = tot / 60 / 1695; // ett minutt per linje, 1695 timer i et årsverk
  const V = spredt(FUNN.filter(f => ['ettbud', 'innside', 'mot', 'tema', 'frist', 'utlop'].includes(f.id))).slice(0, 5), top = V.length >= 3 ? V : spredt(FUNN).slice(0, 5);
  const rolle = (t, om, L) => `<section><h3>${t}</h3><p>${om}</p><ul>${L.map(([h, l, m]) => `<li><a href="${h}">${l}</a><span class="meta">${m}</span></li>`).join('')}</ul></section>`;
  v.innerHTML = `<section class="prohero"><h1>Ditt eget analysebyrå.<br>${PRO.pris} kroner i måneden.</h1><p class="lede">Pro leser de offentlige registrene hver dag og sier fra om det du kan tjene på, må rekke, eller burde visst. Skriv noe du jobber med, og se hva vi allerede vet.</p>
  <form class="kfind stor" id="proF"><input type="search" id="proQ" list="kartNames" placeholder="Firma, person, bransje eller sak" aria-label="Hva jobber du med?" autocomplete="off" required><button type="submit" class="btn">Se hva vi vet</button></form><p class="meta">Prøv ${orList(['renhold', 'datasenter', 'Equinor', 'bolig'].map(t => `<button type="button" class="linkbtn" data-prosok="${t}">${t}</button>`))}.</p><div id="proO" aria-live="polite"></div></section>
  <section class="block"><div class="bh"><h2>Dette fant Pro nå</h2><a href="#funn">Alle funn</a></div><ul class="funn">${top.map(funnLi).join('')}</ul></section>
  <section class="block"><div class="bh"><h2>Hva kan du bruke det til?</h2></div><div class="roller">
  ${rolle('Du selger til det offentlige', 'Vit hvem du møter før du gir tilbud. Vi skriver også brevet som ber om å få se vinnertilbudet.', [['#anbud', 'Anbud og kontrakter', A ? `${pl(A.aapne.filter(a => a.f >= idag).length, 'åpent anbud', 'åpne anbud')}, hvert med et ark om hvem du må slå, hva det pleier å koste og hva som avgjør` : 'Åpne anbud, hvem du må slå og hva som går ut'], ['#veien', 'Veien inn', 'Hvem i nettverket ditt som er nærmest kjøperen'], ['#rapport', 'Bakgrunnsrapport', 'Alt om kunden eller konkurrenten på ett ark']])}
  ${rolle('Du har aksjer', 'Se hva de som kjenner selskapet best, gjør med egne penger.', [['#kjop', 'Innsideradaren', 'Der flere ledere kjøper samtidig, og hva shorterne gjør'], ['#penger', 'Pengesporet', 'Hvilke selskaper som lever av offentlige penger'], ['#funn-kjop', 'Store kjøp fra innsiden', 'Ledere og styremedlemmer som har kjøpt for minst fem millioner']])}
  ${rolle('Du vil påvirke en sak', 'Snakk med riktig person før komiteen har bestemt seg.', [['#sak', 'Hvem avgjør saken?', 'Komiteen, saksordføreren, og hva som skal til for flertall'], ['#frister', 'Frister og høringer', 'Rett i kalenderen, med ferdig mal for innspillet'], ['#brief', 'Møtebrief', 'Lim inn innkallingen, og få ett ark om alle du skal møte']])}
  ${rolle('Du skriver eller undersøker', 'Finn saken de andre ikke har sett.', [['#funn', 'Dagens funn', 'Det som skiller seg ut i registrene akkurat nå'], ['#sjekk', 'Sjekk en liste', 'Lim inn 300 navn, og se hvem som har makt og hvor de møtes'], ['#radar', 'Habilitetsradaren', 'Politikere som behandler saker de selv har interesser i']])}
  </div></section>
  <section class="block lest"><div class="bh"><h2>Dette leser vi for deg</h2></div><p class="lede">${LEST.map(([n, t]) => `<b>${nf(n)}</b> ${t}`).join(', ').replace(/, ([^,]*)$/, ' og $1')}.</p>${aarsverk >= 1 ? `<p>Med ett minutt på hver linje ville det tatt deg ${aarsverk >= 1.95 ? `over ${nf(Math.floor(aarsverk))} årsverk` : 'mer enn ett årsverk'}.</p>` : ''}<p>Alt er offentlig. Forskjellen er at noen har lest det, koblet det og satt det sammen for deg.</p></section>
  <section class="block"><div class="bh"><h2>Hva koster det?</h2></div><div class="pris"><div><h3>Gratis</h3><p>Alle sidene om politikere, partier, dommere, selskaper, støtte, kontrakter og bistand. Kartet. Søket. Det forblir gratis.</p></div><div class="pp"><h3>Pro, ${PRO.pris} kr i måneden</h3><p>Verktøyene over: markedsark, innsideradar, pengespor, veien inn, møtebrief, rapporter, frister, funn og din egen morgenbrief.</p><p><b>Gratis for alle mens vi tester.</b> Når prisen kommer, får du beskjed her først, og ingenting trekkes automatisk.</p><p><a class="btn" href="#idag">Sett opp Min dag</a></p></div></div></section>`;
}
async function pro2Click(e) {
  const t = e.target, on = s => t.closest(s); let x;
  if ((x = on('[data-ir]'))) { IR.v = x.dataset.ir; kjopView(); document.querySelector(`[data-ir="${IR.v}"]`)?.focus(); }
  else if ((x = on('[data-pef]'))) { PES.f = x.dataset.pef; await pengeView(''); document.querySelector(`[data-pef="${PES.f}"]`)?.focus(); }
  else if ((x = on('[data-funnbilde]'))) funnLagre(x.dataset.funnbilde);
  else if ((x = on('[data-prosok]'))) { $('proQ').value = x.dataset.prosok; proSok(x.dataset.prosok); }
  else if (on('[data-dagsett]')) dagSett();
  else if ((x = on('[data-sakfo2]'))) { await temaToggle(x.dataset.sakfo2); idagView(); }
  else if (on('[data-veieks]')) {
    // Eksempelet skal vise noe: velg den statsråden (ellers den lederen) som er nærmest noen i listen
    const g = await proGraph(), nytte = n => (g.adj.get(n.key) || []).filter(e => !LOST(e, n.key)).length, folk = [...g.nodes.values()].filter(n => ['ins', 'rik', 'makt'].includes(n.t)).map(n => [n, nytte(n)]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 60).map(x => x[0]), mulig = [...govs.map(m => kFind(m.navn)).filter(Boolean).slice(0, 12), ...folk.slice(0, 4)].map(m => { const K = kNaer(g, m.key), N = folk.filter(x => x !== m).map(x => ({ x, es: K.vei(x.key) })).filter(r => r.es?.length).sort((a, b) => a.es.length - b.es.length); return { m, N }; }).filter(o => o.N.length).sort((a, b) => a.N[0].es.length - b.N[0].es.length)[0];
    if (mulig) { $('veiT').value = mulig.m.navn; $('veiN').value = [...new Set([...mulig.N.slice(0, 5).map(r => r.x.navn), ...folk.filter(x => x !== mulig.m).slice(0, 3).map(x => x.navn)])].sort((a, b) => a.localeCompare(b, 'nb')).join('\n'); $('veiF').requestSubmit(); } else $('veiT').focus();
  }
  else if (on('[data-anbfo],[data-anbics],[data-anbcsv]')) anbClick(e);
}
async function pro2Submit(e) {
  const f = e.target, prom = t => { const p = f.parentElement.querySelector('[data-prom]'); if (p) p.textContent = t; };
  if (f.matches('[data-anbf]')) { e.preventDefault(); const q = f.querySelector('input').value.trim(); if (q.length > 1) { const l = KON?.lev.find(l => nameKey(l[1]) === nameKey(q)); location.hash = l ? konkId(l).slice(1) : 'anbud-' + encodeURIComponent(q.slice(0, 110)); } }
  else if (f.id === 'proF') { e.preventDefault(); const q = $('proQ').value.trim(); if (q.length > 1) proSok(q); }
  else if (f.matches('[data-pengf]')) { e.preventDefault(); const q = f.querySelector('input').value, n = kFind(q), nr = n?.nr || /^\d{9}$/.exec(q.replace(/\s/g, ''))?.[0] || (STO?.mott || []).find(r => coKey(r[1]) === coKey(q))?.[0] || (KON?.lev || []).find(l => coKey(l[1]) === coKey(q))?.[0]; if (nr) location.hash = 'penger-' + String(nr).replace(/\s/g, ''); else prom(`Fant ikke noe selskap som heter «${q}».`); }
  else if (f.id === 'veiF') { e.preventDefault(); const q = $('veiT').value, n = kFind(q), t = $('veiN').value; if (!n) return prom(`Fant ikke «${q}» i registrene.`); prom(''); store.set(NETT, $('veiL').checked && t.trim() ? t.slice(0, 20000) : null); veiRun(await proGraph(), n, t); $('veiO').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
}

/* ---------- Habilitetsradaren (Pro) ---------- */
let RAD = null, radP = null;
async function loadRadar() {
  if (RAD) return RAD;
  if (D.radar) return (RAD = D.radar);
  radP ||= fetch('radar.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { saker: [] })).catch(() => ({ saker: [] }));
  return (RAD = await radP);
}
const RS0 = { q: '', status: '', kom: '', grunn: '', naer: false, n: 25, rep: '' };
let RSt = { ...RS0 };
const RROLLE = { ord: 'Saksordfører', kom: 'I komiteen', stemte: 'Stemte' };
/** En aksjehandel forklart: «Kjøpte 36 aksjer for 11 873 kr 17. apr. 2026 – 217 dager før voteringen». */
function rTrade(t) {
  const v = t.k === 'K' ? 'Kjøpte' : t.k === 'S' ? 'Solgte' : 'Handlet';
  const tid = t.dager == null ? '' : t.dager === 0 ? ' samme dag som voteringen' : ` ${pl(t.dager, 'dag', 'dager')} ${t.før ? 'før' : 'etter'} siste votering`;
  return `${v} ${t.ant ? nf(t.ant) + ' aksjer' : 'aksjer'}${t.ver ? ` for ${nf(Math.round(t.ver))} kr` : ''} ${sdate(t.d)}${tid ? ' –' + tid : ''}`;
}
/** Interessen i ett selskap som setninger. */
function rInt(i, sek) {
  const L = [];
  if (i.roller?.length) L.push(`${esc(i.roller.join(', '))} i ${esc(i.sel)} (Enhetsregisteret)`);
  if (i.eier) L.push(`Har oppgitt aksjer i ${esc(i.sel)} (interesseregisteret § 9)`);
  else if (i.oppgitt && !i.roller?.length) L.push(`Har oppgitt ${esc(i.sel)} i interesseregisteret`);
  if (i.antHandler) L.push(`${pl(i.antHandler, 'meldt aksjehandel', 'meldte aksjehandler')} i ${esc(i.sel)}`);
  const why = i.grunn === 'navn' ? `Saken nevner ${esc(i.sel)}` : `${esc(i.sel)} er i bransjen ${esc((sek[i.sektor] || i.sektor || '').toLowerCase())}`;
  return `<div class="rint"><div>${L.join('. ') || esc(i.sel)}.</div><div class="meta">${why}.</div>${i.handler?.length ? `<ul class="rtr">${i.handler.slice(0, 4).map(t => `<li${t.dager != null && t.dager <= 30 ? ' class="near"' : ''}>${esc(rTrade(t))}</li>`).join('')}${i.antHandler > 4 ? `<li class="meta">Og ${i.antHandler - 4} til – se representantens side.</li>` : ''}</ul>` : ''}</div>`;
}
function rStemme(st) { if (!st) return ''; const p = []; if (st.for) p.push(`for ${st.for}`); if (st.mot) p.push(`mot ${st.mot}`); if (st.borte) p.push(`borte ${st.borte}`); return p.length ? ` (${p.join(', ')})` : ''; }
/** Tekst til «Kopier med kilder». */
function rCite(s, R) {
  const d = new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
  const L = s.pers.map(p => { const r = byId[p.id]; return `• ${r?.navn || p.id} (${r?.parti || ''}): ${p.roller.map(x => RROLLE[x] + (x === 'stemte' ? rStemme(p.st) : '')).join(', ')}. ${p.int.map(i => [i.roller?.length ? `${i.roller.join(', ')} i ${i.sel}` : '', i.eier ? `eier aksjer i ${i.sel}` : '', i.antHandler ? `${i.antHandler} meldte handler i ${i.sel}${i.handler?.[0] ? ' (siste: ' + rTrade(i.handler[0]).toLowerCase() + ')' : ''}` : ''].filter(Boolean).join('; ')).join('; ')}.`; });
  const H = (s.horinger || []).map(h => `Møtte på høring${h.dato ? ' ' + sdate(h.dato) : ''}: ${h.orgs.join(', ')}.`);
  return `${s.t} (${s.kom || 'Stortinget'}, ${s.status}${s.henv ? ', ' + s.henv : ''})\n${L.join('\n')}${H.length ? '\n' + H.join('\n') : ''}\n\nKilder: ${R.kilde}${H.length ? ', Stortingets høringsprogram' : ''}. Et treff betyr ikke at noen er inhabile.\nFra Maktkartets habilitetsradar, ${d}: ${location.href}`;
}
async function radarView(rep) {
  const v = $('v-radar');
  if (rep !== undefined) RSt = { ...RS0, rep: rep || '' };
  if (!RAD) v.innerHTML = '<p class="meta">Henter habilitetsradaren …</p>';
  const R = await loadRadar(); if (!/^#radar/.test(location.hash)) return;
  const S = R.saker || [], sek = R.sektorer || {}, koms = [...new Map(S.filter(s => s.komId).map(s => [s.komId, s.kom])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'nb'));
  const who = RSt.rep && byId[RSt.rep];
  v.innerHTML = `<h1>${who ? `Saker der ${esc(who.navn)} har egne interesser` : 'Behandler de saker de selv har penger i?'}</h1>
  ${who ? `<p><a href="#radar">← Alle saker</a> · <a href="#rep-${hid(who.id)}">${esc(who.navn)}s side</a></p>` : ''}
  ${kort([S.length ? `${pl(R.antall?.saker || S.length, 'sak', 'saker')} der ${pl(R.antall?.personer || 0, 'representant', 'representanter')} som behandler saken, har interesser i selskaper saken angår.` : 'Ingen treff ennå.', R.antall?.naer ? `${pl(R.antall.naer, 'gang', 'ganger')} var en aksjehandel 30 dager eller mindre fra en votering i saken.` : '', 'Et treff betyr ikke at noen er inhabile eller har gjort noe galt. Radaren viser bare hva registrene sier, så du kan vurdere selv.'])}
  <details class="kd1"><summary>Hvordan virker radaren, og hva sier reglene?</summary>
  <p><b>Slik finner vi treffene:</b> For hver sak ser vi på hvem som behandler den: medlemmene i komiteen, saksordføreren og alle som stemte. Så sjekker vi om noen av dem har meldt aksjehandler, eier aksjer (interesseregisteret § 9) eller har verv (Enhetsregisteret) i et selskap som nevnes i sakens tittel, eller som er i bransjen saken gjelder (f.eks. havbruk, olje og gass, bank). Navnene på dem som fremmer et forslag, regnes ikke som selskapsnavn. Statsbudsjettet, skatteopplegget og andre brede saker gir bare treff når et selskap nevnes med navn.</p>
  <p><b>Reglene:</b> Stortinget har selv skrevet at det svært sjelden vil være snakk om inhabilitet i formell forstand for stortingsrepresentanter (Innst. 140 S (2023–2024)). Derfor har Stortinget valgt åpenhet: representantene må registrere verv og aksjer og melde aksjehandler, så velgerne kan se det selv. Statsråder er omfattet av forvaltningslovens habilitetsregler når de opptrer som forvaltning.</p>
  <p><b>Høringer:</b> Når komiteen har holdt muntlig høring om saken, viser vi hvilke organisasjoner som møtte. Det viser hvem som prøvde å påvirke saken. Navn på personer i høringsprogrammet tas ikke med.</p>
  <p><b>Begrensninger:</b> Bransjetreff er grove, og et selskap kan ha flere virksomheter. Fond, opsjoner og krypto må ikke meldes. Handler tidligere enn registerets start er ikke med. Si fra under «Ansvar og retting» hvis noe er feil.</p></details>
  <div class="row" role="search">
    <input id="rQ" type="search" placeholder="Søk sak, person eller selskap" aria-label="Søk i radaren" value="${esc(RSt.q)}" autocomplete="off">
    <select id="rStatus" aria-label="Status"><option value="">Alle saker</option><option value="til behandling"${RSt.status === 'til behandling' ? ' selected' : ''}>Til behandling</option><option value="behandlet"${RSt.status === 'behandlet' ? ' selected' : ''}>Behandlet</option></select>
    <select id="rKom" aria-label="Komité"><option value="">Alle komiteer</option>${koms.map(([id, n]) => `<option value="${esc(id)}"${RSt.kom === id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <select id="rGrunn" aria-label="Type treff"><option value="">Alle treff</option><option value="navn"${RSt.grunn === 'navn' ? ' selected' : ''}>Selskapet nevnes</option><option value="bransje"${RSt.grunn === 'bransje' ? ' selected' : ''}>Bransjen</option></select>
    <label><input type="checkbox" id="rNaer"${RSt.naer ? ' checked' : ''}> Handel ≤ 30 dager fra votering</label>
  </div>
  <div id="rList"></div>`;
  radarList();
}
function radarList() {
  const R = RAD || { saker: [] }, sek = R.sektorer || {}, q = RSt.q.trim().toLowerCase();
  const L = (R.saker || []).filter(s => (!RSt.status || s.status === RSt.status) && (!RSt.kom || s.komId === RSt.kom) && (!RSt.naer || s.nær > 0)
    && (!RSt.rep || s.pers.some(p => p.id === RSt.rep))
    && (!RSt.grunn || (RSt.grunn === 'navn' ? s.grunn.navn.length : !s.grunn.navn.length))
    && (!q || [s.t, s.kom, s.henv, ...s.pers.map(p => byId[p.id]?.navn), ...s.pers.flatMap(p => p.int.map(i => i.sel)), ...(s.horinger || []).flatMap(h => h.orgs)].join(' ').toLowerCase().includes(q)));
  const box = $('rList'); if (!box) return;
  box.innerHTML = `<p class="meta">${pl(L.length, 'sak', 'saker')}</p>` + (L.length ? L.slice(0, RSt.n).map(s => {
    const P = RSt.rep ? s.pers.filter(p => p.id === RSt.rep) : s.pers;
    const who = P.map(p => { const c = [...new Set(p.int.map(i => i.sel))]; return `${byId[p.id]?.navn || p.id} (${c.slice(0, 2).join(', ')}${c.length > 2 ? ` og ${c.length - 2} til` : ''})`; }), why = s.grunn.navn.length ? `Saken nevner ${esc(andList(s.grunn.navn))}` : `Saken gjelder ${esc(andList(s.grunn.sektorer.map(k => (sek[k] || k).toLowerCase())))}`;
    return `<details class="rcard"${L.length < 3 ? ' open' : ''}><summary><h2>${esc(s.t)}</h2><span class="rwho">${esc(names(who, 4))}</span><span class="meta">${why}${s.nær ? `. <b>${pl(s.nær, 'handel', 'handler')} 30 dager eller mindre fra votering</b>` : ''}</span><span class="meta">${esc([s.kom, s.status === 'behandlet' ? 'behandlet' : 'til behandling', s.d && sdate(s.d)].filter(Boolean).join(', '))}</span></summary>
    <p class="rwhy"><a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(s.id)}" rel="noopener">Saken på stortinget.no</a>${s.voteringer ? `. ${s.vedtatt ? 'Vedtatt' : 'Ikke vedtatt'}.` : ''}</p>
    <div class="tw"><table class="rtab"><thead><tr><th>Representant</th><th>Rolle i saken</th><th>Interesse</th></tr></thead><tbody>${P.map(p => { const r = byId[p.id]; return `<tr><td>${r ? `${dot(r.parti)}<a href="#rep-${hid(r.id)}">${esc(r.navn)}</a><div class="meta">${esc(pname(r.parti))}</div>` : esc(p.id)}</td><td>${p.roller.map(x => `<div>${esc(RROLLE[x] || x)}${x === 'stemte' ? esc(rStemme(p.st)) : ''}</div>`).join('')}</td><td>${p.int.map(i => rInt(i, sek)).join('')}</td></tr>`; }).join('')}</tbody></table></div>
    ${(s.horinger || []).map(h => `<div class="rhor"><b>Møtte på høring i ${esc((h.komite || 'komiteen').replace(/^./, c => c.toLowerCase()))}${h.dato ? ' ' + sdate(h.dato) : ''}:</b> ${h.orgs.slice(0, 12).map(esc).join(', ')}${h.orgs.length > 12 ? ` <details class="more-in"><summary>og ${h.orgs.length - 12} til</summary>${h.orgs.slice(12).map(esc).join(', ')}</details>` : ''}. <span class="meta">Kilde: Stortingets høringsprogram. Bare organisasjoner vises.</span></div>`).join('')}
    <p class="ract"><button type="button" class="linkbtn" data-rcite="${esc(String(s.id))}">Kopier med kilder</button></p></details>`; }).join('') + (L.length > RSt.n ? `<p><button type="button" class="btn" id="rMore">Vis flere (${nf(L.length - RSt.n)})</button></p>` : '') : '<p class="empty">Ingen saker med disse filtrene.</p>');
}
function radarWire() {
  const v = $('v-radar'); if (v.dataset.w) return; v.dataset.w = '1';
  v.addEventListener('input', e => { if (e.target.id === 'rQ') { RSt.q = e.target.value; RSt.n = 25; radarList(); } });
  v.addEventListener('change', e => { const id = e.target.id; if (id === 'rStatus') RSt.status = e.target.value; else if (id === 'rKom') RSt.kom = e.target.value; else if (id === 'rGrunn') RSt.grunn = e.target.value; else if (id === 'rNaer') RSt.naer = e.target.checked; else return; RSt.n = 25; radarList(); });
  v.addEventListener('click', e => {
    if (e.target.id === 'rMore') { RSt.n += 25; radarList(); return; }
    const c = e.target.closest('[data-rcite]'); if (c) { const s = RAD?.saker?.find(x => String(x.id) === c.dataset.rcite); if (s) kCopy(rCite(s, RAD), c); }
  });
}

/* ---------- ansvar og retting ---------- */
function ansvarView() {
  const K = { ...(D.kontakt || {}), epost: epost() };
  $('v-ansvar').innerHTML = `<h1>Ansvar og retting</h1><p class="lede">Maktkartet samler opplysninger fra offentlige registre. Mye av det tolkes automatisk, og da kan det bli feil. Vi vil heller rette en feil for mye enn en for lite.</p>
  <section class="block"><div class="bh"><h2>Hvem står bak</h2></div><p>${K.ansvarlig ? `Ansvarlig for innholdet er <b>${esc(K.ansvarlig)}</b>.` : 'Maktkartet er et uavhengig prosjekt uten reklame, sporing eller bindinger til partier, selskaper eller organisasjoner.'} Hvor opplysningene kommer fra, og hvordan de tolkes, står under <a href="#om">Kilder og metode</a>.</p>
  <p>${K.epost ? `Kontakt: <a href="mailto:${esc(K.epost)}">${esc(K.epost)}</a>` : 'E-postadressen vår kommer her snart.'}</p></section>
  <section class="block"><div class="bh"><h2>Slik retter vi feil</h2></div><ul class="blist">
    <li><b>Meld fra</b> med lenke til siden og gjerne en kilde. ${K.epost ? 'Bruk «Meld feil» nederst på hver side, så får vi en e-post. Ingenting du skriver, blir offentlig.' : ''}</li>
    <li><b>Feil hos oss</b> (feil tolkning, feil kobling mellom person og selskap, utdatert visning) retter vi og noterer i listen under. ${esc(K.svartid || '')}</li>
    <li><b>Feil i selve registeret</b> må rettes av den som eier det, for eksempel Stortinget eller Brønnøysundregistrene. Vi viser alltid til kilden og sier fra til dem.</li>
    <li><b>Gjelder det deg?</b> Du kan be om retting eller protestere mot at opplysninger om deg vises (personvernforordningen artikkel 16 og 21). Vi svarer innen en måned, og fjerner opplysninger som ikke har en klar offentlig interesse. Se også <a href="#personvern">personvern</a>.</li></ul></section>
  <section class="block"><div class="bh"><h2>Rettelser</h2></div>${(K.rettelser || []).length ? `<ul class="feed">${K.rettelser.map(r => `<li><div class="grow">${esc(r.tekst)}<div class="meta">${date(r.d)}</div></div></li>`).join('')}</ul>` : '<p class="empty">Ingen rettelser ennå.</p>'}</section>`;
}

/* ---------- Stortinget ---------- */
const off = new Set();
function chamber() {
  const n = reps.length, rows = 8, r0 = 60, r1 = 186, cx = 200, cy = 198, seats = [];
  const rad = [...Array(rows)].map((_, i) => r0 + (r1 - r0) * i / (rows - 1)), tot = rad.reduce((a, b) => a + b, 0);
  const cnt = rad.map(r => Math.round(n * r / tot)); cnt[rows - 1] += n - cnt.reduce((a, b) => a + b, 0);
  rad.forEach((r, i) => { for (let j = 0; j < cnt[i]; j++) { const a = Math.PI - Math.PI * j / Math.max(1, cnt[i] - 1); seats.push({ x: cx + r * Math.cos(a), y: cy - r * Math.sin(a), a }); } });
  seats.sort((p, q) => q.a - p.a || Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy));
  const order = [...new Set([...ORDER, ...reps.map(r => r.parti)])];
  const seated = [...reps].sort((a, b) => order.indexOf(a.parti) - order.indexOf(b.parti) || b.q - a.q);
  $('sal').innerHTML = seated.map((r, i) => `<a href="#rep-${r.h}"><circle data-h="${r.h}" cx="${seats[i].x.toFixed(1)}" cy="${seats[i].y.toFixed(1)}" r="5.6" fill="${col(r.parti)}"><title>${esc(r.navn)} (${esc(r.parti)})</title></circle></a>`).join('') +
    `<text x="200" y="190" text-anchor="middle" font-weight="800" font-size="30" fill="currentColor">${n}</text>`;
  legend();
}
function legend() {
  const ps = [...new Set([...ORDER, ...reps.map(r => r.parti)])].filter(p => reps.some(r => r.parti === p));
  $('leg').innerHTML = ps.map(p => `<button data-p="${esc(p)}" class="${off.has(p) ? 'off' : ''}" aria-pressed="${!off.has(p)}">${dot(p)}${esc(D.parti[p] || p)} ${reps.filter(r => r.parti === p).length}</button>`).join('');
}
function repList() {
  const fy = $('fy').value, ko = $('ko').value, so = $('so').value;
  const list = reps.filter(r => !off.has(r.parti) && (!fy || r.fylke === fy) && (!ko || r.kom.includes(ko)))
    .sort((a, b) => so === 'navn' ? a.navn.localeCompare(b.navn, 'nb') : so === 'cos' ? b.cos.length - a.cos.length || b.q - a.q : so === 'tr' ? b.trades.length - a.trades.length || b.q - a.q : b.q - a.q);
  $('repTable').dataset.vis = so === 'cos' || so === 'tr' ? so : 'q';
  const vis = new Set(list.map(r => r.h));
  for (const c of $('sal').querySelectorAll('circle')) c.classList.toggle('dim', !vis.has(c.dataset.h));
  const z = n => n ? nf(n) : '<span class="zero">0</span>';
  $('repTable').tBodies[0].innerHTML = list.map(r => `<tr data-go="rep-${r.h}"><td><div class="who">${avatar(['rep:' + r.id], r.navn, r.parti)}<div><a href="#rep-${r.h}">${esc(r.navn)}</a><div class="meta">${esc(r.fylke)}<span class="show-s"> · ${esc(r.parti)}</span></div></div></div></td><td class="hide-s">${dot(r.parti)}${esc(r.parti)}</td><td class="n vq">${z(r.q)}</td><td class="n vcos">${z(r.cos.length)}</td><td class="n vtr">${z(r.trades.length)}</td></tr>`).join('')
    || '<tr><td colspan="5" class="empty">Ingen treff.</td></tr>';
}

/* ---------- forhåndsvisning: kort om en person når du holder over, fokuserer eller trykker ---------- */
// Brukes i stortingssalen og på lenker til representanter, statsråder og andre med makt rundt på siden.
const PEEK_RE = /^#(rep|statsrad|makt)-([A-Za-z0-9-]+)$/;
function peekCard(href, tap = false) {
  const m = PEEK_RE.exec(href || ''); if (!m) return '';
  let c = null;
  const ar = id => { const a = safe(() => arFor(id), null); const n = a ? a.rows.filter(h => h.aksjer > 0).length : null; return n != null ? [n, `${n === 1 ? 'selskap' : 'selskaper'} eid 31.12`] : null; };
  if (m[1] === 'rep' && byH[m[2]]) {
    const r = byH[m[2]], g = govById[r.id];
    c = { keys: ['rep:' + r.id], navn: r.navn, parti: r.parti, sub: [pname(r.parti), r.fylke], rolle: g ? g.tittel : r.vara ? 'Møtende vararepresentant' : 'Stortingsrepresentant', x: r.kom.map(k => D.kom[k] || k).join(', '),
      n: [[r.q, r.q === 1 ? 'spørsmål' : 'spørsmål'], [r.cos.length, r.cos.length === 1 ? 'selskap' : 'selskaper'], [r.trades.length, r.trades.length === 1 ? 'aksjehandel' : 'aksjehandler'], ar(r.id)] };
  } else if (m[1] === 'statsrad' && govByH[m[2]]) {
    const g = govByH[m[2]], paras = PARA_ORDER.filter(k => g.reg?.[k]).length;
    c = { keys: govKeys(g), navn: g.navn, parti: g.parti, sub: [pname(g.parti)], rolle: g.tittel, x: g.dep, n: [[g.trades.length, g.trades.length === 1 ? 'aksjehandel' : 'aksjehandler'], [paras, paras === 1 ? 'registrert interesse' : 'registrerte interesser'], ar(g.id)] };
  } else if (m[1] === 'makt') {
    const w = arWho(m[2]); if (w) c = { keys: w.keys, navn: w.navn, parti: w.parti, sub: [AR_EN[w.gruppe] || w.gruppe], rolle: w.rolle, x: w.andre.map(a => a.rolle).join(', '), n: [ar(w.id)] };
  }
  if (!c) return '';
  const n = c.n.filter(Boolean);
  return `<div class="pk-h">${avatar(c.keys, c.navn, c.parti, 'm')}<div><b>${esc(c.navn)}</b><div class="meta">${c.parti ? dot(c.parti) : ''}${esc(c.sub.filter(Boolean).join(' · '))}</div><div class="meta">${esc(c.rolle || '')}</div></div></div>
  ${c.x ? `<p class="pk-x">${esc(cut(c.x, 120))}</p>` : ''}
  ${n.length ? `<div class="pk-n">${n.map(([v, l]) => `<span><b>${nf(v)}</b> ${esc(l)}</span>`).join('')}</div>` : ''}
  ${tap ? `<div class="pk-a"><a class="btn" href="${'#' + m[1] + '-' + m[2]}">Åpne profilen</a><button type="button" class="pk-close" data-peekclose aria-label="Lukk forhåndsvisningen">×</button></div>` : '<div class="pk-hint">Klikk for å åpne profilen</div>'}`;
}
let peekT = 0, peekOn = null, lastPtr = 'mouse';
/** Flytende kort ved siden av et element (mus og tastatur). Holder seg innenfor vinduet. */
function peekFloat(href, el, mode = 'link') { const html = peekCard(href); if (html) peekHtml(html, el, mode); }
function peekHtml(html, el, mode = 'link') {
  clearTimeout(peekT);
  let box = $('peek'); if (!box) { box = document.createElement('div'); box.id = 'peek'; box.className = 'peek'; box.setAttribute('aria-hidden', 'true'); document.body.append(box); }
  box.innerHTML = html; box.hidden = false; peekOn = el;
  const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight, bw = box.offsetWidth, bh = box.offsetHeight;
  let left, top;
  if (mode === 'sal') {
    // Ved siden av salen, på samme side som setet; er det ikke plass, over den andre halvdelen
    const s = $('sal').getBoundingClientRect(), leftHalf = r.left + r.width / 2 < s.left + s.width / 2;
    left = leftHalf ? s.left - bw - 16 : s.right + 16;
    if (left < 8 || left + bw > W - 8) left = leftHalf ? s.right - bw : s.left;
    top = Math.min(Math.max(8, r.top + r.height / 2 - bh / 2), H - bh - 8);
  } else {
    left = Math.min(Math.max(8, r.left), W - bw - 8);
    top = r.bottom + 8 + bh > H - 8 ? r.top - bh - 8 : r.bottom + 8;
  }
  box.style.left = Math.round(left) + 'px'; box.style.top = Math.round(Math.max(8, top)) + 'px';
}
function peekHide(delay = 120) {
  clearTimeout(peekT);
  peekT = setTimeout(() => { if ($('peek')) $('peek').hidden = true; peekOn = null; for (const c of document.querySelectorAll('#sal circle.on')) c.classList.remove('on'); }, delay);
}
/** Mobil: trykk på et sete viser kortet under salen; trykk igjen (eller på knappen) åpner profilen. */
function salTap(c) {
  const box = $('salPeek'), h = c.dataset.h;
  if (box.dataset.h === h && !box.hidden) return false;
  for (const x of document.querySelectorAll('#sal circle.on')) x.classList.remove('on');
  c.classList.add('on');
  box.innerHTML = peekCard('#rep-' + h, true); box.hidden = false; box.dataset.h = h;
  const b = box.getBoundingClientRect(); if (b.bottom > innerHeight || b.top < 0) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return true;
}
function salClose() { const box = $('salPeek'); if (box) { box.hidden = true; box.dataset.h = ''; } for (const c of document.querySelectorAll('#sal circle.on')) c.classList.remove('on'); }
function peekWire() {
  const sal = $('sal');
  addEventListener('pointerdown', e => { lastPtr = e.pointerType || 'mouse'; }, { capture: true, passive: true });
  sal.addEventListener('pointerover', e => {
    const c = e.target.closest('circle[data-h]'); if (!c || e.pointerType === 'touch') return;
    for (const x of sal.querySelectorAll('circle.on')) x.classList.remove('on');
    c.classList.add('on'); peekFloat('#rep-' + c.dataset.h, c, 'sal');
  });
  sal.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') peekHide(); });
  sal.addEventListener('focusin', e => { const c = e.target.closest('a')?.querySelector('circle[data-h]'); if (!c || lastPtr === 'touch') return; for (const x of sal.querySelectorAll('circle.on')) x.classList.remove('on'); c.classList.add('on'); peekFloat('#rep-' + c.dataset.h, c, 'sal'); });
  sal.addEventListener('focusout', () => peekHide());
  sal.addEventListener('click', e => {
    let c = e.target.closest('a')?.querySelector('circle[data-h]');
    // Setene er små på mobil: et trykk mellom to seter velger det nærmeste
    if (!c && lastPtr === 'touch') { let best = 18; for (const x of sal.querySelectorAll('circle[data-h]')) { const r = x.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY); if (d < best) { best = d; c = x; } } }
    if (c && lastPtr === 'touch' && salTap(c)) e.preventDefault();
  });
  // Raden i tabellen viser setet i salen
  $('repTable').addEventListener('pointerover', e => { const tr = e.target.closest('tr[data-go^="rep-"]'); for (const x of sal.querySelectorAll('circle.hl')) x.classList.remove('hl'); if (tr) sal.querySelector(`circle[data-h="${CSS.escape(tr.dataset.go.slice(4))}"]`)?.classList.add('hl'); });
  $('repTable').addEventListener('pointerleave', () => { for (const x of sal.querySelectorAll('circle.hl')) x.classList.remove('hl'); });
  // Lenker til personer andre steder på siden: kort etter et lite øyeblikk, bare med mus
  if (matchMedia('(hover: hover)').matches) {
    let wait = 0;
    document.addEventListener('pointerover', e => {
      if (e.pointerType !== 'mouse') return;
      const a = e.target.closest('a[href^="#rep-"],a[href^="#statsrad-"],a[href^="#makt-"]');
      if (!a || a.closest('#sal,#homeSal,#peek,#gres,#salPeek,.pk-a,nav') || a === peekOn) return;
      clearTimeout(wait); wait = setTimeout(() => { if (a.matches(':hover')) peekFloat(a.getAttribute('href'), a); }, 450);
    });
    document.addEventListener('pointerout', e => { const a = e.target.closest('a[href^="#rep-"],a[href^="#statsrad-"],a[href^="#makt-"]'); if (a && !a.closest('#sal')) { clearTimeout(wait); if (a === peekOn) peekHide(); } });
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-peekclose]')) { salClose(); return; } if (!e.target.closest('#salPeek,#sal')) salClose(); });
  addEventListener('scroll', () => { if ($('peek') && !$('peek').hidden) peekHide(0); }, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape') { peekHide(0); salClose(); } });
  addEventListener('hashchange', () => { peekHide(0); salClose(); });
}

/* ---------- profiler: bilder og omtale ---------- */
// Bildene ligger på samme nettsted (lastet ned i bygget). I én-fil-versjonen finnes de ikke, da vises initialer.
const IMG = !window.EYE_DATA;
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
/** Slår sammen profilene for flere nøkler (f.eks. både representant og statsråd): første bilde og første omtale vinner. */
const prof = keys => { const o = {}; for (const k of keys) { const p = D.profiler?.[k]; if (!p) continue; if (!o.foto && p.foto) Object.assign(o, { foto: p.foto, fotoKilde: p.fotoKilde, fotoLenke: p.fotoLenke }); if (!o.wiki && p.wiki) o.wiki = p.wiki; } return o; };
const initials = n => { const w = String(n || '').split(/\s+/).filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w.at(-1)[0] : '')).toUpperCase() : '?'; };
/** Svart eller hvit tekst, det som gir best kontrast mot bakgrunnsfargen. */
function inkOn(hex) { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim()); if (!m) return '#fff'; const [r, g, b] = [0, 2, 4].map(i => { const c = parseInt(m[1].slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); const L = 0.2126 * r + 0.7152 * g + 0.0722 * b; return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#111' : '#fff'; }
function avatar(keys, navn, parti, size = 's') {
  const p = prof(keys), sz = { s: 'av-s', m: 'av-m', l: 'av-l' }[size] || 'av-s';
  if (IMG && /^img\/[a-z0-9-]{1,80}\.jpg$/.test(p.foto || '')) return `<img class="av ${sz}" src="${p.foto}" alt="" loading="lazy" decoding="async" width="158" height="211" data-n="${esc(navn)}" data-p="${esc(parti || '')}">`;
  return forbokstav(navn, parti, sz);
}
function forbokstav(navn, parti, sz) {
  const bg = parti ? col(parti) : '#5b6675';
  return `<span class="av ${sz} av-i" style="background:${bg};color:${inkOn(bg)}" aria-hidden="true">${esc(initials(navn))}</span>`;
}
/** Mangler bildet, viser vi forbokstavene i stedet for et ødelagt bilde. */
addEventListener('error', e => { const i = e.target; if (i?.matches?.('img.av')) i.outerHTML = forbokstav(i.dataset.n || '', i.dataset.p, ['av-l', 'av-m'].find(c => i.classList.contains(c)) || 'av-s'); }, true);
const credit = p => p.foto && IMG ? `<div class="credit">Foto: <a href="${url(p.fotoLenke)}" rel="noopener">${esc(p.fotoKilde)}</a></div>` : '';
const LANGN = { en: ' (engelsk)', sv: ' (svensk)', da: ' (dansk)' };
const wikiSrc = w => `Fra <a href="${url(w.url)}" rel="noopener">${w.kilde === 'Wikidata' ? 'Wikidata' : 'Wikipedia'}</a>${LANGN[w.lang] || ''}, lisens ${w.kilde === 'Wikidata' ? 'CC0' : 'CC BY-SA 4.0'}`;
const wikiBox = p => p.wiki ? `<div class="wiki"><p>${esc(p.wiki.tekst)}</p><div class="meta">${wikiSrc(p.wiki)}</div></div>` : '';
/* ---------- handlinger på profilsidene: følg, kart, rapport og del ---------- */
const IKON = { folg: '<path d="M6 4h12v16l-6-4.6L6 20z"/>', kart: '<circle cx="6" cy="7" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="12.5" cy="18" r="2.6"/><path d="M8.6 6.8 15.4 6.2M7.1 9.4l4.2 6.4M17 8.4l-3.4 7.2"/>', rapport: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>', del: '<path d="M12 15V4M8 7.6 12 4l4 3.6M5 12v8h14v-8"/>' };
const ikon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[n]}</svg>`;
const ACTS = '<p class="pact" data-acts></p>';
const actsHtml = k => `${k ? `<button type="button" class="act" data-vakt="${esc(k)}" aria-pressed="${watched(k)}">${ikon('folg')}<span>${watched(k) ? 'Følger' : 'Følg'}</span></button><a class="act" href="#kart-${esc(k)}" title="Se koblingene i kartet">${ikon('kart')}Kart</a><a class="act" href="#rapport-${esc(k)}" title="Lag en bakgrunnsrapport">${ikon('rapport')}Rapport</a>` : ''}<button type="button" class="act" data-del>${ikon('del')}Del</button>`;
function fyllActs() { for (const p of document.querySelectorAll('.view:not([hidden]) [data-acts]')) if (!p.firstChild) p.innerHTML = actsHtml(kKey({ href: location.hash })); }
/** Kvittering nederst på skjermen. Leses opp av skjermlesere. */
function toast(html) {
  let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); t.addEventListener('click', e => { if (e.target.closest('a')) t.classList.remove('on'); }); }
  t.innerHTML = html; clearTimeout(toast.t); requestAnimationFrame(() => t.classList.add('on')); toast.t = setTimeout(() => t.classList.remove('on'), 4200);
}
/** Deler siden: telefonens egen delemeny når den finnes, ellers kopieres lenken. */
async function delSide() {
  const u = shareUrl() || location.href, title = document.querySelector('.view:not([hidden]) h1')?.textContent.trim() || 'Maktkartet';
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: `${title} – Maktkartet`, url: u }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  toast(await kCopy(u) ? 'Lenken er kopiert' : 'Kunne ikke kopiere lenken');
}
/** Toppen av en personside: bilde, navn, rolle, omtale. */
function profileHead({ keys, navn, parti, kicker, sub, follow = '' }) {
  const p = prof(keys);
  return `<div class="profile"><div class="ph">${avatar(keys, navn, parti, 'l')}${credit(p)}</div>
  <div class="pinfo"><div class="kicker">${kicker}</div><div class="hrow"><h1>${esc(navn)}</h1>${follow}</div>${sub ? `<div class="meta">${sub}</div>` : ''}${wikiBox(p)}</div>${ACTS}</div>`;
}
/** Innholdsfortegnelse som hopper til seksjoner på siden (uten å endre adressen). */
const toc = items => `<nav class="toc" aria-label="På denne siden">${items.filter(Boolean).map(([id, l]) => `<button type="button" data-jump="${esc(id)}">${l}</button>`).join('')}</nav>`;
/** Hovedtallet for en seksjon. Det står på den lukkede overskriften, så du ser hva som er i den før du åpner. */
const su = (html, sum) => sum ? String(html).replace('<section class="block"', `<section class="block" data-sum="${esc(sum)}"`) : html;
/** En gruppe seksjoner med felles overskrift. Tomme grupper skjules (accAll). */
const gr = (tittel, ...deler) => `<section class="bgr"><h2 class="gh">${esc(tittel)}</h2>${deler.map(x => x || '').join('\n')}</section>`;
const sec = (id, title, body, extra = '') => `<section class="block" id="${esc(id)}"><div class="bh"><h2>${title}</h2>${extra}</div>${body}</section>`;

/**
 * Hvor mye representanten eier i et selskap, lest fra fritekst i § 9 i interesseregisteret.
 * Tallet må stå rett etter navnet («Lildog AS: 50 000 aksjer», «Smite AS 100%», «Vaara AS: Eies 100 pst. av meg») eller rett før
 * («132 aksjer i Telenor ASA», «8 % av aksjene i dansekompaniet Kartellet AS»). Er det tvil, gis ingen andel.
 * via: aksjene eies av et annet selskap. med: sammen med nærstående. br: linjeskiftene i registeret.
 */
function holdingFor(text, coName, br) {
  let t = String(text || ''); for (const n of [...(br || [])].sort((a, b) => b - a)) if (n > 0 && n < t.length) t = t.slice(0, n).trimEnd() + '\n' + t.slice(n);
  const FORM = '(?:ASA|AS|A\\/S|SA|AB|LTD|PLC)', form = (/\s+(ASA|AS|A\/S|SA|AB|LTD|PLC)\.?$/i.exec(coName || '') || [])[1], base = String(coName || '').replace(new RegExp('\\s+' + FORM + '\\.?$', 'i'), '').trim(); if (base.length < 3) return null;
  const NUM = '(\\d{1,3}(?:[\\u00a0 .]\\d{3})+(?![\\d])|\\d+(?:[,.]\\d+)?)', UNIT = '(%|pst\\.?|prosent|(?:pref\\.?\\s+)?(?:aksjer|aksjar|aksje|andeler|andel|egenkapitalbevis|grunnfondsbevis)|stk\\.?)', CA = '(?:(mindre enn|under)\\s+|ca\\.?\\s+)?';
  const norm = x => x.toUpperCase().replace('/', ''), pros = u => /^(%|pst|prosent)/i.test(u);
  const skriv = (n, u, under) => {
    const v = Number(pros(u) ? n.replace(/[\s\u00a0]/g, '').replace(',', '.') : n.replace(/[\s\u00a0.]/g, '').replace(',', '.')), l = u.toLowerCase(); if (!Number.isFinite(v)) return null;
    return (under ? 'under ' : '') + v.toLocaleString('nb-NO') + ' ' + (pros(u) ? '%' : /andel/.test(l) ? (v === 1 ? 'andel' : 'andeler') : /bevis/.test(l) ? l : v === 1 ? 'aksje' : 'aksjer');
  };
  const navn = new RegExp('(?<![\\p{L}\\d])' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*') + '(?![\\p{L}\\d])', 'giu'), funn = []; let m;
  while ((m = navn.exec(t))) {
    const rest = t.slice(m.index + m[0].length), f = new RegExp('^\\s+(' + FORM + ')(?![\\p{L}\\d])', 'iu').exec(rest);
    if (f ? form && norm(f[1]) !== norm(form) : /^[ \u00a0-]\p{Lu}[\p{L}]/u.test(rest)) continue; // et lengre navn, for eksempel «Pactum Epsilon AS» når vi leter etter «Pactum AS»
    const linje = t.lastIndexOf('\n', m.index) + 1, for0 = t.slice(linje, m.index), et = rest.slice(f ? f[0].length : 0).split('\n')[0];
    if (/(?<!\p{L})\p{Lu}\p{Ll}+ $/u.test(for0) && !/(?<!\p{L})(?:Eier|Eig|Selskapet|Aksjer?|Aksjar|Andeler?|Privat|Styreleder|Styremedlem|Varamedlem) $/.test(for0)) continue; // «My Nordic Travel AS» er ikke «Nordic Travel AS»
    const setning = for0.split(/(?<=[.;])\s+(?=\p{Lu})/u).at(-1) + m[0] + et.split(/[.;]\s+(?=\p{Lu})/u).slice(0, 1); if (/(?:^|[^\p{L}])(?:tidligere|ikke lenger|overdro\w*|overdratt|solgt|solgte|var jeg|avviklet)(?!\p{L})/iu.test(setning)) continue;
    const a = new RegExp('^(?:\\s*\\((?:org[^)]*|[^)\\d%]*)\\))?\\s*((?:[-–,:.(]\\s*)*)(?:(?:org(?:anisasjons)?\\.?\\s*(?:nr|nummer)\\.?:?\\s*)?\\d{3}\\s?\\d{3}\\s?\\d{3}\\s*[-–,:.]?\\s+)?\\s*(?:(eierandel|antall aksjer|jeg eier|eier|eies)\\s*:?\\s*)?' + CA + NUM + '\\s*' + UNIT + '?', 'iu').exec(et);
    let v = null, via = false, med = false, u;
    if (a) {
      const [hel, skille, ord = '', under, n, enhet] = a, etter = et.slice(hel.length), o = ord.toLowerCase(), av = /^\s*(?:av|i)\s+/i.test(etter) && !/^\s*av\s+(?:aksjene|selskapet)\s*(?:[.,;)]|$)/i.test(etter); u = enhet || (o === 'antall aksjer' ? 'aksjer' : '');
      const parent = /^[^()]*\)/.exec(etter)?.[0] || /^\s*\([^)]*/.exec(etter)?.[0] || '';
      if (u && !(o === 'eier' && !skille) && (!av || o === 'eies') && !/(?<!\p{L})(?:sønn|datter|barn|ektefelle|samboer|kone|mann)(?!\p{L})/iu.test(parent)) {
        const p = !pros(u) && new RegExp('^\\s*,?\\s*(?:som utgjør\\s+)?\\(?(?:ca\\.?\\s*)?' + NUM + '\\s*(%|pst|prosent)', 'i').exec(etter); v = p && Number(p[1].replace(',', '.')) > 0 ? skriv(p[1], '%') : skriv(n, u, under);
        via = (o === 'eies' && new RegExp('^\\s*av\\s+(?:[^\\s.]+\\s+){1,5}' + FORM + '(?![\\p{L}])', 'iu').test(etter)) || /^[^.\d]{0,40}(?:gjennom|via)\s/i.test(etter); med = /sammen med/i.test(parent);
      }
    }
    if (!v) {
      const b = new RegExp('(?<![\\d,.])' + CA + '\\(?' + NUM + '\\)?\\s*' + UNIT + '\\s+(?:av|i)\\s+(?:[\\p{Ll}-]+\\s+){0,4}$', 'iu').exec(for0), foran = b ? for0.slice(0, b.index) : '';
      if (b && !/eies\s+$/i.test(foran)) { v = skriv(b[2], b[3], b[1]); const s = foran.split(/(?<=[.;:])\s+(?=\p{Lu})/u).at(-1); const X = 'eier\\s+(?:[\\p{Lu}\\d][\\p{L}\\d&.-]*\\s+){1,4}' + FORM + '\\s+';
        via = new RegExp(X + '$', 'iu').test(s) || (/(?:eier|og|samt|også|,)\s*$/i.test(s) && new RegExp('(?:(?:^|\\s)' + FORM + '|selskapet|konsernet|som(?:\\s+(?:igjen|også))?)\\s+eier\\s|' + X, 'iu').test(s)); }
      else if (/heleide?\s+(?:datterselskap\w*|selskap\w*)\s+(?:[^.\d]*\s)?$/i.test(for0)) { v = '100 %'; via = true; }
    }
    if (!v) continue;
    // Lister over det et selskap eier: «som eier aksjer i følgende selskaper:», «Porteføljen oppgis her:»
    const alt = t.slice(0, m.index), siste = re => Math.max(-1, ...[...alt.matchAll(re)].map(x => x.index)); if (siste(/(?:som eier|eier selskapet|selskapet eier|konsernet (?:eier|investerer)|porteføljen)[^\n]{0,140}?(?:følgende|:)/gi) > siste(/(?<!\p{L})(?:privat|personlig|eget navn|jeg eier|jeg har)(?!\p{L})/giu)) via = true;
    if (!funn.some(x => x.v === v && x.via === via)) funn.push({ v, via, med });
  }
  if (!funn.length) {
    // «Sundrevegen 86 as, 3570 Ål Styreleder og aksjonær (50%)»: ett selskap og én prosent på linjen, og ingenting annet å ta feil av
    const L = t.split('\n').filter(l => { navn.lastIndex = 0; return navn.test(l); }), l = L[0] || ''; if (L.length !== 1 || (l.match(new RegExp('\\s' + FORM + '(?![\\p{L}\\d])', 'giu')) || []).length !== 1) return null;
    const p = [...l.matchAll(/(?:aksjonær|aksjeeier|medeier)\s*\((\d+(?:,\d+)?)\s*%\)/gi)]; return p.length === 1 ? { v: skriv(p[0][1], '%'), via: false, med: false } : null;
  }
  const egne = funn.filter(x => !x.via), V = egne.length ? egne : funn; if (V.length > 3) return null;
  return { v: V.map(x => x.v).join(' og '), via: !egne.length, med: V.some(x => x.med) };
}
/** Aksjehandler oppsummert per selskap: kjøpt, solgt, netto antall, sum. */
function tradeSummary(list) {
  const m = new Map();
  for (const t of list) {
    const g = m.get(t.sel) || { sel: t.sel, kjop: 0, salg: 0, kr: 0, n: 0, d: t.d };
    if (t.k === 'K') g.kjop += t.ant || 0; else if (t.k === 'S') g.salg += t.ant || 0;
    g.kr += t.ver || 0; g.n++; if (t.d > g.d) g.d = t.d; m.set(t.sel, g);
  }
  return [...m.values()].sort((a, b) => b.d.localeCompare(a.d));
}
const tradeBlock = list => {
  const sum = tradeSummary(list);
  return `<div class="tw"><table><thead><tr><th>Selskap</th><th class="n">Handler</th><th class="n hide-s">Kjøpt</th><th class="n hide-s">Solgt</th><th class="n">Netto aksjer</th><th class="n hide-s">Sist</th></tr></thead><tbody>${sum.map(g => { const net = g.kjop - g.salg; return `<tr><td><b>${stockLink(g.sel)}</b></td><td class="n">${g.n}</td><td class="n hide-s">${g.kjop ? nf(g.kjop) : '–'}</td><td class="n hide-s">${g.salg ? nf(g.salg) : '–'}</td><td class="n"><b class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net > 0 ? '+' : ''}${nf(net)}</b></td><td class="n hide-s">${sdate(g.d)}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="meta">Netto = kjøpt minus solgt i perioden Maktkartet har data for. Det er ikke nødvendigvis hele beholdningen; den står i interesseregisteret.</p>
  ${list.length > 5 ? `<details class="more"><summary>Vis alle ${list.length} handler</summary>${tradeTable(list)}</details>` : tradeTable(list)}`;
};

// Registerteksten på egne linjer der registeret selv har linjeskift (posisjoner i br), eller stjerner foran hvert punkt.
function regTekst(t, br) {
  const p = []; let i = 0;
  for (const n of br || []) if (n > i) { p.push(t.slice(i, n)); i = n; }
  p.push(t.slice(i));
  const l = p.flatMap(x => /^[*•]\s/.test(x) ? x.split(/\s(?=[*•]\s)/) : [x]).map(x => x.replace(/^[-–•*·]\s*(?=\S)/, '').trim()).filter(Boolean);
  return l.length > 1 ? `<ul class="rl">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(l[0] || '');
}

function renderRep(r) {
  const rg = r.reg, paras = PARA_ORDER.filter(k => rg[k]), g = govs.find(x => x.id === r.id);
  const coRows = [...r.cos].sort((a, b) => (b.roles?.[r.id] ? 1 : 0) - (a.roles?.[r.id] ? 1 : 0) || b.ans - a.ans).map(c => {
    const ro = c.roles?.[r.id], nr = org(c.nr).replace(/ /g, '');
    const sh = holdingFor(rg['9'], c.navn, r.regBr?.['9']); const ea = sh ? `${esc(sh.v)}${sh.via ? `<span class="meta db">gjennom ${/ og /.test(sh.v) ? 'selskaper' : 'et selskap'}</span>` : sh.med ? '<span class="meta db">sammen med nærstående</span>' : ''}` : '';
    return `<tr data-go="org-${nr}"><td><a href="#org-${nr}">${esc(c.navn)}</a><div class="meta">${esc(c.kommune || '–')}${flag(c.flag) ? ' · ' + flag(c.flag) : ''}${RS(c.nr)?.inn != null ? ` · omsetning ${money2(RS(c.nr).inn, RS(c.nr).valuta)} (${RS(c.nr).aar})` : ''}</div>${ea ? `<span class="show-s">Eierandel: ${ea}</span>` : ''}</td><td>${ro ? ro.map(x => `<span class="chip ok">${esc(x)}</span>`).join('') : '<span class="meta">Ingen rolle registrert</span>'}</td><td class="n hide-s">${ea || '–'}</td><td class="n hide-s">${c.ans > 0 ? nf(c.ans) : '–'}</td></tr>`;
  }).join('');
  const sum = r.trades.reduce((a, t) => a + t.ver, 0), om = S()?.oppmote[r.id];
  const partyLink = P?.partier[r.parti] ? `<a href="#parti-${r.parti}">${esc(D.parti[r.parti] || r.parti)}</a>` : esc(D.parti[r.parti] || r.parti);
  $('v-rep').innerHTML = `<a class="back" href="#stortinget">← Alle representanter</a>
  ${profileHead({ keys: ['rep:' + r.id, 'gov:' + r.id], navn: r.navn, parti: r.parti, follow: followBtn('rep', r.id),
    kicker: `${dot(r.parti)}${r.vara ? 'Møtende vararepresentant' : 'Stortingsrepresentant'}${g ? ` · <a href="#statsrad-${hid(g.id)}">${esc(g.tittel)}</a>` : ''}`,
    sub: `${partyLink} · ${esc(r.fylke)}${r.kom.length ? ' · ' + r.kom.map(k => esc(D.kom[k] || k)).join(', ') : ''}` })}
  ${safe(() => repKort(r, g))}
  <div id="repRadar"></div>
  ${gr('Penger og verv',
    r.cos.length ? su(sec('s-cos', 'Selskaper', `<div class="tw"><table class="list"><thead><tr><th>Selskap</th><th>Rolle i Brønnøysund${term('rolle')}</th><th class="n hide-s">Eierandel</th><th class="n hide-s">Ansatte</th></tr></thead><tbody>${coRows}</tbody></table></div>
  <p class="meta">Selskapene representanten har oppgitt i interesseregisteret. Rolle hentes fra Brønnøysundregistrene. Eierandel leses automatisk fra § 9 i interesseregisteret – sjekk teksten under «Interesseregisteret».</p>`), pl(r.cos.length, 'selskap', 'selskaper')) : '',
    r.trades.length ? su(sec('s-tr', 'Aksjehandler', tradeBlock(r.trades)), pl(r.trades.length, 'handel', 'handler')) : '',
    safe(() => arBlock(r.id)),
    su(sec('s-reg', 'Interesseregisteret' + term('interesseregister'), `${rg.ingen ? '<p>Har ingen registreringspliktige interesser.</p>' : paras.length ? `<dl class="facts reg">${paras.map(k => `<dt>§ ${k} ${PARA[k] || ''}</dt><dd>${regTekst(rg[k], r.regBr?.[k])}</dd>`).join('')}</dl>` : `<p class="empty">Ingen oppføringer.</p>`}
  <p class="meta">Ordrett fra Stortingets register, ajourført ${date(D.regDato, true)}.</p>`), rg.ingen ? 'ingen' : paras.length ? pl(paras.length, 'punkt', 'punkter') : ''),
    netBlock(personNet({ navn: r.navn, parti: r.parti, cos: r.cos, trades: r.trades, id: r.id })))}
  ${gr('Bakgrunn og arbeid',
    sec('s-om', 'Om', `<dl class="facts">
    <dt>Parti</dt><dd>${partyLink}</dd><dt>Valgdistrikt</dt><dd>${esc(r.fylke)}</dd>
    <dt>Komité</dt><dd>${r.kom.length ? r.kom.map(k => esc(D.kom[k] || k)).join(', ') : '–'}</dd>
    <dt>Født</dt><dd>${esc(r.fodt || '–')}</dd>
    <dt>På Stortinget</dt><dd>${num(r.per)} ${r.per === 1 ? 'periode' : 'perioder'}${r.forst ? ` (første i ${esc(r.forst)})` : ''}</dd>
    ${r.utd ? `<dt>Utdanning</dt><dd>${esc(r.utd)}</dd>` : ''}${r.yrke ? `<dt>Yrke</dt><dd>${esc(r.yrke)}</dd>` : ''}
    ${payHtml(g ? (/^statsminister/i.test(g.tittel) ? 'pm' : 'gov') : 'rep')}
    ${om ? `<dt>Voteringer</dt><dd>Stemte i ${om[0] - om[1]} av ${om[0]} personlige voteringer. <span class="meta">I vanlige voteringer stemmer ofte bare rundt 101 representanter etter avtale mellom partiene, så tallet viser ikke fravær alene.</span></dd>` : ''}
  </dl>`),
    su(sec('s-q', 'Spørsmål til regjeringen', `${r.q ? `<p>${num(r.q)} spørsmål denne perioden. Mest til ${r.top.map(t => `${esc(t.til)} (${num(t.n)})`).join(', ')}.</p>` : '<p class="empty">Ingen spørsmål denne perioden.</p>'}
  ${r.siste ? `<p><span class="meta">Siste, ${date(r.siste.d)} (${QTYPE[r.siste.t] || ''}):</span><br>«${esc(r.siste.tit)}» <a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Sporsmal/${r.siste.t === 'I' ? 'Interpellasjoner/Interpellasjon/' : 'Skriftlige-sporsmal-og-svar/Skriftlig-sporsmal/'}?qnid=${encodeURIComponent(r.siste.id)}">Les svaret</a></p>` : ''}`), r.q ? nf(num(r.q)) : ''),
    '<div id="bioBox"></div>',
    sec('s-lenker', 'Kilder', `<div class="links"><a href="https://www.stortinget.no/no/Representanter-og-komiteer/Representantene/Representant/?perid=${encodeURIComponent(r.id)}">Stortingets side</a>${D.regUrl ? `<a href="${url(D.regUrl)}">Interesseregisteret (PDF)</a>` : ''}${prof(['rep:' + r.id]).wiki ? `<a href="${url(prof(['rep:' + r.id]).wiki.url)}" rel="noopener">Wikipedia</a>` : ''}</div>`))}`;
  document.title = `${r.navn} – Maktkartet`;
  fillBio(r.id, 'bioBox');
  // Habilitetsradaren: saker der representanten selv har interesser (radar.json lastes bare når det finnes treff i bygget)
  if (D.radarInfo?.antall?.saker || D.radar) loadRadar().then(R => { const L = (R.saker || []).filter(x => x.pers.some(p => p.id === r.id)), box = $('repRadar'); if (!L.length || !box || location.hash !== '#rep-' + hid(r.id)) return;
    box.innerHTML = `<p class="rlink"><a href="#radar-${hid(r.id)}">${pl(L.length, 'sak', 'saker')} på Stortinget</a> angår selskaper eller bransjer der ${esc(r.navn)} har egne interesser.</p>`; }).catch(() => {});
}
/** Handelsdatoen skrives helt ut, og handler fra forrige stortingsperiode merkes. */
const tdate = t => `<time datetime="${esc(t.d)}">${date(t.d)}</time>${t.arkiv ? '<div class="meta">forrige periode</div>' : ''}`;
const regNote = list => { const r = [...new Set(list.map(t => t.reg).filter(Boolean))].sort().reverse(); return r.length ? `<p class="meta">Datoen er når handelen ble gjort. Hentet fra Stortingets interesseregister per ${r.map(d => date(d, true)).join(' og ')}${list.some(t => t.arkiv) ? ' (det siste registeret i forrige stortingsperiode)' : ''}.</p>` : ''; };
const tradeTable = list => `${regNote(list)}<div class="tw"><table class="trades"><thead><tr><th>Handelsdato</th><th>Handel</th><th>Selskap</th><th class="n hide-s">Antall</th><th class="n">Verdi, kr</th></tr></thead><tbody>${list.map(t => `<tr><td class="d">${tdate(t)}</td><td>${trade(t.k)}</td><td>${stockLink(t.sel)}</td><td class="n hide-s">${nf(t.ant)}</td><td class="n">${nf(t.ver)}</td></tr>`).join('')}</tbody></table></div>`;

/* ---------- lettere å lese: «Kort fortalt» og forklaringer av fagord ---------- */
/** Nye tillegg skal aldri kunne stoppe resten av siden: feil logges og delen hoppes over. */
const safe = (f, fb = '') => { try { return f(); } catch (e) { console.error('[Maktkartet]', e); return fb; } };
const kort = (items, title = 'Kort fortalt') => { const L = items.filter(Boolean); return L.length ? `<section class="kort"><h2 class="sr">${esc(title)}</h2><ul>${L.slice(0, L.length > 3 ? 2 : 3).map(x => `<li>${x}</li>`).join('')}</ul><div class="kortf">${L.length > 3 ? `<details class="kortm"><summary>Vis ${L.length - 2} punkter til</summary><ul>${L.slice(2).map(x => `<li>${x}</li>`).join('')}</ul></details>` : ''}<button type="button" class="linkbtn kortcopy" data-kortcopy>Kopier med kilde</button></div></section>` : ''; };
/** «Kopier med kilde»: punktene i Kort fortalt som ren tekst, med sidens tittel, kildene som er nevnt på siden og lenke tilbake. */
function kortCopy(btn) {
  const sec = btn.closest('.kort'), view = btn.closest('.view'); if (!sec) return;
  const h1 = view?.querySelector('h1')?.textContent.trim() || 'Maktkartet';
  const pts = [...sec.querySelectorAll('li')].map(li => { const c = li.cloneNode(true); c.querySelectorAll('button,.tip').forEach(x => x.remove()); return '• ' + c.textContent.replace(/\s+/g, ' ').trim(); });
  const src = view ? [...new Set([...view.querySelectorAll('.meta, .ksrc, .credit')].map(x => x.textContent).join(' ').match(/(?:Kilde|Kilder)r?:\s*[^.]+/g) || [])].slice(0, 3) : [];
  const d = new Date().toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
  kCopy(`${h1}\n${pts.join('\n')}${src.length ? '\n' + src.join('\n') : ''}\n\nFra Maktkartet (offentlige registre), ${d}: ${shareUrl() || location.href}`, btn);
}
const andList = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' og ' + a.at(-1);
/** «A, B og C» – eller «A, B, C og 4 andre» når listen er lang. */
const names = (a, max = 4) => a.length <= max ? andList(a) : `${a.slice(0, max - 1).join(', ')} og ${a.length - max + 1} andre`;
const TERMS = {
  innsidehandel: ['Innsidehandel', 'Når noen i ledelsen eller styret i et børsselskap (eller deres nærmeste) kjøper eller selger aksjer i selskapet. Det er lovlig, men må meldes til børsen innen tre virkedager.'],
  flagging: ['Flagging', 'Når en eier går over eller under 5, 10, 15, 20, 25, 1/3, 50, 2/3 eller 90 prosent av aksjene i et børsselskap, må det meldes til børsen. Det kalles å flagge.'],
  shortsalg: ['Shortsalg', 'Å låne aksjer og selge dem, i håp om å kjøpe dem tilbake billigere senere. Den som shorter, tjener på at kursen faller. Posisjoner over 0,5 prosent er offentlige.'],
  pep: ['Politisk eksponert person (PEP)', 'Personer med høye offentlige verv, som statsråder, stortingsrepresentanter og høyesterettsdommere. Banker må være ekstra årvåkne med dem for å hindre korrupsjon og hvitvasking.'],
  interesseregister: ['Interesseregisteret', 'Stortingets register der representanter og statsråder selv oppgir verv, eierskap, gaver, reiser og aksjehandler. Formålet er at alle skal kunne se mulige interessekonflikter.'],
  karantene: ['Karantene og saksforbud', 'Politikere og toppbyråkrater som går til en ny jobb, kan få karantene (vente før de begynner) eller saksforbud (ikke jobbe med saker de hadde ansvar for). Karantenenemnda bestemmer.'],
  primaerinnsider: ['Primærinnsider', 'Styremedlemmer, toppledere og revisor i et børsselskap. De har plikt til å melde alle handler i selskapets aksjer.'],
  mtb: ['MTB', 'Maksimalt tillatt biomasse: hvor mange tonn fisk et oppdrettsselskap kan ha i sjøen samtidig. Tillatelsene er begrenset av staten og verdt mye penger.'],
  ftf: ['Folketrygdfondet', 'Forvalter Statens pensjonsfond Norge, statens sparepenger i Norge og Norden. Fondet er en av de største eierne på Oslo Børs.'],
  oljefondet: ['Oljefondet', 'Statens pensjonsfond utland. Statens inntekter fra olje og gass spares her og investeres i utlandet. Regjeringen kan bruke rundt 3 prosent av fondet hvert år (handlingsregelen).'],
  statsbudsjett: ['Statsbudsjettet', 'Statens plan for inntekter og utgifter neste år. Regjeringen foreslår det i oktober, og Stortinget vedtar det i desember. Uten flertall må regjeringen forhandle med andre partier.'],
  voteringer: ['Personlige voteringer', 'Avstemninger der hver representants stemme registreres. Ved mange vanlige voteringer stemmer bare rundt 101 representanter etter avtale mellom partiene, så lavt tall betyr ikke nødvendigvis fravær.'],
  driftsresultat: ['Driftsresultat', 'Inntekter minus kostnader fra den vanlige driften, før renter og skatt. Viser om selve virksomheten tjener penger.'],
  egenkapital: ['Egenkapital', 'Det selskapet eier, minus det det skylder. Høy egenkapital betyr at selskapet er solid.'],
  sidegjoremal: ['Sidegjøremål', 'Verv, investeringer og oppdrag dommere har ved siden av dommerjobben. De må registreres så partene i en sak kan vurdere om dommeren er inhabil.'],
  pressestotte: ['Produksjonstilskudd', 'Statlig støtte til nyhetsmedier, særlig små lokalaviser og nummer to-aviser. Medietilsynet fordeler pengene.'],
  rolle: ['Rolle i Brønnøysund', 'Styreleder, styremedlem, daglig leder og lignende er registrert i Enhetsregisteret. Vi kobler en politiker til en rolle bare når både navn og fødselsdato stemmer.'],
};
const term = k => TERMS[k] ? `<button type="button" class="term" data-term="${k}" aria-label="Hva betyr ${esc(TERMS[k][0].toLowerCase())}?" aria-expanded="false">?</button>` : '';
function tipToggle(btn) {
  document.querySelectorAll('.tip').forEach(t => t.remove());
  const open = btn && btn.getAttribute('aria-expanded') !== 'true';
  document.querySelectorAll('.term[aria-expanded=true]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  if (!open) return;
  const [t, d] = TERMS[btn.dataset.term], tip = document.createElement('div');
  tip.className = 'tip'; tip.setAttribute('role', 'tooltip'); tip.id = 'tip'; tip.innerHTML = `<b>${esc(t)}</b>${esc(d)}`;
  document.body.append(tip); btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-describedby', 'tip');
  const r = btn.getBoundingClientRect(), w = tip.offsetWidth;
  tip.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + scrollX - w / 2 + 9)) + 'px'; tip.style.top = (r.bottom + scrollY + 8) + 'px';
}
/** Oppsummering av en politiker i hele setninger. */
function repKort(r, g) {
  const tr = r.trades || [], sum = tr.reduce((a, t) => a + (t.ver || 0), 0), by = new Map();
  for (const t of tr) by.set(t.sel, (by.get(t.sel) || 0) + 1);
  const most = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
  const roles = (r.cos || []).filter(c => c.roles?.[r.id]), statTr = [...by.keys()].filter(s => stateFor(s));
  const om = S()?.oppmote?.[r.id];
  return kort([
    `${esc(r.navn)} er ${r.vara ? 'møtende vararepresentant' : 'stortingsrepresentant'} for ${esc(pname(r.parti))} fra ${esc(r.fylke)}${r.kom?.length ? ` og sitter i ${andList(r.kom.map(k => esc((D.kom[k] || k).replace(/^\w/, c => c.toLowerCase()))))}` : ''}.${g ? ` Er også ${esc(g.tittel.toLowerCase())}.` : ''}`,
    r.cos?.length ? `Er koblet til ${r.cos.length} ${r.cos.length === 1 ? 'selskap eller organisasjon' : 'selskaper og organisasjoner'}${roles.length ? `, og har en registrert rolle i ${roles.length} av dem ifølge Brønnøysund` : ''}.` : 'Har ikke oppgitt noen selskaper i interesseregisteret.',
    tr.length ? `Har meldt ${tr.length} ${tr.length === 1 ? 'aksjehandel' : 'aksjehandler'}${sum ? ` for til sammen ${kr(sum)} kr` : ''}${most && by.size > 1 ? `, flest i ${esc(most[0])} (${most[1]})` : most ? ` i ${esc(most[0])}` : ''}.${statTr.length ? ` ${statTr.length === 1 ? 'Ett av selskapene' : statTr.length + ' av selskapene'} er delvis eid av staten.` : ''}` : '',
    r.q ? `Har stilt ${num(r.q)} spørsmål til regjeringen denne perioden${r.top?.[0] ? `, flest til ${esc(r.top[0].til)}` : ''}.` : '',
    om ? `Stemte i ${om[0] - om[1]} av ${om[0]} personlige voteringer.` : '',
    r.reg?.['8'] ? `Har oppgitt <a href="#eiendom">eiendom som brukes i næring</a> i interesseregisteret.` : '',
    safe(() => arKort(r.id)),
  ]);
}

/* ---------- regjeringen ---------- */
const govRank = t => /^statsminister/i.test(t) ? 0 : /finans/i.test(t) ? 1 : /utenriks/i.test(t) ? 2 : 3;
const govKeys = g => ['gov:' + g.id, 'rep:' + g.id];
function govView() {
  const list = [...govs].sort((a, b) => govRank(a.tittel) - govRank(b.tittel) || a.tittel.localeCompare(b.tittel, 'nb'));
  const ps = [...new Set(list.map(g => g.parti))].filter(Boolean);
  $('govLede').textContent = list.length ? `${list.length} statsråder fra ${ps.map(pname).join(', ')}. Klikk på en statsråd for å se verv, aksjer og aksjehandler.` : 'Fant ingen regjeringsmedlemmer i dataene.';
  const pm = list[0], gp = new Set(list.map(g => g.parti)), seats = reps.filter(r => gp.has(r.parti)).length;
  const govH = holdings.filter(x => x.gruppe === 'Regjeringen' && x.eier).length, govT = list.filter(g => g.trades.length).length, ssN = D.pep?.statssek?.length || 0;
  $('govKort').innerHTML = list.length ? safe(() => kort([
    `${pm ? `${esc(pm.navn)} er statsminister. ` : ''}Regjeringen har ${list.length} statsråder fra ${andList([...gp].map(p => esc(pname(p))))}, med ${seats} av ${reps.length} mandater på Stortinget${seats < Math.floor(reps.length / 2) + 1 ? ', altså en mindretallsregjering som trenger støtte fra andre partier' : ''}.`,
    `${govH} statsråder har oppgitt aksjer eller eierandeler i interesseregisteret${govT ? `, og ${govT} har meldt aksjehandler` : ''}.`,
    ssN ? `${ssN} statssekretærer og politiske rådgivere står i regjeringens eget register over verv og interesser.` : '',
    `Når de slutter, kan de få karantene eller saksforbud før de begynner i ny jobb.${term('karantene')} Se <a href="#svingdora">Svingdøra</a>.`,
  ])) : '';
  $('govGrid').innerHTML = list.map(g => personCard({ href: `#statsrad-${hid(g.id)}`, keys: govKeys(g), navn: g.navn, parti: g.parti, rolle: g.tittel, meta: g.dep && g.dep !== g.tittel ? g.dep : '', badge: g.trades.length ? `${g.trades.length} aksjehandler` : '' })).join('');
  const SS = [...(D.pep?.statssek || [])].sort((a, b) => a.etternavn.localeCompare(b.etternavn, 'nb'));
  $('govSS').innerHTML = SS.length ? sec('g-ss', `Statssekretærer og politiske rådgivere (${SS.length})`, `<p class="meta">Fra regjeringens eget register over verv og økonomiske interesser${D.pep.kilder?.statssekDato ? `, versjon ${date(D.pep.kilder.statssekDato)}` : ''}. ${SS.filter(x => x.har).length} av ${SS.length} har registrert verv eller interesser. Registeret oppgir ikke stilling eller departement.</p>
  <div class="tw"><table class="list stabl"><thead><tr><th>Navn</th><th>Registrert</th><th>Aksjer og eierandeler (ordrett)</th></tr></thead><tbody>${SS.map(x => `<tr><td><b>${esc(x.navn)}</b><div class="meta">${dot(pp(x.parti))}${esc(pname(pp(x.parti)))}</div></td><td>${x.har ? '<span class="chip ok">Har interesser</span>' : '<span class="meta">Ingen</span>'}</td><td>${x.felt?.aksjer && !/^nei\.?$/i.test(x.felt.aksjer.trim()) ? esc(x.felt.aksjer) : '<span class="meta">–</span>'}</td></tr>`).join('')}</tbody></table></div>
  ${D.pep.kilder?.statssek ? `<div class="links"><a href="${url(D.pep.kilder.statssek)}" rel="noopener">Regjeringens register (PDF)</a></div>` : ''}`) : '';
}
function personCard({ href, keys, navn, parti, rolle, meta = '', badge = '' }) {
  return `<a class="person" href="${hashLink(href)}">${avatar(keys, navn, parti, 'm')}<span class="pc"><b>${esc(navn)}</b><span>${esc(rolle)}</span>${meta ? `<span class="meta">${esc(meta)}</span>` : ''}<span class="meta">${parti ? dot(parti) + esc(pname(parti)) : ''}${badge ? ` · ${esc(badge)}` : ''}</span></span></a>`;
}
function renderMinister(g) {
  const reg = g.reg, paras = PARA_ORDER.filter(k => reg?.[k]), r = byId[g.id];
  $('v-minister').innerHTML = `<a class="back" href="#regjeringen">← Hele regjeringen</a>
  ${profileHead({ keys: govKeys(g), navn: g.navn, parti: g.parti, kicker: `${dot(g.parti)}${esc(g.tittel)}`, sub: `${g.dep ? esc(g.dep) + ' · ' : ''}${P?.partier[g.parti] ? `<a href="#parti-${g.parti}">${esc(pname(g.parti))}</a>` : esc(pname(g.parti))}${r ? ` · <a href="#rep-${r.h}">Også på Stortinget</a>` : ''}` })}
  ${safe(() => kort([
    `${esc(g.navn)} er ${esc(g.tittel.toLowerCase())} for ${esc(pname(g.parti))}.${r ? ' Sitter også på Stortinget.' : ''}`,
    g.trades.length ? `Har meldt ${g.trades.length} ${g.trades.length === 1 ? 'aksjehandel' : 'aksjehandler'} for til sammen ${kr(g.trades.reduce((a, t) => a + (t.ver || 0), 0))} kr.` : 'Har ikke meldt noen aksjehandler.',
    !reg ? 'Står ikke i interesseregisteret ennå.' : reg.ingen ? 'Har ingen registreringspliktige interesser.' : `Har ${paras.length} ${paras.length === 1 ? 'oppføring' : 'oppføringer'} i interesseregisteret${reg['9'] ? ', blant annet aksjer eller eierandeler' : ''}.`,
  ]))}
  ${gr('Penger og verv',
    g.trades.length ? su(sec('s-tr', 'Aksjehandler', tradeBlock(g.trades)), pl(g.trades.length, 'handel', 'handler')) : '',
    safe(() => arBlock(g.id)),
    su(sec('s-reg', 'Interesseregisteret' + term('interesseregister'), !reg ? '<p class="empty">Står ikke i registeret ennå.</p>' : reg.ingen ? '<p>Har ingen registreringspliktige interesser.</p>' : paras.length ? `<dl class="facts reg">${paras.map(k => `<dt>§ ${k} ${PARA[k] || ''}</dt><dd>${regTekst(reg[k], g.regBr?.[k])}</dd>`).join('')}</dl><p class="meta">Ordrett fra regjeringsdelen av Stortingets register, ajourført ${date(D.regDato, true)}.</p>` : '<p class="empty">Ingen oppføringer.</p>'), reg?.ingen ? 'ingen' : paras.length ? pl(paras.length, 'punkt', 'punkter') : ''),
    netBlock(personNet({ navn: g.navn, parti: g.parti, cos: r?.cos || [], trades: g.trades, id: g.id })))}
  ${gr('Møter og bakgrunn',
    safe(() => ministerMoter(g)),
    '<div id="bioBoxG"></div>',
    sec('s-lenker', 'Kilder', `<div class="links">${D.regUrl ? `<a href="${url(D.regUrl)}">Interesseregisteret (PDF)</a>` : ''}<a href="https://www.regjeringen.no/no/om-regjeringa/" rel="noopener">Regjeringen.no</a>${prof(govKeys(g)).wiki ? `<a href="${url(prof(govKeys(g)).wiki.url)}" rel="noopener">Wikipedia</a>` : ''}</div>`))}`;
  document.title = `${g.navn} – Maktkartet`;
  fillBio(g.id, 'bioBoxG');
}

/* ---------- personsider for innsidere ---------- */
function renderPerson(x) {
  const keys = ['ins:' + x.s], buy = x.list.filter(i => i.k === 'K').reduce((a, i) => a + (i.ver || 0), 0), sell = x.list.filter(i => i.k === 'S').reduce((a, i) => a + (i.ver || 0), 0);
  const roles = [...new Map(x.list.map(i => [`${i.rolle || ''}|${i.sel}`, i])).values()];
  $('v-person').innerHTML = `<a class="back" href="#eiere">← Børs og eiere</a>
  ${profileHead({ keys, navn: x.navn, kicker: 'Primærinnsider på Oslo Børs', sub: roles.map(i => `${esc(i.rolle || 'Innsider')} i ${esc(i.sel)}`).join(' · ') })}
  ${x.pol ? `<p class="card">Navnet er også en politiker: ${x.pol.map(p => esc(p.navn) + ' (' + esc(p.gruppe) + ')').join(', ')}. Sjekk meldingen for å se om det er samme person.</p>` : ''}
  <div class="kpis"><div><b>${x.list.length}</b><span>meldte handler, 60 dager</span></div><div><b>${buy ? kr(buy) : '–'}</b><span>kjøpt for, kr</span></div><div><b>${sell ? kr(sell) : '–'}</b><span>solgt for, kr</span></div><div><b>${new Set(x.list.map(i => i.sel)).size}</b><span>selskaper</span></div></div>
  <div id="pBrreg"></div>
  ${sec('s-tr', 'Meldte handler', `<div class="tw"><table><thead><tr><th>Dato</th><th>Selskap</th><th>Melding</th><th class="n">Verdi, kr</th></tr></thead><tbody>${x.list.map(i => `<tr><td class="d">${sdate(i.d)}</td><td><b>${stocks.has(slug(i.tick || i.sel)) ? `<a href="#aksje-${slug(i.tick || i.sel)}">${esc(i.sel)}</a>` : esc(i.sel)}</b><div class="meta">${ITYPE[i.k] || '–'}</div></td><td>${esc(i.tekst || i.tittel)} <a href="${url(i.u)}" rel="noopener">Les meldingen</a></td><td class="n">${money(i)}</td></tr>`).join('')}</tbody></table></div>
  <p class="meta">Handler gjort av nærstående eller selskaper personen kontrollerer, står på personen som meldingen gjelder. Navn og beløp leses automatisk ut av meldingen og kan være feil – sjekk alltid meldingen.</p>`)}`;
  document.title = `${x.navn} – Maktkartet`;
  personBrreg(x);
}
/** Selskapene personen er innsider i, slått opp live i Enhetsregisteret: fakta + om rollen er registrert der. */
async function personBrreg(x) {
  const box = $('pBrreg'), sels = [...new Set(x.list.map(i => i.sel))].slice(0, 3), nn = s => String(s || '').toLowerCase().replace(/\b(asa|as|ab|ltd|limited|plc|\(publ\))\b|[^a-zæøå0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  box.innerHTML = sec('s-br', 'Selskapene i Brønnøysundregistrene', '<p class="loading">Henter fra Brønnøysund …</p>');
  const words = nn(x.navn).split(' ').filter(w => w.length > 1), out = [];
  for (const sel of sels) {
    try {
      const hits = await brSearch(sel), h = hits.find(c => nn(c.navn) === nn(sel)) || null;
      if (!h) { out.push(`<li><b>${esc(sel)}</b><div class="meta">Ikke registrert i Norge (utenlandsk selskap) eller ikke funnet entydig.</div></li>`); continue; }
      const e = await brEnhet(h.nr), me = (e?.personer || []).filter(p => words.every(w => nn(p.navn).split(' ').includes(w)));
      out.push(`<li><a href="#org-${h.nr}"><b>${esc(h.navn)}</b></a> <span class="meta">org.nr. ${org(h.nr)}</span><div class="meta">${esc(h.nar || h.formNavn)} · ${esc(h.kommune || '–')} · ${h.ans > 0 ? nf(h.ans) + ' ansatte' : 'ansatte ikke registrert'}</div>
        <div>${me.length ? me.map(p => `<span class="chip ok">Registrert: ${esc(p.rolle)}</span>`).join('') : '<span class="meta">Ikke blant de registrerte rollene. Det er vanlig for ledere som ikke er daglig leder, og for styreverv i morselskap.</span>'}</div></li>`);
    } catch { out.push(`<li><b>${esc(sel)}</b><div class="meta">Brønnøysund svarte ikke.</div></li>`); }
  }
  if (location.hash.slice(1) === 'person-' + x.s) box.innerHTML = sec('s-br', 'Selskapene i Brønnøysundregistrene', `<ul class="feed brl">${out.join('')}</ul><p class="meta">Slått opp live i Enhetsregisteret. Roller vises bare når navnet stemmer helt.</p>`);
}
/* ---------- aksjer og eiere (Oslo Børs) ---------- */
const coKey = s => String(s || '').toLowerCase().replace(/\((publ)\)|\b(asa|as|ab|ltd|limited|plc|sa|se|n\.v\.|inc|corp|holdings?|group)\b\.?/g, '').replace(/[^a-zæøåäö0-9]/g, '');
/**
 * Finn aksjesiden til et selskapsnavn. Helt likt navn først. Et kortnavn i fritekst («Yara», «Nordic Semiconductor») godtas
 * når det er hele ord fra starten av navnet til bare ett børsselskap. «Shama AS» er ikke ShaMaran, og «Orkla Eiendom AS» er
 * ikke Orkla: med selskapsformen AS eller et annet org.nr. er det et annet selskap.
 */
const SBN = new Map();
const coWords = s => String(s || '').toLowerCase().replace(/\((publ)\)|\b(asa|as|ab|ltd|limited|plc|sa|se|n\.v\.|inc|corp|holdings?|group)\b\.?/g, ' ').replace(/[^a-zæøåäö0-9]+/g, ' ').trim();
function stockByName(n, nr) {
  const k = coKey(n); if (k.length < 3) return null;
  nr = String(nr || '').replace(/\D/g, ''); const as = /\bAS$/i.test(String(n).trim()), id = `${k}|${nr}|${as}`;
  if (SBN.has(id)) return SBN.get(id);
  const own = st => st.nr ??= String(D.aksjer?.[st.tick || st.navn]?.nr || ''), ok = st => !(nr && own(st) && own(st) !== nr);
  let hit = null;
  if (nr.length === 9) for (const st of stocks.values()) if (own(st) === nr) { hit = st; break; }
  if (!hit) for (const st of stocks.values()) if ((st.ck ??= coKey(st.navn)) === k && ok(st)) { hit = st; break; }
  if (!hit && !as && !nr && k.length >= 4) { const w = coWords(n), L = [...stocks.values()].filter(st => (st.cw ??= coWords(st.navn)).startsWith(w + ' ')); if (w && new Set(L.map(st => st.ck)).size === 1) hit = L[0]; }
  SBN.set(id, hit); return hit;
}
/** Lenker børsnoterte selskaper som nevnes i fritekst (f.eks. «Telenor ASA: 132 aksjer») til aksjesidene. */
function linkStocks(text) {
  let h = esc(text);
  const names = [...stocks.values()].map(st => ({ st, base: st.navn.replace(/\s+\b(ASA|AS|Ltd\.?|Limited|plc|SE|AB|N\.V\.|S\.A\.)$/i, '').replace(/\s+Holdings?$/i, '').trim() })).filter(x => x.base.length >= 4).sort((a, b) => b.base.length - a.base.length);
  for (const { st, base } of names) {
    const re = new RegExp(`(^|[^\\p{L}>])(${esc(base).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s+(?:ASA|AS|Ltd\\.?|plc))?)(?![\\p{L}<])`, 'iu');
    if (re.test(h) && !h.includes(`#aksje-${st.k}"`)) h = h.replace(re, `$1<a href="#aksje-${st.k}">$2</a>`);
  }
  return h;
}
const stockLink = n => { const st = stockByName(n); return st ? `<a href="#aksje-${st.k}">${esc(n)}</a>` : esc(n); };
const ownerLink = n => n && owners.has(slug(n)) ? `<a href="#eier-${slug(n)}">${esc(n)}</a>` : esc(n || '–');
const money = x => x.ver ? kr(x.ver) : x.bel ? `${nf(x.bel)} ${esc(x.cur)}` : '–';
const moneyKr = x => x.ver ? kr(x.ver) + ' kr' : money(x);
const pct = v => v != null ? String(v).replace('.', ',') + '\u00a0%' : '–';
const arrow = r => r === 'opp' ? '<span class="k">▲ økte</span>' : r === 'ned' ? '<span class="s">▼ reduserte</span>' : '';

function renderStock(st) {
  const L = [...st.ins].sort((a, b) => b.d.localeCompare(a.d)), F = [...st.flag].sort((a, b) => b.d.localeCompare(a.d)), PT = [...st.pol].sort((a, b) => b.d.localeCompare(a.d));
  const buy = L.filter(x => x.k === 'K').reduce((a, x) => a + (x.ver || 0), 0), sell = L.filter(x => x.k === 'S').reduce((a, x) => a + (x.ver || 0), 0);
  // Innsidere i selskapet, oppsummert per person
  const per = new Map();
  for (const x of L) { if (x.k === 'A') continue; const k = x.navn || '–'; const p = per.get(k) || { navn: x.navn, rolle: x.rolle, via: x.via, naer: x.naer, n: 0, k: 0, s: 0, ant: 0, d: x.d }; p.n++; if (x.k === 'K') { p.k += x.ver || 0; p.ant += x.ant || 0; } if (x.k === 'S') { p.s += x.ver || 0; p.ant -= x.ant || 0; } if (!p.rolle && x.rolle) p.rolle = x.rolle; per.set(k, p); }
  // Største eiere som har flagget: nyeste melding per eier
  const latest = [...new Map(F.filter(f => f.eier).map(f => [f.eier, f])).values()];
  const lastPrice = L.find(x => x.kurs && (!x.cur || x.cur === 'NOK'));
  $('v-stock').innerHTML = `<a class="back" href="#borsselskaper">← Alle børsselskaper</a>
  <div class="hrow"><div><div class="kicker">Børsnotert${st.tick ? ` · <span class="tick">${esc(st.tick)}</span>` : ''}</div><h1>${esc(st.navn)}</h1></div></div>${ACTS}
  ${st.om ? `<div class="wiki"><p>${esc(st.om)}</p><div class="meta">Selskapets egen beskrivelse, fra <a href="${url(st.omU)}" rel="noopener">børsmelding ${date(st.omDato)}</a></div></div>` : st.wdesc ? `<div class="wiki"><p>${esc(st.wdesc.charAt(0).toUpperCase() + st.wdesc.slice(1))}.</p><div class="meta">Fra Wikidata</div></div>` : '<p class="meta">Selskapet har ikke tatt med en beskrivelse av seg selv i børsmeldingene vi har lest.</p>'}
  ${safe(() => { const s0 = stateFor(st.navn, D.aksjer?.[st.tick || st.navn]?.nr), f0 = ftfFor(st.navn), sh = shortFor(st.navn), dn = donationsBy(st.navn), who = [...new Set(PT.map(t => t.r.navn))], nr0 = D.aksjer?.[st.tick || st.navn]?.nr, rs = nr0 && RS(nr0);
    return kort([
      st.notert || st.marked ? `Notert på ${esc(st.marked || 'Oslo Børs')}${st.tick ? ` med tickeren ${esc(st.tick)}` : ''}.${rs?.inn != null ? ` Driftsinntektene var ${money2(rs.inn, rs.valuta)} i ${rs.aar}.` : ''}` : '',
      s0 || f0 ? `${s0 ? `Staten eier ${pctx(s0.andel)}` : ''}${s0 && f0 ? ', og ' : ''}${f0 ? `${s0 ? 'Folketrygdfondet' : 'Folketrygdfondet eier'} ${pctx(f0.eier)}` : ''} av selskapet.` : '',
      L.length ? `Innsidere har ${buy ? `kjøpt aksjer for ${kr(buy)} kr` : ''}${buy && sell ? ' og ' : ''}${sell ? `solgt for ${kr(sell)} kr` : ''}${!buy && !sell ? `meldt ${L.length} handler` : ''} de siste 60 dagene.` : 'Ingen innsidehandler de siste 60 dagene.',
      who.length ? `${who.length === 1 ? 'Én politiker' : who.length + ' politikere'} har handlet aksjen: ${names(who.map(esc))}.` : '',
      sh?.pst > 0 ? `${pct2(sh.pst)} av aksjene er shortet, altså lånt ut og solgt av noen som tror kursen vil falle.` : '',
      dn ? `Har gitt ${money2(dn.sum)} til politiske partier.` : '',
    ]); })}
  ${st.web || st.stiftet || st.bransje?.length || lastPrice ? `<dl class="facts slim">${st.bransje?.length ? `<dt>Bransje</dt><dd>${esc(st.bransje.join(', '))}</dd>` : ''}${st.stiftet ? `<dt>Stiftet</dt><dd>${esc(st.stiftet)}</dd>` : ''}${st.web ? `<dt>Nettsted</dt><dd><a href="${url(st.web)}" rel="noopener">${esc(st.web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></dd>` : ''}${lastPrice ? `<dt>Kurs</dt><dd>${lastPrice.kurs.toLocaleString('nb-NO')} kr i siste innsidehandel (${sdate(lastPrice.d)})</dd>` : ''}</dl>` : ''}
  ${gr('Eiere og handler',
    L.length ? su(sec('a-ins', 'Innsidere som har handlet' + term('innsidehandel'), `<div class="tw"><table><thead><tr><th>Person</th><th class="n">Handler</th><th class="n">Netto aksjer</th><th class="n hide-s">Kjøpt, kr</th><th class="n hide-s">Solgt, kr</th></tr></thead><tbody>${[...per.values()].sort((a, b) => (b.k + b.s) - (a.k + a.s)).map(p => `<tr${p.navn && insiders.has(slug(p.navn)) ? ` data-go="person-${slug(p.navn)}"` : ''}><td><div class="who">${avatar(p.navn ? ['ins:' + slug(p.navn)] : [], p.navn || '?')}<div>${p.navn ? insiderLink(p.navn) : '<span class="meta">Flere innsidere, eller uten sikkert navn</span>'}<div class="meta">${esc([p.rolle, p.via ? `handlet av ${p.via}, nærstående` : p.naer && 'handlet av en nærstående'].filter(Boolean).join(', '))}</div></div></div></td><td class="n">${p.n}</td><td class="n">${p.ant ? `<b class="${p.ant > 0 ? 'pos' : 'neg'}">${p.ant > 0 ? '+' : ''}${nf(p.ant)}</b>` : '–'}</td><td class="n hide-s">${p.k ? kr(p.k) : '–'}</td><td class="n hide-s">${p.s ? kr(p.s) : '–'}</td></tr>`).join('')}</tbody></table></div>
  <details class="more"><summary>Vis alle ${L.length} meldinger</summary><div class="tw"><table><thead><tr><th>Dato</th><th>Melding</th><th class="n">Verdi</th></tr></thead><tbody>${L.map(x => `<tr><td class="d">${sdate(x.d)}</td><td><b>${ITYPE[x.k] || '–'}</b>${x.navn ? ' · ' + hvemHandlet(x) : ''}<div class="meta">${esc(x.tekst || x.tittel)} <a href="${url(x.u)}" rel="noopener">Les meldingen</a></div></td><td class="n">${money(x)}</td></tr>`).join('')}</tbody></table></div></details>`), pl([...per.values()].length, 'person', 'personer')) : '',
    latest.length ? su(sec('a-eiere', 'Store eiere som har flagget' + term('flagging'), `<div class="tw"><table><thead><tr><th>Eier</th><th class="n">Andel</th><th>Endring</th><th class="n hide-s">Dato</th></tr></thead><tbody>${latest.map(f => `<tr><td>${ownerLink(f.eier)}</td><td class="n"><b>${pct(f.pst)}</b></td><td>${arrow(f.retning) || '–'} <a href="${url(f.u)}" rel="noopener" class="meta">melding</a></td><td class="n hide-s">${sdate(f.d)}</td></tr>`).join('')}</tbody></table></div>
  <p class="meta">Eiere må melde fra når de passerer 5, 10, 15, 20, 25, 1/3, 50, 2/3 og 90 % av aksjene. Listen viser bare dem som har flagget de siste 90 dagene, ikke hele eierlisten.</p>`), pl(latest.length, 'eier', 'eiere')) : '',
    pubOwnBlock(st.navn, D.aksjer?.[st.tick || st.navn]?.nr),
    shortBlock(st))}
  ${gr('Økonomi og virksomhet',
    D.aksjer?.[st.tick || st.navn]?.nr ? finBlock(D.aksjer?.[st.tick || st.navn]?.nr, 'a-fin') : '',
    seaBlock({ nr: D.aksjer?.[st.tick || st.navn]?.nr, navn: st.navn, wide: true }),
    safe(() => oljeBlock({ nr: D.aksjer?.[st.tick || st.navn]?.nr, navn: st.navn, wide: true })),
    '<div id="aSt"></div><div id="aKon"></div><div id="aBi"></div>')}
  ${gr('Bånd til politikk og makt',
    PT.length ? su(sec('a-pol', 'Politikere som har handlet aksjen', (() => {
    const pp = new Map();
    for (const t of PT) { const k = t.rep || t.pep; const g = pp.get(k) || { t, n: 0, net: 0, kr: 0, d: t.d }; g.n++; g.net += (t.k === 'K' ? 1 : t.k === 'S' ? -1 : 0) * (t.ant || 0); g.kr += t.ver || 0; if (t.d > g.d) g.d = t.d; pp.set(k, g); }
    const who = t => t.r.h ? `<a href="#rep-${t.r.h}">${esc(t.r.navn)}</a>` : t.pep && govById[t.pep] ? `<a href="#statsrad-${hid(t.pep)}">${esc(t.r.navn)}</a>` : esc(t.r.navn);
    return `<ul class="feed">${[...pp.values()].sort((a, b) => b.d.localeCompare(a.d)).map(g => `<li>${avatar(g.t.r.h ? ['rep:' + g.t.rep] : ['gov:' + g.t.pep], g.t.r.navn, g.t.r.parti)}<div class="grow">${who(g.t)} <span class="meta">${g.n} ${g.n === 1 ? 'handel' : 'handler'}</span><div class="meta">${esc(g.t.r.parti)} · siste ${sdate(g.d)}</div></div><b class="n ${g.net > 0 ? 'pos' : g.net < 0 ? 'neg' : ''}">${g.net > 0 ? '+' : ''}${nf(g.net)} aksjer</b></li>`).join('')}</ul>
    ${PT.length > 3 ? `<details class="more"><summary>Vis alle ${PT.length} handler</summary><ul class="feed">${PT.map(t => `<li><div class="grow">${who(t)} ${trade(t.k).toLowerCase()} ${nf(t.ant)} aksjer<div class="meta">${sdate(t.d)}</div></div><b class="n">${kr(t.ver)}</b></li>`).join('')}</ul></details>` : ''}
    <p class="meta">Fra Stortingets og regjeringens register over aksjehandler. Netto = kjøpt minus solgt.</p>`; })()), pl(new Set(PT.map(t => t.r.navn)).size, 'politiker', 'politikere')) : '',
    donationHtml(st.navn),
    safe(() => moteBlock(st.navn)),
    '<div id="aJud"></div>',
    netBlock(stockNet(st, latest)))}
  ${gr('Om selskapet', '<div id="aBrreg"></div>',
    sec('a-kilder', 'Kilder', `<div class="links">${[...L, ...F].slice(0, 1).map(x => `<a href="${url(x.u)}" rel="noopener">Siste børsmelding (NewsWeb)</a>`).join('')}</div><p class="meta">Innsidehandler og flaggemeldinger fra Oslo Børs NewsWeb. Navn, beløp og andeler leses automatisk ut av meldingsteksten og kan være feil – sjekk alltid meldingen.</p>`))}`;
  document.title = `${st.navn} – Maktkartet`;
  stockBrreg(st);
  fillJudgesFor('aJud', D.aksjer?.[st.tick || st.navn]?.nr, st.navn);
  fillStotte('aSt', D.aksjer?.[st.tick || st.navn]?.nr); fillKon('aKon', D.aksjer?.[st.tick || st.navn]?.nr, st.navn); fillBis('aBi', D.aksjer?.[st.tick || st.navn]?.nr);
}
/** Norske selskaper: slå opp i Enhetsregisteret live (bransje, ansatte, kommune, styre og ledelse). */
async function stockBrreg(st) {
  const box = $('aBrreg'), nn = s => String(s || '').toLowerCase().replace(/\b(asa|as|ab|ltd|limited|plc|\(publ\))\b|[^a-zæøå0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  if (!/\b(ASA|AS)\b/.test(st.navn)) { box.innerHTML = sec('a-br', 'Brønnøysundregistrene', '<p class="meta">Selskapet er registrert utenfor Norge, så det finnes ikke i Enhetsregisteret.</p>'); return; }
  box.innerHTML = sec('a-br', 'Brønnøysundregistrene', '<p class="loading">Henter fra Brønnøysund …</p>');
  try {
    const h = (await brSearch(st.navn)).find(c => nn(c.navn) === nn(st.navn));
    if (!h) throw 0;
    const e = await brEnhet(h.nr), roles = (e?.personer || []).filter(p => /leder|styre|daglig/i.test(p.rolle)).slice(0, 12);
    if (location.hash.slice(1) !== 'aksje-' + st.k) return;
    box.innerHTML = sec('a-br', 'Brønnøysundregistrene', `<dl class="facts"><dt>Org.nr.</dt><dd><a href="#org-${h.nr}">${org(h.nr)}</a></dd><dt>Bransje</dt><dd>${esc(h.nar || '–')}</dd><dt>Kommune</dt><dd>${esc(h.kommune || '–')}</dd><dt>Ansatte</dt><dd>${h.ans > 0 ? nf(h.ans) : 'ikke registrert'}</dd></dl>
      ${roles.length ? `<h3>Styre og ledelse</h3><ul class="feed">${roles.map(p => `<li><div class="grow">${insiders.has(slug(p.navn)) ? `<a href="#person-${slug(p.navn)}">${esc(p.navn)}</a>` : esc(p.navn)}<div class="meta">${esc(p.rolle)}</div></div></li>`).join('')}</ul>` : ''}<p class="meta">Slått opp live i Enhetsregisteret.</p>`);
  } catch { if (location.hash.slice(1) === 'aksje-' + st.k) box.innerHTML = sec('a-br', 'Brønnøysundregistrene', '<p class="meta">Fant ikke selskapet entydig i Enhetsregisteret.</p>'); }
}
function renderOwner(o) {
  const list = [...o.list].sort((a, b) => b.d.localeCompare(a.d)), latest = [...new Map(list.map(f => [f.sel, f])).values()];
  $('v-owner').innerHTML = `<a class="back" href="#storeeiere">← Store eiere</a>
  <div class="kicker">Eier som har flagget på Oslo Børs</div><h1>${esc(o.navn)}</h1>${ACTS}
  <div class="kpis"><div><b>${latest.length}</b><span>selskaper</span></div><div><b>${list.length}</b><span>flaggemeldinger, 90 dager</span></div><div><b>${list.filter(f => f.retning === 'opp').length} / ${list.filter(f => f.retning === 'ned').length}</b><span>økte / reduserte</span></div></div>
  ${sec('o-sel', 'Eierandeler', `<div class="tw"><table><thead><tr><th>Selskap</th><th class="n">Siste andel</th><th>Endring</th><th class="n">Dato</th></tr></thead><tbody>${latest.map(f => { const st = stocks.get(slug(f.tick || f.sel)); return `<tr${st ? ` data-go="aksje-${st.k}"` : ''}><td>${st ? `<a href="#aksje-${st.k}">${esc(f.sel)}</a>` : esc(f.sel)}</td><td class="n"><b>${pct(f.pst)}</b></td><td>${arrow(f.retning) || '–'}</td><td class="n">${sdate(f.d)}</td></tr>`; }).join('')}</tbody></table></div>`)}
  ${sec('o-all', 'Alle meldinger', `<ul class="feed">${list.map(f => `<li><div class="grow">${esc(f.tekst || f.tittel)} <a href="${url(f.u)}" rel="noopener">Les meldingen</a><div class="meta">${esc(f.sel)} · ${sdate(f.d)}</div></div></li>`).join('')}</ul><p class="meta">Store banker som Goldman Sachs og J.P. Morgan flagger ofte fordi de holder aksjer for kunder eller i forbindelse med utlån, ikke nødvendigvis som langsiktige eiere.</p>`)}`;
  document.title = `${o.navn} – Maktkartet`;
}

/** Hvem som handlet i en innsidemelding. Handlet et nærstående selskap, står selskapet først. Kan navnet ikke leses sikkert, sier vi det. */
const hvemHandlet = (x, tom = 'Navn ikke lest ut') => x.navn ? (x.naer ? `En nærstående til ${insiderLink(x.navn)}` : x.via ? `${esc(x.via)} (nærstående til ${insiderLink(x.navn)})` : insiderLink(x.navn)) : x.k === 'A' ? 'Selskapets eget program' : x.flere ? 'Flere innsidere' : tom;
const insiderLink = n => n && insiders.has(slug(n)) ? `<a href="#person-${slug(n)}">${esc(n)}</a>` : esc(n || '–');

/* ---------- oversikt (forsiden) ---------- */
const cut = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + ' …' : t; };
const qUrl = q => `https://www.stortinget.no/no/Saker-og-publikasjoner/Sporsmal/${q.t === 'I' ? 'Interpellasjoner/Interpellasjon/' : 'Skriftlige-sporsmal-og-svar/Skriftlig-sporsmal/'}?qnid=${encodeURIComponent(q.id)}`;
// Forsiden: dato, ingress, siste hendelser fra alle registrene, innganger til hver del og et utsnitt av kartet.
const DAY = 864e5;
const isoDay = d => String(d || '').slice(0, 10);
/** «i dag», «i går», «for 3 dager siden» eller dato. */
const rel = d => { if (!d) return ''; const t = Date.parse(isoDay(d)); if (!Number.isFinite(t)) return ''; const n = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - t) / DAY); return n <= 0 ? 'i dag' : n === 1 ? 'i går' : n < 7 ? `for ${n} dager siden` : date(d); };
/** Alle hendelser fra registrene i én tidslinje: aksjehandler, innsidehandel, flagging, svingdøra, spørsmål, faktasjekker og nye koblinger. */
let EVENTS = null;
function events() {
  if (EVENTS) return EVENTS;
  const out = [], add = (d, s, type, html, meta, extra = {}) => d && out.push({ d: isoDay(d), s, type, html, meta, ...extra });
  const who = t => t.r.h ? `<a href="#rep-${t.r.h}">${esc(t.r.navn)}</a>` : t.pep && govById[t.pep] ? `<a href="#statsrad-${hid(t.pep)}">${esc(t.r.navn)}</a>` : esc(t.r.navn);
  for (const t of trades) add(t.d, 'pe', 'Politiker handlet aksjer', `${who(t)} ${t.k === 'K' ? 'kjøpte' : t.k === 'S' ? 'solgte' : 'handlet'} ${t.ant ? nf(t.ant) + ' ' : ''}aksjer i ${stockLink(t.sel)}`, `${t.ver ? kr(t.ver) + ' kr · ' : ''}${esc(pname(t.r.parti))}`, { w: 3, ver: t.ver, parti: t.r.parti });
  for (const x of D.innside || []) if ((x.k === 'K' || x.k === 'S') && (x.ver >= 5e6 || x.pol)) add(x.d, 'ei', 'Innsidehandel', `${hvemHandlet(x, 'En innsider')}${x.rolle && !x.via ? ` (${esc(x.rolle.toLowerCase())})` : ''} ${x.k === 'K' ? 'kjøpte' : 'solgte'} aksjer i ${stockLink(x.sel)}`, `${moneyKr(x)} · <a href="${url(x.u)}" rel="noopener">børsmeldingen</a>`, { w: x.pol ? 3 : x.ver >= 5e7 ? 2 : 1, ver: x.ver });
  for (const f of D.flagging || []) if (f.eier && f.pst != null) add(f.d, 'ei', 'Stor eier', `${ownerLink(f.eier)} ${f.retning === 'opp' ? 'økte til' : f.retning === 'ned' ? 'gikk ned til' : 'eier nå'} ${pct(f.pst)} av ${stockLink(f.sel)}`, `<a href="${url(f.u)}" rel="noopener">Flaggemelding</a>`, { w: 1 });
  for (const v of ST().karantene?.vedtak || []) if (v.til && !v.merknad) add(v.d, 'rg', 'Svingdøra', `${refLink(v.ref, v.navn)} går til ${esc(v.til)}`, `${[v.karantene && `${v.karantene} mnd. karantene`, v.saksforbud && `${v.saksforbud} mnd. saksforbud`].filter(Boolean).join(' og ') || 'Ingen karantene'}${v.fra ? ' · fra ' + esc(v.fra) : ''}`, { w: 3 });
  for (const r of reps) if (r.siste?.d) add(r.siste.d, 'st', 'Spørsmål til regjeringen', `<a href="${url(qUrl(r.siste))}" rel="noopener">${esc(cut(r.siste.tit, 130))}</a>`, `<a href="#rep-${r.h}">${esc(r.navn)}</a> · ${esc(pname(r.parti))}`, { w: 1 });
  for (const x of D.faktasjekk?.sjekker || []) if (x.d) add(x.d, 'fa', 'Faktasjekk', `<a href="${url(x.u)}" rel="noopener">${esc(x.t)}</a>`, `Faktisk.no${(x.p || []).length ? ' · ' + x.p.map(esc).join(', ') : ''}`, { w: 2 });
  for (const e of D.endringer || []) if (e.type === 'org' && /^#org-\d{9}$/.test(e.lenke || '')) add(e.d, 'ny', 'Ny kobling', `<a href="${e.lenke}">${esc(e.tekst)}</a>`, 'Fra interesseregisteret og Brønnøysund', { w: 3 });
  out.sort((a, b) => b.d.localeCompare(a.d) || b.w - a.w);
  return (EVENTS = out);
}
const evItem = e => `<li data-s="${e.s}"><span class="et">${esc(e.type)}<time datetime="${e.d}">${rel(e.d)}</time></span><p>${e.html}</p><span class="meta">${e.meta}</span></li>`;
/** Forsiden viser et utvalg: de viktigste hendelsene, høyst to av samme slag. */
function frontEvents(n = 6) {
  const per = {}, pick = [];
  const list = events().filter(e => e.w >= 2).slice(0, 80);
  for (const e of list) { if ((per[e.type] = (per[e.type] || 0) + 1) > 2) continue; pick.push(e); if (pick.length >= n) break; }
  return pick.sort((a, b) => b.d.localeCompare(a.d));
}
/* ---------- forsidens blikkfang: alle setene i salen, og hvem som har oppgitt aksjer ---------- */
function homeSal() {
  const box = $('homeSal'); if (!box || !reps?.length) return;
  const n = reps.length, own = new Set(holdings.filter(x => x.gruppe === 'Stortinget' && x.eier).map(x => x.h));
  const rows = 8, r0 = 112, r1 = 258, cx = 360, cy = 300, seats = [];
  const rad = [...Array(rows)].map((_, i) => r0 + (r1 - r0) * i / (rows - 1)), tot = rad.reduce((a, b) => a + b, 0);
  const cnt = rad.map(r => Math.round(n * r / tot)); cnt[rows - 1] += n - cnt.reduce((a, b) => a + b, 0);
  rad.forEach((r, i) => { for (let j = 0; j < cnt[i]; j++) { const a = Math.PI - Math.PI * j / Math.max(1, cnt[i] - 1); seats.push({ x: cx + r * Math.cos(a), y: cy - r * Math.sin(a), a, i }); } });
  seats.sort((p, q) => q.a - p.a || p.i - q.i);
  const order = [...new Set([...ORDER, ...reps.map(r => r.parti)])];
  const seated = [...reps].sort((a, b) => order.indexOf(a.parti) - order.indexOf(b.parti) || a.navn.localeCompare(b.navn, 'nb'));
  // Pilen peker på et markert sete i ytterste rad, til høyre for midten
  const target = seated.map((r, i) => ({ r, s: seats[i] })).filter(x => own.has(x.r.h) && x.s.i === rows - 1 && x.s.x > cx + 60 && x.s.y < cy - 120).sort((a, b) => a.s.y - b.s.y)[0];
  const dots = seated.map((r, i) => { const s = seats[i], on = own.has(r.h);
    return `<a href="#rep-${r.h}" aria-label="${esc(r.navn)}, ${esc(pname(r.parti))}${on ? ', har oppgitt aksjer' : ''}"><circle data-h="${r.h}" class="${on ? 'own' : ''}" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${on ? 8 : 6.6}"/></a>`; }).join('');
  const t = target?.s;
  const arrow = t ? `<path class="h0arr" d="M ${t.x + 122} ${t.y - 44} C ${t.x + 92} ${t.y - 50}, ${t.x + 40} ${t.y - 42}, ${(t.x + 13).toFixed(1)} ${(t.y - 9).toFixed(1)}"/><path class="h0arr" d="M ${(t.x + 13).toFixed(1)} ${(t.y - 9).toFixed(1)} l 3 -13 M ${(t.x + 13).toFixed(1)} ${(t.y - 9).toFixed(1)} l 13 -2"/>` : '';
  box.setAttribute('aria-label', `Stortingssalen: ${own.size} av ${n} representanter har oppgitt aksjer eller eierandeler i interesseregisteret.`);
  box.innerHTML = `<svg viewBox="86 0 634 316" role="presentation">${dots}
    <text class="h0n" x="${cx}" y="${cy - 14}" text-anchor="middle">${n}</text><text class="h0s" x="${cx}" y="${cy + 10}" text-anchor="middle">seter</text>
    <g aria-hidden="true">${arrow}<text class="h0note" text-anchor="end" x="712" y="${t ? t.y - 58 : 70}"><tspan x="712" dy="-1.05em">${nf(own.size)} av ${nf(n)} har</tspan><tspan x="712" dy="1.05em">oppgitt aksjer</tspan></text></g></svg>
  <figcaption>De gule setene er representanter som har oppgitt aksjer eller eierandeler i Stortingets interesseregister. Velg et sete for å se hvem det er.</figcaption>`;
  box.hidden = false;
  if (!box.dataset.w) { box.dataset.w = 1;
    box.addEventListener('pointerover', e => { const c = e.target.closest('circle[data-h]'); if (!c || e.pointerType === 'touch') return; for (const x of box.querySelectorAll('circle.cur')) x.classList.remove('cur'); c.classList.add('cur'); peekFloat('#rep-' + c.dataset.h, c); });
    box.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { for (const x of box.querySelectorAll('circle.cur')) x.classList.remove('cur'); peekHide(); } });
    box.addEventListener('focusin', e => { const c = e.target.closest('a')?.querySelector('circle[data-h]'); if (c && lastPtr !== 'touch') peekFloat('#rep-' + c.dataset.h, c); });
    box.addEventListener('focusout', () => peekHide());
  }
}

function homeView() {
  const L = D.innside || [], listed = [...stocks.values()].filter(s => s.notert), PFd = PF();
  const now = new Date();
{ const h = D.hentet ? new Date(D.hentet) : null, o = { timeZone: 'Europe/Oslo' }, dag = x => x.toLocaleDateString('nb-NO', { ...o, day: 'numeric', month: 'long' }), kl = h && h.toLocaleTimeString('nb-NO', { ...o, hour: '2-digit', minute: '2-digit' }); $('homeDate').textContent = `${now.toLocaleDateString('nb-NO', { ...o, weekday: 'long', day: 'numeric', month: 'long' })}.${h ? ` Oppdatert ${dag(h) === dag(now) ? '' : dag(h) + ' '}kl. ${kl}.` : ''}`; }
  $('homeLede').textContent = 'Maktkartet samler det offentlige registre sier om politikere, dommere, næringslivsledere og statens penger, og viser hvordan det henger sammen. Alt lenker til kilden.';
  safe(homeSal);
  const pm = [...govs].sort((a, b) => govRank(a.tittel) - govRank(b.tittel))[0], topSt = [...stocks.values()].sort((a, b) => b.ins.length + b.pol.length * 5 - a.ins.length - a.pol.length * 5)[0];
  $('homeTry').innerHTML = `Prøv ${orList([pm && [`#statsrad-${hid(pm.id)}`, pm.navn], topSt && [`#aksje-${topSt.k}`, topSt.navn.replace(/\s+(ASA|AS)$/, '')], ['#statsbudsjettet', 'statsbudsjettet'], ['#kart', 'kartet over koblinger']].filter(Boolean).map(([h, l]) => `<a href="${hashLink(h)}">${esc(l)}</a>`))}.`;
  $('homeEv').innerHTML = safe(() => frontEvents(8).map(evItem).join('')) || '<li class="empty">Ingen hendelser ennå.</li>';
  // Alt på nettstedet i fire bolker: temaet, og emnene som ligger under det
  $('homeTiles').innerHTML = OMR.map(t => t.id === 'pro' ? `<section class="pro"><h3><a href="#pro">Pro<span class="tl">Anbud før de lyses ut, sjefer som kjøper egne aksjer, og hvem du bør snakke med. Ditt eget analysebyrå.</span></a></h3><p>Anbud før de lyses ut, sjefer som kjøper egne aksjer, og hvem du bør snakke med. Ditt eget analysebyrå.</p></section>` : `<section><h3><a href="#${t.id}">${esc(t.navn)}<span class="tl">${esc(t.lede)}</span></a></h3><ul>${t.emner.map(e => `<li><a href="${emneHref(e)}">${esc(e[0])}</a></li>`).join('')}</ul></section>`).join('');
  safe(homeMap);
}
/** Siste hendelser: hele tidslinjen med filter. */
function nyttView() {
  const v = $('v-nytt'), E = safe(events, []);
  if (!$('nyF')) {
    const types = [...new Set(E.map(e => e.type))];
    v.innerHTML = `<h1>Siste hendelser</h1><p class="lede">Alt nytt fra registrene Maktkartet følger, samlet i én tidslinje: aksjehandler, innsidehandel, store eiere, svingdøra, spørsmål til regjeringen og faktasjekker.</p>
    <div class="row"><select id="nyF" aria-label="Type"><option value="">Det viktigste</option><option value="*">Alt (${E.length})</option>${types.map(t => `<option>${esc(t)}</option>`).join('')}</select><select id="nyP" aria-label="Periode"><option value="7">Siste 7 dager</option><option value="30" selected>Siste 30 dager</option><option value="90">Siste 90 dager</option><option value="">Alt</option></select></div>
    <p class="meta" id="nyK"></p><ul class="ev" id="nyL"></ul>
    <p class="meta">Følg med uten konto: <a href="feed.xml">abonner på hendelsene med RSS</a>. Lenkene går til siden hos oss eller til kilden.</p>`;
    ['nyF', 'nyP'].forEach(id => $(id).addEventListener('input', nyttView));
  }
  // Er det stille den siste måneden, vises heller de siste tre enn en tom side
  if (!nyttView.ok) { nyttView.ok = 1; const fra = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10); if (!E.some(e => e.w >= 2 && e.d >= fra)) $('nyP').value = '90'; }
  const f = $('nyF').value, p = $('nyP').value, from = p ? new Date(Date.now() - p * DAY).toISOString().slice(0, 10) : '';
  const L = E.filter(e => (f === '*' || (!f ? e.w >= 2 : e.type === f)) && (!from || e.d >= from));
  $('nyK').textContent = `${nf(L.length)} hendelser`;
  $('nyL').innerHTML = L.slice(0, 300).map(evItem).join('') + (L.length > 300 ? `<li class="meta">Viser de 300 nyeste. Velg en type for å se flere.</li>` : '') || '<li class="empty">Ingen hendelser i perioden.</li>';
}
// Stortinget › Spørsmål: nyeste spørsmål fra hver representant, og hvem som spør mest.
function questionsView() {
  const qs = reps.filter(r => r.siste?.d).sort((a, b) => b.siste.d.localeCompare(a.siste.d));
  const top = [...reps].filter(r => r.q).sort((a, b) => b.q - a.q).slice(0, 10), max = top[0]?.q || 1;
  $('v-questions').innerHTML = `<h1>Spørsmål til regjeringen</h1><p class="lede">Representantene kan stille skriftlige spørsmål til statsrådene, som må svare. Her er det nyeste spørsmålet fra hver representant, og hvem som spør mest.</p>
  <div class="cols2"><section class="block"><div class="bh"><h2>Nyeste spørsmål</h2></div><ul class="feed">${qs.slice(0, 40).map(r => `<li>${avatar(['rep:' + r.id], r.navn, r.parti)}<div class="grow"><a href="${url(qUrl(r.siste))}" rel="noopener">${esc(r.siste.tit)}</a><div class="meta"><a href="#rep-${r.h}">${esc(r.navn)}</a> · ${esc(r.parti)} · ${date(r.siste.d)}</div></div></li>`).join('')}</ul></section>
  <section class="block"><div class="bh"><h2>Flest spørsmål denne perioden</h2></div><ul class="feed">${top.map(r => `<li>${avatar(['rep:' + r.id], r.navn, r.parti)}<div class="grow"><a href="#rep-${r.h}">${esc(r.navn)}</a><div class="dubar"><i style="width:${(100 * r.q / max).toFixed(0)}%;background:${col(r.parti)}"></i></div></div><b class="n">${nf(r.q)}</b></li>`).join('')}</ul></section></div>`;
}
/** Profilnøkler for en partileder: representant, statsråd eller egen partileder-profil. */
function leaderKeys(p) {
  const n = String(P?.partier[p]?.leder || '').replace(/\s*\(.*$/, '').trim().toLowerCase();
  const r = reps.find(x => x.navn.toLowerCase() === n), g = govs.find(x => x.navn.toLowerCase() === n);
  return [r && 'rep:' + r.id, g && 'gov:' + g.id, 'leder:' + p].filter(Boolean);
}

/* ---------- partier ---------- */
const pname = p => D.parti[p] || p;
const short = p => p === 'A' ? 'Ap' : p;
function partyOrder() { return Object.keys(P.partier).sort((a, b) => reps.filter(r => r.parti === b).length - reps.filter(r => r.parti === a).length || (P.maling?.snitt[b] || 0) - (P.maling?.snitt[a] || 0)); }
const newsList = list => `<ul class="news">${list.map(n => `<li><a href="${url(n.url)}" rel="noopener">${esc(n.tittel)}</a><div class="meta">${esc(n.kilde)} · ${date(n.dato)}</div></li>`).join('')}</ul>`;
function partiesView() {
  if (!P) { $('v-parties').innerHTML = '<h1>Partiene</h1><p class="empty">Partiinnhold mangler.</p>'; return; }
  $('partiesLede').textContent = `De ${Object.keys(P.partier).length} partiene på Stortinget: hva de vil, hva tilhengere og kritikere sier, og siste nytt. Oppdatert ${date(P.oppdatert, true)}.`;
  const fresh = P.naa && (Date.parse(D.hentet) - Date.parse(P.oppdatert)) / 864e5 <= 7, A = P.naaAuto;
  $('now').innerHTML = (fresh ? `<h3>Akkurat nå: ${esc(P.naa.tittel)}</h3><p>${esc(P.naa.tekst)}</p><div class="meta">Kilder: ${P.naa.kilder.map(k => `<a href="${url(k.url)}" rel="noopener">${esc(k.kilde)}</a>`).join(', ')}</div>` : '')
    + (A && (A.nyheter.length || A.vedtak.length) ? `<h3>${fresh ? 'Siste døgn' : 'Akkurat nå'}</h3>${A.nyheter.length ? `<ul class="news">${A.nyheter.map(n => `<li><a href="${url(n.url)}" rel="noopener">${esc(n.tittel)}</a><div class="meta">${esc(n.kilde)} · ${date(n.dato)} · ${n.ps.map(x => `${dot(x)}${esc(short(x))}`).join(' ')}</div></li>`).join('')}</ul>` : ''}${A.vedtak.length ? `<p class="meta"><b>Sist behandlet i Stortinget:</b> ${A.vedtak.map(v => `<a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(v.sak)}" rel="noopener">${esc(v.tittel)}</a> (${sdate(v.d)})`).join(' · ')}</p>` : ''}<p class="meta">Hentes automatisk hver natt.</p>` : '');
  const U = P.maling?.utvikling || [];
  $('trendTitle').hidden = !U.length;
  $('trendTable').innerHTML = U.length ? `<thead><tr><th></th>${U.map(r => `<th>${esc(r.label)}</th>`).join('')}</tr></thead><tbody>${partyOrder().map(p => `<tr><th style="text-align:left">${dot(p)}${esc(short(p))}</th>${U.map((r, i) => { const v = r.snitt[p], pv = i ? U[i - 1].snitt[p] : v, d = v - pv; return `<td title="${d > 0 ? '+' : ''}${d.toFixed(1)}">${v != null ? num(v).toFixed(1).replace('.', ',') : '–'}${i && Math.abs(d) >= 1 ? (d > 0 ? ' ▲' : ' ▼') : ''}</td>`; }).join('')}</tr>`).join('')}</tbody>` : '';
  const order = partyOrder(), tot = reps.length;
  safe(() => { const gp = new Set(govs.map(g => g.parti)), seats = reps.filter(r => gp.has(r.parti)).length, top = P.maling ? [...order].sort((a, b) => (P.maling.snitt[b] || 0) - (P.maling.snitt[a] || 0))[0] : null, F = PF(), last = F?.aar?.at(-1), sum = F ? Object.values(F.partier).reduce((a, p) => a + (p.aar[last]?.sum || 0), 0) : 0;
    $('paKort').innerHTML = kort([
      gp.size ? `${andList([...gp].map(p => esc(pname(p))))} sitter i regjering, med ${seats} av ${tot} mandater. Resten av partiene er i opposisjon.` : '',
      top ? `Størst på målingene nå er ${esc(pname(top))} med ${P.maling.snitt[top].toFixed(1).replace('.', ',')} %.` : '',
      sum ? `Partiene fikk ${kr(sum)} kr i bidrag fra selskaper, organisasjoner og privatpersoner i ${last}. Se <a href="#partipenger">hvem som gir</a>.` : '',
    ]); });
  $('pollTable').tBodies[0].innerHTML = order.map(p => {
    const seats = reps.filter(r => r.parti === p).length, sp = 100 * seats / tot, poll = P.maling?.snitt[p];
    return `<tr data-go="parti-${p}"><td><a href="#parti-${p}">${dot(p)}${esc(pname(p))}</a></td><td class="n">${seats}</td><td class="n">${poll != null ? poll.toFixed(1).replace('.', ',') + ' %' : '–'}</td><td class="hide-s"><div class="pbar" title="Andel mandater ${sp.toFixed(1)} %, målinger ${poll ?? '–'} %"><s style="width:${Math.min(100, sp * 2.5)}%;background:${col(p)}"></s><i style="width:${Math.min(100, (poll || 0) * 2.5)}%;background:${col(p)};height:4px;top:3px"></i></div></td></tr>`;
  }).join('');
  $('pollSrc').innerHTML = P.maling ? `Målinger: <a href="${url(P.maling.url)}" rel="noopener">${esc(P.maling.kilde)}</a>. I stolpen er lys farge andel mandater i dag, tynn strek er snitt på målingene.` : '';
  $('pgrid').innerHTML = order.map(p => { const x = P.partier[p]; return `<a class="pcard" style="--pc:${col(p)}" href="#parti-${p}"><div class="who">${avatar(leaderKeys(p), x.leder, p)}<div><b>${esc(pname(p))}</b><div class="meta">${esc(x.leder)} · ${esc(x.rolle)}</div></div></div><ul>${x.saker.map(s => `<li>${esc(s.tittel)}</li>`).join('')}</ul></a>`; }).join('');
}
function leaderCard(p) {
  const x = P.partier[p], keys = leaderKeys(p), pr = prof(keys), r = keys[0]?.startsWith('rep:') && byId[keys[0].slice(4)], g = keys.find(k => k.startsWith('gov:'));
  const href = g ? `#statsrad-${hid(g.slice(4))}` : r ? `#rep-${r.h}` : '';
  return `${avatar(keys, x.leder, p, 'm')}<div><div class="kicker">Partileder</div><b>${href ? `<a href="${hashLink(href)}">${esc(x.leder)}</a>` : esc(x.leder)}</b>${pr.wiki ? `<p>${esc(pr.wiki.tekst)}</p><div class="meta">${wikiSrc(pr.wiki)}</div>` : ''}${credit(pr)}</div>`;
}
function partyVotes(p) {
  if (!S()) return '';
  const vs = S().voteringer.filter(v => v.pos[p]).slice(0, 12);
  const won = S().voteringer.filter(v => v.pos[p] === 'F' && v.vedtatt || v.pos[p] === 'M' && !v.vedtatt).length, n = S().voteringer.filter(v => v.pos[p] === 'F' || v.pos[p] === 'M').length;
  const most = PORDER().filter(q => q !== p && S().enighet[p]?.[q] != null).sort((a, b) => S().enighet[p][b] - S().enighet[p][a]);
  return `<h2 id="p-stem">Slik stemmer partiet</h2><p>På vinnende side i ${n ? Math.round(100 * won / n) : 0} % av de ${n} siste voteringene.${most.length >= 2 ? ` Stemmer oftest likt med ${most.slice(0, 2).map(q => `${esc(pname(q))} (${num(S().enighet[p][q])} %)`).join(' og ')}, sjeldnest med ${esc(pname(most.at(-1)))} (${num(S().enighet[p][most.at(-1)])} %).` : ''}</p>
  ${(() => { const rowf = v => `<tr><td class="n">${sdate(v.d)}</td><td>${esc(v.tittel)}<div class="meta">${esc(temaTxt(v.tema))}</div>${flereSaker(v)}</td><td>${stemteTxt(v.pos[p])}</td><td class="${v.vedtatt ? 'k' : 's'}">${v.vedtatt ? 'Vedtatt' : 'Forkastet'}</td></tr>`; const tbl = l => `<div class="tw"><table><thead><tr><th>Dato</th><th>Sak</th><th>Stemte</th><th>Utfall</th></tr></thead><tbody>${l.map(rowf).join('')}</tbody></table></div>`; return tbl(vs.slice(0, 6)) + (vs.length > 6 ? `<details class="more"><summary>Vis ${vs.length - 6} til</summary>${tbl(vs.slice(6))}</details>` : ''); })()}<p class="meta"><a href="#voteringer">Alle voteringer</a></p>`;
}
function partyPromises(p) {
  const L = D.lofter; if (!L) return '';
  const own = L.regjering.parti === p ? `<h2 id="p-lofter">Løfter fra valget 2025</h2>${L.regjering.lofter.map(x => `<div class="prom"><h3>${stPill(x.status)} ${esc(x.lofte)}</h3><p>${esc(x.hva)}</p><div class="meta">${srcLinks(x.kilder)}</div></div>`).join('')}` : '';
  const gj = L.gjennomslag.partier[p] ? `<h2 id="p-gj">Gjennomslag</h2><ul>${L.gjennomslag.partier[p].map(g => `<li>${g.tap ? '✗ ' : '✓ '}<a href="${url(g.u)}" rel="noopener">${esc(g.sak)}</a></li>`).join('')}</ul>` : '';
  const fk = (D.faktasjekk?.sjekker || []).filter(x => (x.p || []).includes(p));
  const fl = fk.map(x => ({ tittel: x.t, url: x.u, kilde: 'Faktisk.no', dato: x.d }));
  return own + gj + (fk.length ? `<h2 id="p-fakta">Faktasjekker</h2>${newsList(fl.slice(0, 5))}${fl.length > 5 ? `<details class="more"><summary>Vis alle ${fl.length}</summary>${newsList(fl.slice(5))}</details>` : ''}` : '');
}
function renderParty(p) {
  const x = P.partier[p], mine = reps.filter(r => r.parti === p);
  const q = mine.reduce((a, r) => a + r.q, 0), tr = trades.filter(t => t.r.parti === p).length, co = new Set(mine.flatMap(r => r.cos.map(c => c.nr))).size;
  const auto = (P.auto?.[p] || []).filter(n => !x.nyheter.some(m => m.url === n.url));
  $('v-party').innerHTML = `<a class="back" href="#partier">← Alle partier</a>
  <div class="head"><div class="badge" style="background:${col(p)};color:${inkOn(col(p))}">${esc(short(p))}</div><div><h1>${esc(pname(p))}</h1><div class="meta">${esc(x.rolle)}</div></div>${followBtn('parti', p)}</div>${ACTS}
  <p>${esc(x.om)}</p>
  <div class="leader">${leaderCard(p)}</div>
  <div class="kpis"><div><b>${mine.length}</b><span>mandater</span></div><div><b>${P.maling?.snitt[p] != null ? P.maling.snitt[p].toFixed(1).replace('.', ',') + ' %' : '–'}</b><span>snitt på målinger</span></div><div><b>${nf(q)}</b><span>spørsmål til regjeringen</span></div><div><b>${tr}</b><span>aksjehandler, ${co} selskaper</span></div></div>
  ${toc([['p-saker', 'Saker'], S() && ['p-stem', 'Stemmegivning'], D.lofter?.regjering?.parti === p && ['p-lofter', 'Løfter'], PF()?.partier?.[p] && ['p-penger', 'Penger'], D.lofter?.gjennomslag?.partier?.[p] && ['p-gj', 'Gjennomslag'], (D.faktasjekk?.sjekker || []).some(x => (x.p || []).includes(p)) && ['p-fakta', 'Faktasjekker'], ['p-nyheter', 'Nyheter'], ['p-reps', `Representanter (${mine.length})`]])}
  <h2 id="p-saker">Partiets saker, veid</h2><p class="meta">${esc(P.metode)}</p>
  ${x.saker.map(s => `<div class="sak"><h3>${esc(s.tittel)}</h3><p>${esc(s.standpunkt)}</p><div class="weigh"><div><h4>Tilhengere sier</h4><ul>${s.for.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div><div><h4>Kritikere sier</h4><ul>${s.mot.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div><div class="meta" style="margin-top:8px"><a href="${url(s.kilde)}" rel="noopener">Kilde</a></div></div>`).join('')}
  ${partyVotes(p)}
  ${partyPromises(p)}
  ${partyMoney(p)}
  ${safe(() => partiStyre(p))}
  <h2 id="p-nyheter">Nyheter</h2>${newsList(x.nyheter)}
  ${auto.length ? `<h3>Siste fra nyhetsstrømmen</h3>${newsList(auto)}<p class="meta">Hentet automatisk hver natt. Bare overskrift og lenke vises.</p>` : ''}
  <h2 id="p-reps">Representantene</h2><div class="tw"><table class="list"><thead><tr><th>Representant</th><th class="n">Spørsmål</th><th class="n">Selskaper</th><th class="n">Handler</th></tr></thead><tbody>${[...mine].sort((a, b) => b.q - a.q).map(r => `<tr data-go="rep-${r.h}"><td><div class="who">${avatar(['rep:' + r.id], r.navn, r.parti)}<div><a href="#rep-${r.h}">${esc(r.navn)}</a><div class="meta">${esc(r.fylke)}</div></div></div></td><td class="n">${num(r.q)}</td><td class="n">${r.cos.length}</td><td class="n">${r.trades.length}</td></tr>`).join('')}</tbody></table></div>`;
  safe(() => partiSeksjoner($('v-party'), x));
  document.title = pname(p) + ' – Maktkartet';
}
/** Gjør overskriftene på partisiden til seksjoner som kan åpnes, samlet i tre grupper. */
const PSEK = [['Hva partiet vil og gjør', ['p-saker', 'p-stem', 'p-lofter', 'p-gj', 'p-fakta']], ['Folk og penger', ['p-reps', 'p-styre', 'p-penger']], ['I nyhetene', ['p-nyheter']]];
function partiSeksjoner(v, x) {
  const B = new Map();
  for (const h of [...v.querySelectorAll(':scope > h2[id]')]) {
    const b = document.createElement('section'), bh = document.createElement('div'); b.className = 'block'; bh.className = 'bh'; b.id = h.id; h.removeAttribute('id');
    let n = h.nextSibling; h.before(b); bh.append(h); b.append(bh); while (n && n.nodeName !== 'H2') { const m = n.nextSibling; b.append(n); n = m; }
    B.set(b.id, b);
  }
  const sum = { 'p-saker': pl(x.saker.length, 'sak', 'saker'), 'p-lofter': B.has('p-lofter') ? pl(B.get('p-lofter').querySelectorAll('.prom').length, 'løfte', 'løfter') : '', 'p-stem': S()?.antall ? pl(S().antall, 'votering', 'voteringer') : '', 'p-penger': (y => y ? money2(y.sum) + ' i ' + PF().aar.at(-1) : '')(PF()?.partier?.[Object.keys(P.partier).find(k => P.partier[k] === x)]?.aar?.[PF().aar.at(-1)]), 'p-reps': pl(reps.filter(r => pname(r.parti) === v.querySelector('h1').textContent).length, 'representant', 'representanter') };
  for (const [t, ids] of PSEK) { const L = ids.map(i => B.get(i)).filter(Boolean); if (!L.length) continue; const g = document.createElement('section'); g.className = 'bgr'; g.innerHTML = `<h2 class="gh">${esc(t)}</h2>`; for (const b of L) { if (sum[b.id]) b.dataset.sum = sum[b.id]; g.append(b); B.delete(b.id); } v.append(g); }
}


/* ---------- voteringer ---------- */
const S = () => D.stemmer;
const posCell = (p, x) => `<span class="pos pos-${{ F: 'F', M: 'M', D: 'D' }[x] || '-'}" title="${esc(pname(p))}: ${x === 'F' ? 'for' : x === 'M' ? 'mot' : x === 'D' ? 'delt' : 'ikke med'}">${esc(short(p))}</span>`;
const STEMTE = { F: 'For', M: 'Mot', D: 'Delt' };
const stemteTxt = x => `<b class="${x === 'F' ? 'k' : x === 'M' ? 's' : ''}">${STEMTE[x] || 'Ikke med'}</b>`;
/** Stortingets korte tekst om hva det ble stemt over, skrevet så den kan forstås. */
function temaTxt(t) {
  const s = String(t || '').trim().replace(/\.$/, '');
  if (/^((komiteens |innstillingens )?tilråding(en)?|innstillingen)$/i.test(s)) return 'Forslaget fra komiteen';
  const m = s.match(/^(stor bokstav|romertall(?:ene|et)?)\s+([A-ZÆØÅ][A-ZÆØÅ, ]*(?:og [A-ZÆØÅ]+)?)$/i);
  if (!m) return String(t || '').replace(/\b([A-ZÆØÅ]{1,6})(?:, [A-ZÆØÅ]{1,6}){4,} og ([A-ZÆØÅ]{1,6})\b/g, '$1 til $2');
  const d = [...new Set(m[2].split(/,|\bog\b/).map(x => x.trim()).filter(Boolean))];
  return `Forslaget fra komiteen, ${d.length > 6 ? `${d.length} deler (${d[0]} til ${d.at(-1)})` : `del ${andList(d)}`}`;
}
const flereSaker = v => v.flere?.length ? `<details class="more vflere"><summary>Felles votering for ${v.flere.length + 1} saker</summary><ul>${v.flere.map(s => `<li><a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(s.sak)}" rel="noopener">${esc(s.tittel)}</a></li>`).join('')}</ul></details>` : '';
const PORDER = () => [...new Set([...ORDER, ...Object.keys(D.parti)])];
function votesView() {
  if (!S()) { $('v-votes').innerHTML = '<h1>Voteringer</h1><p class="empty">Voteringsdata mangler.</p>'; return; }
  $('votesLede').textContent = `Slik stemte partiene i de siste ${S().antall} personlige voteringene i Stortinget (${date(S().fra)} – ${date(S().til)}). Velg et parti for å se hvordan det stemte.`;
  const p = $('vp').value, f = $('vf').value;
  const list = S().voteringer.filter(v => (!p || v.pos[p]) && (f !== 'vedtatt' || v.vedtatt) && (f !== 'tapt' || !v.vedtatt) && (f !== 'tett' || Math.abs(v.for - v.mot) < 10));
  $('voteTable').tBodies[0].innerHTML = list.map(v => `<tr><td class="d">${sdate(v.d)}</td><td><a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(v.sak)}" rel="noopener">${esc(v.tittel)}</a><div class="meta">${esc(temaTxt(v.tema))}</div>${flereSaker(v)}${p ? `<div style="margin-top:4px">${posCell(p, v.pos[p])} stemte ${v.pos[p] === 'F' ? 'for' : v.pos[p] === 'M' ? 'mot' : 'delt'}</div>` : ''}</td><td><b class="${v.vedtatt ? 'k' : 's'}">${v.vedtatt ? 'Vedtatt' : 'Forkastet'}</b><div class="meta">${num(v.for)}–${num(v.mot)}</div></td><td class="hide-s">${PORDER().filter(x => v.pos[x]).map(x => posCell(x, v.pos[x])).join('')}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Ingen voteringer.</td></tr>';
}
function agreeView() {
  if (!S()) return;
  $("agreeLede").textContent = `Basert på ${S().enighetN || S().antall} voteringer fra ${date(S().fra)} til ${date(S().til)}. Tallet viser hvor ofte to partier stemte likt.`;
  const ps = PORDER().filter(p => S().enighet[p]);
  $('agreeTable').innerHTML = `<thead><tr><th></th>${ps.map(p => `<th>${dot(p)}${esc(short(p))}</th>`).join('')}</tr></thead><tbody>${ps.map(a => `<tr><th style="text-align:left">${dot(a)}${esc(short(a))}</th>${ps.map(b => { const v = S().enighet[a][b]; return `<td style="background:color-mix(in srgb,var(--bar) ${a === b ? 0 : Math.round(((v || 0) / 100) ** 2 * 62)}%,transparent)">${a === b ? '–' : v == null ? '–' : num(v)}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
}

/* ---------- løfter ---------- */
const STCLS = { 'Innfridd': 'ok', 'Delvis': 'part', 'Pågår': 'go', 'Bak skjema': 'late', 'Ikke innfridd': 'bad', 'Brutt': 'bad', 'Brutt og rettet': 'fix' };
const stPill = s => `<span class="st st-${STCLS[s] || 'go'}">${esc(s)}</span>`;
const srcLinks = ks => ks.map(k => `<a href="${url(k.u)}" rel="noopener">${esc(k.t)}</a>`).join(' · ');
let promStatus = '';
const promLatest = x => (x.siste?.length || x.voteringer?.length) ? `<details><summary>Siste om dette (oppdateres automatisk)</summary>${x.siste?.length ? newsList(x.siste) : ''}${x.voteringer?.length ? `<ul class="news">${x.voteringer.map(v => `<li>${esc(v.tittel)} – ${esc(temaTxt(v.tema))}<div class="meta">${sdate(v.d)} · <b class="${v.vedtatt ? 'k' : 's'}">${v.vedtatt ? 'Vedtatt' : 'Forkastet'}</b> ${num(v.for)}–${num(v.mot)}</div></li>`).join('')}</ul>` : ''}</details>` : '';
function promisesView() {
  const L = D.lofter; if (!L) { $('v-promises').innerHTML = '<h1>Løfter og resultater</h1><p class="empty">Mangler innhold.</p>'; return; }
  $('promLede').textContent = `${L.regjering.tittel}. ${L.metode}`;
  const sts = [...new Set(L.regjering.lofter.map(x => x.status))];
  $('promFilter').innerHTML = ['', ...sts].map(s => `<button class="filterbtn" data-st="${esc(s)}" aria-pressed="${s === promStatus}">${s ? esc(s) + ' (' + L.regjering.lofter.filter(x => x.status === s).length + ')' : 'Alle (' + L.regjering.lofter.length + ')'}</button>`).join('');
  $('promList').innerHTML = L.regjering.lofter.filter(x => !promStatus || x.status === promStatus).map(x => `<div class="prom"><h3>${stPill(x.status)} ${esc(x.lofte)}</h3><div class="meta">Lovet av: ${esc(x.lovet)}</div><p>${esc(x.hva)}</p><div class="meta">Kilder: ${srcLinks(x.kilder)}</div>${promLatest(x)}</div>`).join('');
  $('gjTitle').textContent = L.gjennomslag.tittel; $('gjText').textContent = L.gjennomslag.tekst;
  $('gjGrid').innerHTML = PORDER().filter(p => L.gjennomslag.partier[p]).map(p => `<div class="pcard" style="--pc:${col(p)}"><b><a href="#parti-${p}">${esc(pname(p))}</a></b><div class="meta">${esc(P?.partier[p]?.rolle || '')}</div><ul>${L.gjennomslag.partier[p].map(g => `<li>${g.tap ? '✗ ' : '✓ '}<a href="${url(g.u)}" rel="noopener">${esc(g.sak)}</a></li>`).join('')}</ul></div>`).join('');
}

/* ---------- kilder og metode ---------- */
// Hver kilde vises med hva den gir, hvor mye vi har fra den nå, hvor ofte den hentes og lenke. Tallene regnes ut fra dataene.
function omView() {
  const tid = d => d ? new Date(d).toLocaleString('nb-NO', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '–';
  const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
  const warn = w => esc(w.replace(/\(?(HTTP \d+ )?https?:\/\/\S+\)?/g, (m, h) => `(${h ? h.trim() + ', ' : ''}${host(m.replace(/^\(?(HTTP \d+ )?|\)$/g, ''))})`));
  const spm = reps.reduce((a, r) => a + num(r.q), 0), outlets = [...new Set(allNews().map(n => n.kilde))].sort((a, b) => a.localeCompare(b, 'nb'));
  const card = (navn, u, hva, mengde, ofte, lisens = '') => `<div class="src"><div class="src-h"><b>${esc(navn)}</b>${u ? `<a href="${url(u)}" rel="noopener">${esc(host(u))} ↗</a>` : ''}</div><p>${hva}</p><div class="src-m">${mengde ? `<span class="chip">${mengde}</span>` : ''}<span class="chip">${esc(ofte)}</span>${lisens ? `<span class="chip">${esc(lisens)}</span>` : ''}</div></div>`;
  const grp = (t, intro, cards) => `<section class="srcg"><h2>${t}</h2>${intro ? `<p class="meta">${intro}</p>` : ''}<div class="srcs">${cards.join('')}</div></section>`;
  $('v-om').innerHTML = `<div class="hero"><h1>Kilder og metode</h1><p class="lede">Alt på Maktkartet kommer fra offentlige kilder, og vi lenker alltid til originalen. Her ser du hvor hver opplysning kommer fra, hvor mye vi har hentet, og hvor ofte den oppdateres.</p></div>
  <div class="status"><span class="pulse" aria-hidden="true"></span><div><b>Sist oppdatert ${tid(D.hentet)}</b><div class="meta">Nettstedet bygges på nytt automatisk hver tredje time. Interesseregisteret er fra ${date(D.regDato, true)}.</div></div></div>
  ${D.kopier?.length ? `<details class="card"><summary><b>Kopier som oppdateres for hånd</b> <span class="meta">– ${D.kopier.filter(k => k.gammel).length ? `${D.kopier.filter(k => k.gammel).length} er for gamle` : 'alle er oppdatert'}</span></summary><p class="meta">Noen kilder stenger for automatiske oppdateringer eller finnes bare som PDF. Da bruker vi en kopi, og her ser du hvor gammel den er.</p><ul>${D.kopier.map(k => `<li><b>${esc(k.navn)}</b>: ${date(k.dato)}${k.gammel ? ' <span class="down">· for gammel</span>' : ''}<div class="meta">${esc(k.hvordan)}</div></li>`).join('')}</ul></details>` : ''}
  ${D.warnings?.length ? `<details class="card warnbox"><summary><b>${D.warnings.length} ${D.warnings.length === 1 ? 'merknad' : 'merknader'} fra siste oppdatering</b> <span class="meta">– det som ikke kunne hentes, vises fra forrige versjon</span></summary><ul>${D.warnings.map(w => `<li>${warn(w)}</li>`).join('')}</ul></details>` : ''}
  ${grp('Politikerne', '', [
    card('Stortingets åpne data', 'https://data.stortinget.no/', 'Representanter, partier, komiteer og alle spørsmål de stiller regjeringen.', `${nf(reps.length)} representanter · ${nf(spm)} spørsmål`, 'Hver tredje time', 'NLOD'),
    card('Stortingets interesseregister', D.regUrl || 'https://www.stortinget.no/no/Representanter-og-komiteer/Representantene/Okonomiske-interesser/', 'Verv, eierandeler, gaver, reiser og aksjehandler. Gjengitt ordrett slik Stortinget publiserer det.', `${nf(D.trades.length)} aksjehandler`, 'Ved hver ny utgave'),
    card('Regjeringens interesseregister', D.pep?.kilder?.regjering, 'Statsrådenes verv og eierandeler, fra regjeringsdelen av registeret.', `${nf(govs.length)} statsråder`, 'Ved hver ny utgave'),
    card('Register for statssekretærer og rådgivere', D.pep?.kilder?.statssek, 'Verv og økonomiske interesser for politisk ansatte i departementene.', `${nf(D.pep?.statssek?.length || 0)} personer`, D.pep?.kilder?.statssekDato ? 'Versjon ' + date(D.pep.kilder.statssekDato) : 'Ved hver ny utgave'),
    card('Stortingets biografier', 'https://data.stortinget.no/', 'Utdanning, yrke, verv i parti, kommune og organisasjoner, stortingsperioder, komiteer og perioder i regjering. Foreldre og fødested vises ikke.', `${nf(Object.keys(BIO || {}).length || reps.length)} biografier`, 'Hver uke', 'NLOD'),
    card('Godtgjøring', D.godtgjoring?.url, 'Hva representanter, statsråder og statsministeren får i året, slik Stortinget har vedtatt.', D.godtgjoring ? 'Fra ' + date(D.godtgjoring.fra) : '', 'Hvert år'),
    card('Sidegjøremålsregisteret for dommere', 'https://sidegjoremal.domstol.no/', 'Dommeres verv, investeringer i enkeltselskaper, offentlige utvalg og annet arbeid. Navn på private oppdragsgivere og dommerforsikringer vises ikke.', '', 'Hver dommer hver 14. dag'),
    D.paavInfo ? card('Stortingets høringer', 'https://data.stortinget.no/', 'Høringer, frister, møtedager og hvem som har gitt innspill. Bare organisasjoner vises med navn. Privatpersoner telles, men navnene lagres ikke.', `${nf(D.paavInfo.horinger)} høringer · ${nf(D.paavInfo.org)} organisasjoner`, 'Hver tredje time', 'NLOD') : '',
    card('Voteringer', 'https://www.stortinget.no/no/Saker-og-publikasjoner/Vedtak/Voteringer/', 'Hvordan hver representant stemte. «Hvem stemmer med hvem» og oppmøte regnes ut fra dette.', `${nf(S()?.antall || 0)} voteringer`, 'Hver tredje time', 'NLOD'),
  ])}
  ${grp('Selskaper og børs', 'Børsmeldinger tolkes automatisk. Tallene kan derfor ha feil, og hver handel lenker til den originale meldingen.', [
    card('Enhetsregisteret', 'https://data.brreg.no/enhetsregisteret/oppslag/enheter', 'Selskapsopplysninger og alle registrerte roller. Søk på selskaper hentes direkte fra Brønnøysund.', `${nf(D.cos.length)} selskaper med politikere`, 'Hver tredje time', 'NLOD'),
    card('Regnskapsregisteret', 'https://data.brreg.no/regnskapsregisteret/regnskap/', 'Driftsinntekter, resultat, egenkapital og eiendeler fra siste innsendte årsregnskap.', `${nf(Object.keys(D.regnskap || {}).length)} regnskap`, 'Hver uke', 'NLOD'),
    card('Oslo Børs: selskapene', 'https://newsweb.oslobors.no/', 'Hvilke aksjeselskaper som er notert, og selskapets egen beskrivelse fra halvårs- og årsrapportene.', `${nf([...stocks.values()].filter(s => s.notert).length)} selskaper`, 'Hver uke'),
    card('Wikidata', 'https://www.wikidata.org/', 'Nettsted, stiftelsesår og bransje for børsselskaper.', '', 'Hver uke', 'CC0'),
    card('Finanstilsynet: shortregisteret', 'https://ssr.finanstilsynet.no/', 'Hvem som shorter norske aksjer (posisjoner fra 0,5 %), med historikk for siste år.', `${nf(SHORT().filter(x => x.pst > 0).length)} aksjer shortes`, 'Hver sjette time'),
    card('Fiskeridirektoratet', 'https://www.fiskeridir.no/statistikk-tall-og-analyse/lisens-for-bruk-av-fiskeridirektoratets-data', 'Havbrukstillatelser med innehaver og kapasitet (akvakulturregisteret), og eiere av fartøy på 28 meter og mer (fartøyregisteret). Fartøy eid av privatpersoner tas ikke med.', `${nf(HAV()?.eiere?.length || 0)} havbruksselskaper · ${nf(FLT()?.n || 0)} fartøy`, 'Hver uke', 'NLOD'),
    D.stotteInfo || D.stotte ? card('Støtteregisteret', 'https://stotte.brreg.no/', 'Støtten stat, fylker og kommuner har gitt til bedrifter. Privatpersoner og enkeltpersonforetak tas ikke med.', `${nf((D.stotteInfo || D.stotte).n)} tildelinger`, 'Hver tredje dag', 'NLOD') : '',
    D.kontraktInfo || D.kontrakter ? card('TED (Tenders Electronic Daily)', 'https://ted.europa.eu/', 'Hvem som får de store offentlige kontraktene, fra EUs database for anskaffelser.', `${nf((D.kontraktInfo || D.kontrakter).n)} kunngjøringer`, 'To ganger i døgnet', '© Den europeiske union') : '',
    D.styring ? card('Enhetsregisteret: ledere og partistyrer', 'https://data.brreg.no/enhetsregisteret/oppslag/enheter', 'Lederne i departementer og statlige etater, og partienes styrer. Varamedlemmer og ansattes representanter tas ikke med.', `${nf(D.styring.etater.length)} etater`, 'Hver tredje dag', 'NLOD') : '',
    D.moter ? card('Statsrådenes kalender', 'https://www.regjeringen.no/no/aktuelt/kalender/id1330/', 'Møtene departementene selv legger ut. Bare møter med organisasjoner, selskaper og offentlige organer vises.', `${nf(D.moter.moter.length)} møter`, D.moter.direkte ? 'Hver tredje time' : 'Kopi') : '',
    D.bistandInfo || D.bistand ? card('Norad (bistandsstatistikken)', 'https://resultater.norad.no/', 'Hver bistandsavtale: land, mottaker, formål og beløp. Fra Norads åpne fil etter IATI-standarden.', `${nf((D.bistandInfo || {}).n || D.bistand?.rader?.length || 0)} avtaler`, 'Hver uke. Nye tall for året før kommer i mai', 'NLOD') : '',
    D.sokkel ? card('Sokkeldirektoratet', 'https://factpages.sodir.no/', 'Hvem som eier olje- og gassfeltene, og hvor mye som er igjen.', `${nf(D.sokkel.felt.length)} felt`, 'Hver uke', 'NLOD') : '',
    card('Oslo Børs: innsidehandel', 'https://newsweb.oslobors.no/', 'Meldepliktige handler fra styremedlemmer, ledere og deres nærstående.', `${nf(D.innside?.length || 0)} handler siste 60 dager`, 'Hver tredje time'),
    card('Oslo Børs: flaggemeldinger', 'https://newsweb.oslobors.no/', 'Når noen eier mer eller mindre enn 5, 10, 15 % osv. av et børsselskap.', `${nf(D.flagging?.length || 0)} meldinger`, 'Hver tredje time'),
  ])}
  ${grp('Tall og fakta', '', [
    card('SSB – Statistikkbanken', 'https://www.ssb.no/statbank', 'Ledighet, prisvekst, BNP, boligpriser, befolkning, innvandring og lovbrudd i «Tall i debatten».', `${nf((D.tall || []).filter(t => !/Norges Bank/.test(t.kilde || '')).length)} nøkkeltall`, 'Hver tredje time', 'CC BY 4.0'),
    card('Norges Bank', 'https://www.norges-bank.no/tema/pengepolitikk/styringsrenten/', 'Styringsrenten.', '1 nøkkeltall', 'Hver tredje time'),
    card('Medietilsynet', D.medier?.pressestotte?.url || 'https://www.medietilsynet.no/', 'Produksjonstilskudd (pressestøtte) til hver avis.', D.medier?.pressestotte ? `${D.medier.pressestotte.mottakere.length} medier` : '', 'Hvert år'),
    card('Norges Bank Investment Management', 'https://www.nbim.no/no/', 'Oljefondets investeringer i hvert selskap, markedsverdi, avkastning siden 1998 og listen over utelukkede selskaper.', D.oljefondet?.antall ? `${nf(D.oljefondet.antall.aksjer)} selskaper` : '', 'Hver dag'),
    card('Finansdepartementet: statsbudsjettet', D.oljefondet?.budsjett?.url || 'https://www.regjeringen.no/', 'Hvor mye av oljefondet regjeringen foreslår å bruke, og handlingsregelen.', '', 'Hvert budsjett'),
    D.statsbudsjett ? card('Stortinget: statsbudsjettet', D.statsbudsjett.kilder.vedtak.url, 'Rammene Stortinget vedtok, regjeringens forslag og partienes alternative budsjetter.', `${D.statsbudsjett.rammer.length} rammer`, 'Hvert budsjett') : '',
    card('Faktisk.no', 'https://www.faktisk.no/', 'Faktasjekker fra den uavhengige redaksjonen Faktisk.no.', `${nf(D.faktasjekk?.sjekker?.length || 0)} saker`, 'Hver tredje time'),
    card('Poll of polls', 'https://www.pollofpolls.no/', 'Gjennomsnitt av meningsmålingene for stortingsvalg.', '', 'Hver tredje time'),
  ])}
  ${grp('Partier, løfter og Politikk forklart', 'Dette er skrevet for hånd og gjennomgått på datoene som står under. Hvert standpunkt og hver status har egne kilder.', [
    card('Partiprogrammer 2025–2029', '', 'Hva partiene står for, hvem som støtter og kritiserer dem, og partienes standpunkter i Politikk forklart.', `${nf(D.dummies?.tema?.length || 0)} saker forklart`, D.dummies?.oppdatert ? 'Gjennomgått ' + date(D.dummies.oppdatert) : 'Manuelt'),
    card('Partifinansiering.no', PF()?.url || 'https://www.partifinansiering.no/', 'Bidrag til partiene fra selskaper, organisasjoner og privatpersoner. Privatpersoner står med navn fra 100 000 kr til sammen, ellers bare i summen.', PF() ? `${PF().aar[0]}–${PF().aar[PF().aar.length - 1]}` : '', 'Hver dag'),
    card('Løfter og gjennomslag', '', 'Valgløfter fra 2025 sammenholdt med budsjetter, vedtak, SSB og nyheter.', '', D.lofter?.oppdatert ? 'Gjennomgått ' + date(D.lofter.oppdatert) : 'Manuelt'),
  ])}
  ${grp('Bilder og omtaler', '', [
    card('Stortingets portretter', 'https://www.stortinget.no/', 'Offisielle portretter av representanter og statsråder.', '', 'Ved endring', 'Foto: Stortinget'),
    card('Wikipedia, Wikidata og Wikimedia Commons', 'https://www.wikidata.org/', 'Kort omtale og bilde av ledere og eiere. Brukes bare når artikkelen beviselig gjelder riktig person, med riktig yrke og selskap.', `${nf(Object.keys(D.profiler || {}).length)} profiler`, 'Hver tredje time', 'CC BY-SA 4.0'),
  ])}
  ${outlets.length ? `<section class="srcg"><h2>Nyhetskilder</h2><p class="meta">Overskrifter hentes fra et bredt spekter, fra venstre til høyre, og knyttes til partiene de nevner. Bare tittel og lenke vises.</p><div class="chips">${outlets.map(o => `<span class="chip">${esc(o)}</span>`).join('')}</div></section>` : ''}
  ${D.eksport?.length ? `<section class="srcg" id="k-data"><h2>Last ned data</h2><p class="meta">Dataene bak Maktkartet kan lastes ned som CSV og åpnes i Excel eller Google Regneark. De oppdateres ved hvert bygg. Bruk dem fritt, men oppgi kilden (Maktkartet og den opprinnelige kilden) og sjekk viktige opplysninger mot originalen. Hendelsene finnes også som <a href="feed.xml">RSS</a>.</p><ul class="dl">${D.eksport.map(f => `<li><a href="${/^data\/[a-z0-9-]+\.csv$/.test(f.fil) ? f.fil : '#'}" download>${esc(f.navn)}</a> <span class="meta">${nf(f.rader)} rader</span><div class="meta">${esc(f.om)}</div></li>`).join('')}</ul></section>` : ''}
  <section class="srcg"><h2>Slik jobber vi</h2><div class="principles">
    <div><b>Ordrett fra kilden</b><p>Registertekster vises slik de står. Vi tar ikke bort noe og legger ikke til noe.</p></div>
    <div><b>Alltid lenke</b><p>Alle tall, handler og standpunkter har lenke, så du kan sjekke selv.</p></div>
    <div><b>Sikker kobling</b><p>En politiker regnes som bekreftet i et selskap bare når både navn og fødselsdato stemmer i Brønnøysund. Ellers merkes det «Oppgitt».</p></div>
    <div><b>Bare personer med makt</b><p>Politikere, dommere, ledelse og styre i statens selskaper og børsselskapene, og store private eiere vises med det som står i offentlige registre. Privatpersoner som har gitt et parti minst 100 000 kr, står også med navn. Andre privatpersoner vises ikke, og vi viser aldri fødselsdatoer, adresser eller telefonnummer.</p></div>
  </div></section>
  <section class="card fix"><h2>Fant du en feil?</h2><p>Automatisk tolkning av registre og børsmeldinger kan bli feil. Si fra, så retter vi det.</p><a class="btn" href="${meldLenke('Kilder og metode', '')}">Meld en feil</a> <a href="#personvern">Les om personvern</a></section>`.replace(/<section class="srcg"([^>]*)><h2>([^<]*)<\/h2>/g, '<section class="srcg block"$1><div class="bh"><h2>$2</h2></div>');
}

/* ---------- nyheter ---------- */
function allNews() {
  if (!P) return [];
  const m = new Map();
  for (const p of Object.keys(P.partier)) {
    for (const n of [...P.partier[p].nyheter, ...(P.auto?.[p] || [])]) {
      const x = m.get(n.url) || { ...n, ps: [] };
      if (!x.ps.includes(p)) x.ps.push(p);
      m.set(n.url, x);
    }
  }
  return [...m.values()].sort((a, b) => (b.dato || '').localeCompare(a.dato || ''));
}
function newsView() {
  const all = allNews();
  $('newsLede').textContent = `${all.length} saker fra ${new Set(all.map(n => n.kilde)).size} kilder – riksmedier, regionale og alternative medier fra både høyre og venstre. Overskrifter hentes automatisk hver natt; bare tittel og lenke vises.`;
  const p = $('np').value, s = $('ns').value;
  $('newsList').innerHTML = all.filter(n => (!p || n.ps.includes(p)) && (!s || n.kilde === s)).map(n => `<li><a href="${url(n.url)}" rel="noopener">${esc(n.tittel)}</a><div class="meta">${esc(n.kilde)} · ${date(n.dato)} · ${n.ps.map(x => `${dot(x)}${esc(short(x))}`).join(' ')}</div></li>`).join('') || '<li class="empty">Ingen saker.</li>';
}

/* ---------- faktasjekk ---------- */
/** Liten kurve (SVG) av en tallserie. */
function spark(vals) {
  const v = (vals || []).filter(x => x != null); if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), w = 120, h = 32, sx = w / (v.length - 1), sy = hi === lo ? 0 : (h - 4) / (hi - lo);
  const pts = v.map((y, i) => `${(i * sx).toFixed(1)},${(h - 2 - (y - lo) * sy).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
const fmtNum = (x, d) => x == null ? '–' : Number(x).toLocaleString('nb-NO', { minimumFractionDigits: d, maximumFractionDigits: d });
function factsView() {
  const T = D.tall || [];
  $('tallGrid').innerHTML = T.map(t => {
    const unit = t.enhet === '%' ? ' %' : t.enhet === 'indeks' ? '' : '';
    const diff = t.før ? (t.enhet === '%' ? `${t.verdi >= t.før.verdi ? '+' : '−'}${fmtNum(Math.abs(t.verdi - t.før.verdi), t.des)} prosentpoeng` : t.endringPst != null ? `${t.endringPst >= 0 ? '+' : '−'}${fmtNum(Math.abs(t.endringPst), 1)} %` : '') : '';
    return `<div class="stat"><span class="st-t">${esc(t.tittel)}</span><b>${fmtNum(t.verdi, t.des)}${unit}</b><span class="st-u">${t.enhet !== '%' && t.enhet !== 'indeks' ? esc(t.enhet) + ' · ' : ''}${esc(t.periode)}</span>${spark(t.serie)}
      ${t.før ? `<span class="st-c">${diff ? `<b class="${/^\+/.test(diff) ? 'up' : 'down'}">${diff}</b> ` : ''}siden ${esc(t.før.periode)}${t.enhet === '%' ? ` (${fmtNum(t.før.verdi, t.des)} %)` : ''}</span>` : ''}
      <details class="omtall"><summary>Forklaring og kilde</summary><p class="meta">${esc(t.forklaring)}</p><p class="meta">Kilde: <a href="${url(t.url)}" rel="noopener">${esc(t.kilde)}</a></p></details></div>`;
  }).join('') || '<p class="empty">Tallene kunne ikke hentes.</p>';
  $('tallOppd').textContent = T.length ? `Hentet ${date(D.hentet, true)}` : '';
  const F = D.faktasjekk; if (!F) return;
  const stille = F.nyeste && (Date.now() - Date.parse(F.nyeste)) / 864e5 > 30;
  $('factsLede').textContent = `${F.om}${stille ? ` Faktisk.no publiserer sjelden nå – siste sak er fra ${date(F.nyeste)}. Derfor viser vi også offisielle tall over.` : ''}`;
  const p = $('fp').value, ty = $('ft').value;
  $('factList').innerHTML = F.sjekker.filter(x => (!p || (x.p || []).includes(p)) && (!ty || (x.type || 'faktasjekk') === ty)).slice(0, 60).map(x => `<li><a href="${url(x.u)}" rel="noopener">${esc(x.t)}</a><div class="meta">Faktisk.no · ${x.type === 'artikkel' ? 'artikkel' : 'faktasjekk'} · ${x.d ? date(x.d) : 'uten dato'}${(x.p || []).length ? ' · ' + x.p.map(y => `${dot(y)}${esc(short(y))}`).join(' ') : ''}</div></li>`).join('') || '<li class="empty">Ingen treff.</li>';
  $('factCrit').innerHTML = F.kritikk.map(x => `<li><a href="${url(x.u)}" rel="noopener">${esc(x.t)}</a><div class="meta">${date(x.d)}</div></li>`).join('');
  $('factSelf').innerHTML = F.selv.map(x => `<li><a href="${url(x.u)}" rel="noopener">${esc(x.t)}</a></li>`).join('');
}

/* ---------- politikk forklart ---------- */
// Svarene holdes bare i minnet. Ingenting lagres, sendes eller legges i adressen (med mindre brukeren selv samtykker på kontoen sin).
const DU = { sel: new Set(), ans: {}, vik: {}, tab: 'test', i: 0 };
const SCALE = [[-2, 'Helt uenig'], [-1, 'Litt uenig'], [0, 'Nøytral'], [1, 'Litt enig'], [2, 'Helt enig']];
const SLABEL = Object.fromEntries(SCALE);
const ABC = () => Object.keys(D.dummies?.tema[0]?.partier || {}).sort((a, b) => pname(a).localeCompare(pname(b), 'nb'));
const DUTABS = [['test', 'Ta testen'], ['tabell', 'Partiene sak for sak'], ['storting', 'Slik styres Norge'], ['ord', 'Ordliste']];
function dummiesView() {
  const X = D.dummies; if (!X) { $('v-dummies').innerHTML = '<h1>Politikk forklart</h1><p class="empty">Mangler innhold.</p>'; return; }
  $('duTabs').innerHTML = DUTABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${DU.tab === k}">${l}</button>`).join('');
  $('duMethod').textContent = X.metode + ` Sist gjennomgått ${date(X.oppdatert, true)}.`;
  const p = $('duPanel');
  if (DU.tab === 'tabell') p.innerHTML = duMatrix();
  else if (DU.tab === 'storting') p.innerHTML = duBasics();
  else if (DU.tab === 'ord') p.innerHTML = `<dl class="gloss">${X.ordliste.map(o => `<div><dt>${esc(o.ord)}</dt><dd>${esc(o.forklaring)}</dd></div>`).join('')}</dl>`;
  else p.innerHTML = duTest();
  duSaveBox();
}
function duTest() {
  const T = D.dummies.tema, n = T.length, done = T.filter(t => DU.ans[t.id] != null).length;
  const dots = `<div class="qdots" aria-label="Sakene">${T.map((t, i) => `<button data-go-q="${i}" class="${DU.ans[t.id] != null ? 'done' : ''}${i === DU.i ? ' cur' : ''}" title="${esc(t.navn)}" aria-label="Sak ${i + 1}: ${esc(t.navn)}"></button>`).join('')}</div>`;
  const main = DU.i >= n ? duFinal() : duQuestion(T[DU.i], DU.i, n);
  return `<div class="qwrap"><div class="qmain"><div class="qtop"><span>${DU.i >= n ? 'Resultat' : `Sak ${DU.i + 1} av ${n}`}</span><span class="meta">${done} besvart</span></div>${dots}${main}</div>
  <aside class="qside" aria-label="Resultat så langt">${duMini()}</aside></div>`;
}
function duQuestion(t, i, n) {
  const votes = (S()?.voteringer || []).map(v => { const re = new RegExp(t.sok, 'i'), s = re.test(v.tittel + ' ' + v.tema) ? v : (v.flere || []).find(s => re.test(s.tittel)); return s && { ...v, tittel: s.tittel }; }).filter(Boolean).slice(0, 3);
  const byPos = SCALE.map(([v, l]) => `<div><b>${l}</b>${ABC().filter(p => t.partier[p] === v).map(p => `<span title="${esc(pname(p))}${t.merk?.[p] ? ': ' + esc(t.merk[p]) : ''}">${dot(p)}${esc(short(p))}</span>`).join('') || '<span class="meta">–</span>'}</div>`).join('');
  return `<article class="q" id="du-${esc(t.id)}"><h2>${esc(t.navn)}</h2><p class="qintro">${esc(t.kort)}</p>
  <div class="pc2"><div><span class="lbl">For</span>${esc(t.for)}</div><div><span class="lbl">Mot</span>${esc(t.mot)}</div></div>
  <p class="claim">${esc(t.pastand)}</p>
  <div class="seg" role="group" aria-label="Hva mener du">${SCALE.map(([v, l]) => `<button data-a="${esc(t.id)}" data-v="${v}" aria-pressed="${DU.ans[t.id] === v}">${l}</button>`).join('')}</div>
  <div class="qnav"><label class="imp"><input type="checkbox" data-w="${esc(t.id)}" ${DU.vik[t.id] ? 'checked' : ''}> Ekstra viktig for meg</label>
  <span class="qbtn">${i > 0 ? `<button class="ghost" data-go-q="${i - 1}">← Forrige</button>` : ''}<button class="ghost" data-go-q="${i + 1}">${DU.ans[t.id] != null ? 'Neste' : 'Hopp over'}</button></span></div>
  <details class="qmore"><summary>Hva partiene mener</summary><div class="scale">${byPos}</div>
  ${ABC().some(p => t.merk?.[p]) ? `<ul class="notes">${ABC().filter(p => t.merk?.[p]).map(p => `<li>${dot(p)}<b>${esc(short(p))}:</b> ${esc(t.merk[p])}</li>`).join('')}</ul>` : ''}
  ${votes.length ? `<p class="lbl">Slik har de stemt nylig</p><ul class="news">${votes.map(v => `<li>${esc(v.tittel)} – ${esc(v.tema)}<div class="meta">${sdate(v.d)} · ${v.vedtatt ? 'Vedtatt' : 'Forkastet'} ${num(v.for)}–${num(v.mot)}</div><div>${PORDER().filter(x => v.pos[x]).map(x => posCell(x, v.pos[x])).join('')}</div></li>`).join('')}</ul>` : ''}
  <p class="meta">Kilder: ${srcLinks(t.kilder)}</p></details></article>`;
}
function duScores() {
  const X = D.dummies, done = X.tema.filter(t => DU.ans[t.id] != null);
  if (!done.length) return { done, list: [] };
  const list = ABC().map(p => {
    let s = 0, w = 0; const enig = [], uenig = [];
    for (const t of done) {
      const k = DU.vik[t.id] ? 2 : 1, d = Math.abs(DU.ans[t.id] - t.partier[p]);
      s += k * (1 - d / 4); w += k;
      if (d <= 1) enig.push(t.navn); else if (d >= 3) uenig.push(t.navn);
    }
    return { p, pct: Math.round(100 * s / w), enig, uenig };
  }).sort((a, b) => b.pct - a.pct || pname(a.p).localeCompare(pname(b.p), 'nb'));
  return { done, list };
}
const PNICK = p => ({ SV: 'SV', MDG: 'MDG', KrF: 'KrF' })[p] || pname(p);
const duRow = r => `<div class="rrow"><a href="#parti-${r.p}" title="${esc(pname(r.p))}">${dot(r.p)}${esc(PNICK(r.p))}</a><div class="dubar"><i style="width:${r.pct}%;background:${col(r.p)}"></i></div><b class="n">${r.pct} %</b></div>`;
function duMini() {
  const { done, list } = duScores();
  if (!done.length) return `<p class="lbl">Ditt resultat</p><p class="meta">Svar på én eller flere saker, så ser du her hvilke partier som er mest enige med deg.</p>`;
  return `<p class="lbl">Ditt resultat så langt</p><div class="mini">${list.map(duRow).join('')}</div><p class="meta">${done.length} ${done.length === 1 ? 'sak' : 'saker'} besvart. ${DU.i < D.dummies.tema.length ? `<button class="linkbtn" data-go-q="${D.dummies.tema.length}">Se hele resultatet</button>` : ''}</p>`;
}
function duFinal() {
  const { done, list } = duScores();
  if (!done.length) return `<div class="q"><h2>Du har ikke svart på noen saker ennå</h2><p><button class="btn" data-go-q="0">Start testen</button></p></div>`;
  return `<div class="q"><h2>Disse partiene er mest enige med deg</h2><p class="meta">Basert på ${done.length} av ${D.dummies.tema.length} saker. Saker du merket som ekstra viktige teller dobbelt. Dette er ikke et råd om hva du bør stemme.</p>
  <div class="final">${list.map(r => `${duRow(r)}<div class="meta why">${r.enig.length ? 'Enige om: ' + esc(r.enig.join(', ')) : ''}${r.enig.length && r.uenig.length ? ' · ' : ''}${r.uenig.length ? 'Uenige om: ' + esc(r.uenig.join(', ')) : ''}</div>`).join('')}</div>
  <p class="qbtn"><button class="ghost" data-go-q="0">Endre svarene</button><button class="ghost" id="duReset">Start på nytt</button></p></div>`;
}
// Slik styres Norge: setefordeling og regjering regnes ut fra dataene, så teksten holder seg oppdatert.
function duBasics() {
  const n = reps.length; if (!n) return '<p class="empty">Mangler data.</p>';
  const seats = PORDER().map(p => [p, reps.filter(r => r.parti === p).length]).filter(x => x[1]);
  const flertall = Math.floor(n / 2) + 1, gp = [...new Set(govs.map(g => g.parti))].filter(Boolean);
  const gs = seats.filter(([p]) => gp.includes(p)).reduce((a, x) => a + x[1], 0);
  const sml = gp.length === 1 ? pname(gp[0]) + ' styrer alene' : gp.map(pname).join(', ') + ' styrer sammen';
  return `<div class="basics"><div class="seatbar" role="img" aria-label="Setefordeling på Stortinget">${seats.map(([p, k]) => `<i style="flex:${k};background:${col(p)}" title="${esc(pname(p))}: ${k}"></i>`).join('')}<b style="left:${(100 * flertall / n).toFixed(1)}%"></b></div>
  <div class="meta seatleg">${seats.map(([p, k]) => `<a href="#parti-${esc(p)}">${dot(p)}${esc(short(p))} ${k}</a>`).join(' ')} · streken viser flertall (${flertall})</div>
  <ol class="steps">
  <li><b>Du velger Stortinget</b><span>Hvert fjerde år velger vi ${n} representanter. Et parti må ha over 4 % av stemmene for å få utjevningsmandater.</span></li>
  <li><b>Flertallet bestemmer</b><span>Det trengs ${flertall} stemmer for å vedta noe. Regjeringen kan bare sitte så lenge flertallet ikke stemmer den ut.</span></li>
  <li><b>Regjeringen styrer landet</b><span>${esc(sml)}${gs ? ` og har ${gs} av ${n} plasser` : ''}. ${gs && gs < flertall ? `Det er under ${flertall}, så det er en <i>mindretallsregjering</i> som må få med seg andre partier i hver sak.` : gs ? 'Det er flertall, så regjeringen kan få gjennom det meste selv.' : ''} <a href="#regjeringen">Se regjeringen</a></span></li>
  <li><b>Pengene fordeles i budsjettet</b><span>Hver høst legger regjeringen fram statsbudsjettet. Det er her de fleste kompromissene inngås.</span></li>
  <li><b>Slik blir en lov til</b><span>Regjeringen eller representanter foreslår, en komité behandler saken, og Stortinget stemmer. <a href="#voteringer">Se hvordan de har stemt</a></span></li></ol></div>`;
}
function duMatrix() {
  const X = D.dummies, ps = ABC(), lab = { '-2': 'Helt uenig', '-1': 'Litt uenig', 0: 'Nøytral', 1: 'Litt enig', 2: 'Helt enig' };
  return `<p class="meta">Hvor enig hvert parti er i påstanden. Grønt er enig, rødt er uenig. Hold over en rute for forklaring.</p>
  <div class="tw"><table class="mx"><thead><tr><th>Sak</th>${ps.map(p => `<th title="${esc(pname(p))}">${dot(p)}${esc(short(p))}</th>`).join('')}</tr></thead><tbody>
  ${X.tema.map((t, i) => `<tr><td><button class="linkbtn plain" data-go-q="${i}" data-tab="test">${esc(t.navn)}</button><div class="meta">${esc(t.pastand)}</div></td>${ps.map(p => { const v = t.partier[p]; return `<td class="v v${v < 0 ? 'm' : ''}${Math.abs(v)}" title="${esc(pname(p))}: ${lab[v]}${t.merk?.[p] ? ' – ' + esc(t.merk[p]) : ''}">${v > 0 ? '+' + v : v < 0 ? '−' + -v : '0'}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}
function duResult() { if (DU.tab === 'test') { $('duPanel').innerHTML = duTest(); duSaveBox(); } }


/* ---------- konto (Supabase, innlogging med Google/Apple) ---------- */
// Slås bare på når nettstedet er bygget med SUPABASE_URL og SUPABASE_ANON_KEY (meta eye-auth).
// Ingen tredjepartsskript: innlogging er PKCE-flyten mot Supabase Auth, data hentes via REST med brukerens token.
const AUTH = (() => { try { const a = JSON.parse(document.querySelector('meta[name="eye-auth"]')?.content || 'null'); return a && /^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(a.url) && /^[\w.-]{20,}$/.test(a.key) ? a : null; } catch { return null; } })();
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const KO = { s: null, profil: null, folger: new Set(), svar: null, prov: null, melding: '' };
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function authPost(path, body) {
  const r = await fetch(AUTH.url + '/auth/v1/' + path, { method: 'POST', headers: { apikey: AUTH.key, 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' });
  if (!r.ok) throw new Error('Innloggingen feilet'); return r.json();
}
function saveSession(s) { KO.s = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), user: { id: s.user?.id, email: s.user?.email } } : null; store.set('eye-sesjon', KO.s); }
async function session() {
  if (!KO.s) return null;
  if (KO.s.expires_at * 1000 - Date.now() < 60_000) {
    try { saveSession(await authPost('token?grant_type=refresh_token', { refresh_token: KO.s.refresh_token })); } catch { saveSession(null); }
  }
  return KO.s;
}
async function api(path, opt = {}) {
  const s = await session(); if (!s) throw new Error('Du er ikke logget inn');
  const r = await fetch(AUTH.url + '/rest/v1/' + path, { ...opt, credentials: 'omit', headers: { apikey: AUTH.key, authorization: 'Bearer ' + s.access_token, 'content-type': 'application/json', ...(opt.headers || {}) } });
  if (r.status === 401) { saveSession(null); throw new Error('Innloggingen er utløpt'); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Noe gikk galt');
  return r.status === 204 ? null : r.json().catch(() => null);
}
async function login(provider) {
  if (!['google', 'apple'].includes(provider)) return;
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  try { sessionStorage.setItem('eye-pkce', verifier); } catch { }
  location.href = `${AUTH.url}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(location.origin + location.pathname)}&code_challenge=${challenge}&code_challenge_method=s256`;
}
async function logout() { const s = KO.s; saveSession(null); KO.profil = null; KO.folger.clear(); KO.svar = null; if (s) fetch(AUTH.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: AUTH.key, authorization: 'Bearer ' + s.access_token }, credentials: 'omit' }).catch(() => { }); kontoChanged(); }
async function loadMine() {
  const [p, f, t] = await Promise.all([api('profiles?select=*'), api('folger?select=type,ref'), api('temaer?select=tema').catch(() => [])]);
  // Temaer fulgt før innlogging blir med på kontoen, og temaene på kontoen vises også her
  const her = temaList(), der = new Set((t || []).map(x => x.tema)); for (const x of her) if (!der.has(x.q)) temaKonto(x.q, true);
  const mangler = [...der].filter(q => !her.some(x => x.q === q)); if (mangler.length) { const A = await loadSaker(); store.set(TEMAL, [...her, ...mangler.map(q => ({ q, t: new Date().toISOString(), ids: (sakBrief(A, q)?.saker || []).map(s => String(s.id) + s.s) }))].slice(0, 30)); }
  KO.profil = p?.[0] || null; KO.folger = new Set((f || []).map(x => `${x.type}:${x.ref}`));
  if (KO.profil?.samtykke_svar) {
    KO.svar = await api('svar?select=tema,svar,viktig');
    for (const x of KO.svar || []) if (!(x.tema in DU.ans)) { DU.sel.add(x.tema); DU.ans[x.tema] = x.svar; DU.vik[x.tema] = x.viktig; }
  }
}
async function kontoInit() {
  if (!AUTH) return;
  $('kontoLink').hidden = false;
  // Nøkkelen (PKCE) finnes bare når innloggingen ble startet i denne fanen. Uten den gjør en kode i adressen ingenting.
  const q = new URLSearchParams(location.search); let verifier = null; try { verifier = sessionStorage.getItem('eye-pkce'); sessionStorage.removeItem('eye-pkce'); } catch { }
  if (q.has('code') || q.has('error_description')) history.replaceState(null, '', location.pathname + '#konto');
  if (verifier) {
    try { saveSession(await authPost('token?grant_type=pkce', { auth_code: q.get('code'), code_verifier: verifier })); }
    catch { KO.melding = q.has('code') ? 'Innloggingen feilet. Prøv igjen.' : 'Innloggingen ble avbrutt.'; }
  }
  if (!KO.s) KO.s = store.get('eye-sesjon');
  if (KO.s) try { await loadMine(); } catch (e) { KO.melding = e.message; }
  kontoChanged(); route();
}
function kontoChanged() {
  $('kontoLink').textContent = KO.s ? 'Min side' : 'Logg inn';
  for (const b of document.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', KO.folger.has(b.dataset.f)), b.textContent = KO.folger.has(b.dataset.f) ? '★ Følger' : '☆ Følg';
  if (!$('v-konto').hidden) kontoView();
  if (D.dummies) dummiesView();
}
function followBtn(type, ref) { if (!AUTH) return ''; const k = `${type}:${ref}`, on = KO.folger.has(k); return `<button class="follow" data-f="${esc(k)}" aria-pressed="${on}">${on ? '★ Følger' : '☆ Følg'}</button>`; }
async function toggleFollow(k) {
  if (!KO.s) { KO.melding = 'Logg inn for å følge politikere, partier og selskaper.'; location.hash = 'konto'; return; }
  const [type, ref] = k.split(':'), on = KO.folger.has(k);
  try {
    if (on) { await api(`folger?type=eq.${encodeURIComponent(type)}&ref=eq.${encodeURIComponent(ref)}`, { method: 'DELETE' }); KO.folger.delete(k); }
    else { await api('folger', { method: 'POST', headers: { prefer: 'return=minimal,resolution=ignore-duplicates' }, body: JSON.stringify({ type, ref }) }); KO.folger.add(k); }
  } catch (e) { alertBox(e.message); }
  kontoChanged();
}
function alertBox(m) { KO.melding = m; if (!$('v-konto').hidden) kontoView(); }
const followName = (type, ref) => type === 'rep' ? byId[ref]?.navn || ref : type === 'parti' ? pname(ref) : byNr[ref]?.navn || D.cos.find(c => c.nr === ref)?.navn || 'Org.nr. ' + org(ref);
/** Profilen til en person i kartet. De som ikke har egen side, åpnes i kartet. */
const nodeHref = n => (n.href && hashLink(n.href) !== '#' ? n.href : '#kart-' + encodeURIComponent(n.key));
const hashLink = h => /^#[\w-]*$/.test(h) ? h : '#';
const followHref = (type, ref) => type === 'rep' ? `#rep-${byId[ref]?.h || ''}` : type === 'parti' ? `#parti-${ref}` : `#org-${ref}`;
async function kontoView() {
  const v = $('v-konto'); document.title = 'Min side – Maktkartet';
  if (!AUTH) { v.innerHTML = '<h1>Konto</h1><p class="empty">Brukerkontoer er ikke slått på ennå.</p>'; return; }
  const msg = KO.melding ? `<p class="card" role="status">${esc(KO.melding)}</p>` : ''; KO.melding = '';
  if (!KO.s) {
    if (!KO.prov) KO.prov = await fetch(AUTH.url + '/auth/v1/settings', { headers: { apikey: AUTH.key }, credentials: 'omit' }).then(r => r.json()).then(s => s.external || {}).catch(() => ({ google: true }));
    v.innerHTML = `<h1>Logg inn</h1>${msg}<p class="lede">Med en konto kan du følge politikere, partier og selskaper og se hva som er nytt siden sist. Du kan også lagre svarene dine i Politikk forklart, hvis du vil.</p>
    <div class="login">${KO.prov.google ? '<button data-login="google">Fortsett med Google</button>' : ''}${KO.prov.apple ? '<button class="apple" data-login="apple">Fortsett med Apple</button>' : ''}${!KO.prov.google && !KO.prov.apple ? '<p class="empty">Ingen innloggingsmåter er slått på ennå.</p>' : ''}</div>
    <p class="meta">Vi får e-postadressen din fra Google eller Apple, aldri passordet. Les <a href="#personvern">personvernerklæringen</a>.</p>`;
    return;
  }
  const seen = KO.profil?.sist_sett || '1970-01-01', mine = [...KO.folger].map(k => k.split(':'));
  const feed = (D.endringer || []).filter(e => KO.folger.has(`${e.type}:${e.ref}`) || (e.type === 'rep' && KO.folger.has(`parti:${e.parti}`))).slice(0, 50);
  v.innerHTML = `<h1>Min side</h1>${msg}<p class="meta">Logget inn som ${esc(KO.s.user?.email || '')}</p>
  <div class="card"><h2>Nytt siden sist</h2>${!mine.length ? '<p class="empty">Du følger ingenting ennå. Trykk «☆ Følg» på en politiker, et parti eller et selskap.</p>' : feed.length ? `<ul class="news">${feed.map(e => `<li class="${e.d > seen.slice(0, 10) ? 'new' : ''}"><a href="${e.lenke?.startsWith('#') ? hashLink(e.lenke) : url(e.lenke)}">${esc(e.tekst)}</a><div class="meta">${date(e.d)}</div></li>`).join('')}</ul>` : '<p class="empty">Ingenting nytt de siste 60 dagene.</p>'}</div>
  <div class="card"><h2>Du følger</h2>${mine.length ? `<ul>${mine.map(([t, r]) => `<li><a href="${hashLink(followHref(t, r))}">${esc(followName(t, r))}</a> <button class="filterbtn" data-f="${esc(t + ':' + r)}">Slutt å følge</button></li>`).join('')}</ul>` : '<p class="empty">Ingenting ennå.</p>'}
  <label class="imp"><input type="checkbox" id="koEpost" ${KO.profil?.epostvarsler ? 'checked' : ''}> Send meg e-post når det skjer noe nytt (maks én om dagen)</label></div>
  <div class="card"><h2>Temaer</h2>${temaList().length ? `<p>Du følger ${orList(temaList().map(x => `<a href="#sak-${encodeURIComponent(x.q)}">${esc(x.q)}</a>`), 'og')}.</p>` : '<p class="empty">Du følger ingen temaer ennå. Finn et under <a href="#sak">Hvem avgjør saken?</a></p>'}<label class="imp"><input type="checkbox" id="koUke" ${KO.profil?.ukesbrev ? 'checked' : ''}> Send meg et ukesbrev hver mandag om temaene jeg følger</label></div>
  <div class="card"><h2>Svar i Politikk forklart</h2>${KO.profil?.samtykke_svar ? `<p>Du har gitt samtykke ${date(KO.profil.samtykke_svar.slice(0, 10))}. ${KO.svar?.length || 0} svar er lagret.</p><button class="danger" id="koTrekk">Trekk samtykke og slett svarene</button>` : '<p>Svarene dine lagres ikke. Du kan slå på lagring nederst i <a href="#forklart">Politikk forklart</a>.</p>'}</div>
  <div class="card"><h2>Dine data</h2><p><button class="filterbtn" id="koEksport">Last ned alt vi har om deg</button> <button class="filterbtn" id="koUt">Logg ut</button></p><p><button class="danger" id="koSlett">Slett kontoen min</button></p><p class="meta"><a href="#personvern">Personvern</a></p></div>`;
  if (KO.profil) api(`profiles?id=eq.${KO.s.user.id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ sist_sett: new Date().toISOString() }) }).catch(() => { });
}
async function kontoClick(e) {
  const t = e.target;
  if (t.dataset.login) return login(t.dataset.login);
  if (t.closest('[data-f]')) return toggleFollow(t.closest('[data-f]').dataset.f);
  if (t.id === 'koUt') return logout();
  if (t.id === 'koEksport') {
    const data = { konto: KO.s.user, profil: KO.profil, folger: [...KO.folger], temaer: await api('temaer?select=*').catch(() => []), svar: KO.profil?.samtykke_svar ? await api('svar?select=*') : [] };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'mine-eye-data.json'; a.click(); return;
  }
  if (t.id === 'koTrekk') { await setConsent(false); return; }
  if (t.id === 'koSlett' && confirm('Slette kontoen og alt som er lagret? Dette kan ikke angres.')) {
    try { await api('rpc/slett_meg', { method: 'POST', body: '{}' }); saveSession(null); KO.folger.clear(); KO.profil = null; KO.melding = 'Kontoen og alle data er slettet.'; kontoChanged(); } catch (err) { alertBox(err.message); }
  }
}
async function setConsent(on) {
  try {
    await api(`profiles?id=eq.${KO.s.user.id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ samtykke_svar: on ? new Date().toISOString() : null }) });
    await loadMine(); if (on) await duAutoSave(true); else KO.svar = [];
  } catch (e) { KO.melding = e.message; }
  kontoChanged();
}
let duTimer;
async function duAutoSave(now) {
  if (!KO.s || !KO.profil?.samtykke_svar) return;
  clearTimeout(duTimer);
  const run = async () => {
    const rows = Object.entries(DU.ans).filter(([t]) => DU.sel.has(t)).map(([tema, svar]) => ({ tema, svar, viktig: !!DU.vik[tema], lagret: new Date().toISOString() }));
    if (rows.length) await api('svar', { method: 'POST', headers: { prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify(rows) }).catch(() => { });
    KO.svar = rows;
  };
  if (now) return run(); duTimer = setTimeout(run, 800);
}
function duSaveBox() {
  const box = $('duSave'); if (!box) return;
  if (!AUTH) { box.innerHTML = ''; return; }
  box.innerHTML = !KO.s ? `<p class="meta">Vil du lagre svarene? <a href="#konto">Logg inn</a>. Uten konto forsvinner de når du lukker siden.</p>`
    : KO.profil?.samtykke_svar ? `<p class="meta">Svarene dine lagres på kontoen din. <a href="#konto">Endre på Min side</a>.</p>`
    : `<div class="card"><label class="imp"><input type="checkbox" id="duConsent"> Jeg samtykker til at Maktkartet lagrer svarene mine. Jeg forstår at de viser politiske meninger, og at jeg kan slette dem når som helst.</label></div>`;
}

/* ---------- aksjehandler ---------- */
function tradesView() {
  const per = $('tper')?.value || '', all = trades;
  const n = new Set(all.map(t => t.rep || t.pep || t.tid)).size, sum = all.reduce((a, t) => a + t.ver, 0), nNow = new Set(all.filter(t => !t.arkiv).map(t => t.rep || t.pep)).size, cur = all.filter(t => !t.arkiv), old = all.filter(t => t.arkiv);
  const big = [...trades].sort((a, b) => b.ver - a.ver)[0];
  $('tk').innerHTML = `<div><b>${trades.length}</b><span>handler</span></div><div><b>${n}</b><span>personer</span></div><div><b>${nf(Math.round(sum / 1e5) / 10)} mill. kr</b><span>samlet verdi</span></div>${big ? `<div><b>${nf(big.ver)} kr</b><span>største: ${esc(big.r.navn)}, ${esc(big.sel)}</span></div>` : ''}`;
  const t = $('tt').value, pf = $('tpp').value;
  // Aksjene politikerne handler mest: antall personer og handler per selskap
  const by = new Map();
  for (const x of trades) { const k = coKey(x.sel); const g = by.get(k) || { sel: x.sel, who: new Set(), n: 0, kr: 0 }; g.who.add(x.r.navn); g.n++; g.kr += x.ver || 0; by.set(k, g); }
  const topG = [...by.values()].sort((a, b) => b.who.size - a.who.size || b.n - a.n)[0], month = new Date(Date.now() - 31 * DAY).toISOString().slice(0, 10), recent = trades.filter(x => x.d >= month);
  $('tKort').innerHTML = safe(() => kort([
    `${n} politikere har meldt ${all.length} aksjehandler for til sammen ${kr(sum)} kr${old.length ? ` siden ${date(old.map(t => t.d).sort()[0], true)}` : ''}: ${cur.length} i denne stortingsperioden${old.length ? ` og ${old.length} i forrige periode` : ''}.`,
    recent.length ? `${recent.length} av handlene er fra den siste måneden.` : 'Ingen nye handler den siste måneden.',
    topG && topG.who.size > 1 ? `Mest populær: ${stockLink(topG.sel)}, handlet av ${topG.who.size} politikere.` : '',
    (() => { const now = new Date(), y0 = now.getFullYear() - ((now.getFullYear() - 2025) % 4 + 4) % 4, y = new Date(`${y0}-10-01`) > now ? y0 - 4 : y0;
      const lastOld = [...new Set(old.map(t => t.reg))].sort().at(-1);
      return `Hvorfor så få? Handler har bare måttet meldes siden 1. mars 2024. Fond, opsjoner og krypto skal ikke meldes, og ${reps.length - nNow} av ${reps.length} representanter har ikke meldt noen handler i denne perioden, som startet 1. oktober ${y}.${lastOld ? ` Handler mellom ${date(lastOld, true)} og 1. oktober ${y} mangler, fordi det siste registeret fra forrige periode er fra ${date(lastOld, true)}.` : ''}`; })(),
    'Politikerne må selv melde handlene til Stortingets interesseregister innen ti arbeidsdager. Handlene er ikke ulovlige, men viser hvor politikerne har egne penger.',
  ]));
  $('tTop').innerHTML = sec('t-top', 'Mest handlet av politikere', `<ul class="feed">${[...by.values()].sort((a, b) => b.who.size - a.who.size || b.n - a.n).slice(0, 8).map(g => `<li><div class="grow"><b>${stockLink(g.sel)}</b><div class="meta">${[...g.who].join(', ')}</div></div><b class="n">${g.n} ${g.n === 1 ? 'handel' : 'handler'}</b></li>`).join('')}</ul>`);
  const shown = trades.filter(x => (!t || x.k === t) && (!pf || x.r.parti === pf) && (!per || (per === 'na' ? !x.arkiv : x.arkiv)));
  $('tRegNote').innerHTML = regNote(shown);
  $('tradeTable').tBodies[0].innerHTML = shown.map(x => `<tr${x.r.h ? ` data-go="rep-${x.r.h}"` : x.pep && govById[x.pep] ? ` data-go="statsrad-${hid(x.pep)}"` : ''}><td class="d">${tdate(x)}</td><td><div class="who">${avatar(x.tid ? [] : x.r.h ? ['rep:' + x.rep] : ['gov:' + x.pep], x.r.navn, x.r.parti)}<div>${x.r.h ? `<a href="#rep-${x.r.h}">${esc(x.r.navn)}</a>` : x.pep && govById[x.pep] ? `<a href="#statsrad-${hid(x.pep)}">${esc(x.r.navn)}</a>` : esc(x.r.navn)}<div class="meta">${dot(x.r.parti)}${esc(short(x.r.parti))}${x.r.rolle ? ' · ' + esc(x.r.rolle) : ''}</div></div></div></td><td class="hide-s">${trade(x.k)}</td><td><span class="show-s">${trade(x.k)} </span>${stockLink(x.sel)}</td><td class="n hide-s">${nf(x.ant)}</td><td class="n">${nf(x.ver)}</td></tr>`).join('')
    || '<tr><td colspan="6" class="empty">Ingen handler.</td></tr>';
}

/* ---------- Aksjonærregisteret: aksjer per 31.12 for alle med makt (content/aksjonaerer.json) ---------- */
const AR = () => D.aksjonaer?.personer ? D.aksjonaer : null;
/** Finnes det data fra Aksjonærregisteret (også før filen er hentet)? */
const ARmeta = () => AR() || D.aksjonaerMeta || null;
let arP = null;
/** aksjonaer.json hentes i bakgrunnen etter oppstart; sidene tegnes på nytt når den er kommet. */
function loadAR() {
  if (AR() || !D.aksjonaerMeta) return Promise.resolve(AR());
  arP ||= fetch('aksjonaer.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(a => { if (a?.personer) { D.aksjonaer = a; G = null; } return AR(); });
  return arP;
}
const arPct = h => h.totalt ? h.aksjer / h.totalt * 100 : null;
const arPctTxt = p => p == null ? '' : p >= 10 ? Math.round(p) + ' %' : p >= 1 ? p.toFixed(1).replace('.', ',') + ' %' : p >= 0.01 ? p.toFixed(2).replace('.', ',') + ' %' : 'under 0,01 %';
const ARG = ['Stortinget', 'Regjeringen', 'Statssekretærer og politiske rådgivere', 'Tidligere stortingsrepresentanter', 'Ledere i statens selskaper', 'Ledere og styre i børsselskaper', 'Store private eiere', 'Dommere'];
// Dommere og politisk ansatte kobles på navn pluss selskaper de selv har oppgitt; de andre på navn og fødselsår
const AR_ANKER = new Set(['Dommere', 'Statssekretærer og politiske rådgivere']);
const AR_EN = { 'Tidligere stortingsrepresentanter': 'Tidligere stortingsrepresentant', 'Ledere i statens selskaper': 'Leder i statens selskap', 'Ledere og styre i børsselskaper': 'Leder eller styremedlem i børsselskap', 'Store private eiere': 'Stor privat eier', 'Statssekretærer og politiske rådgivere': 'Politisk ansatt i regjeringen', Dommere: 'Dommer' };
/** Hvem personen er og hvor profilen ligger (representant, statsråd, dommer eller egen side). */
function arWho(id) {
  const p = AR()?.personer?.[id]; if (!p) return null;
  const r = byId[id], g = govById[id], andre = p.andre || [];
  if (r) return { id, navn: r.navn, parti: r.parti, gruppe: p.gruppe || 'Stortinget', rolle: p.rolle || (r.vara ? 'Vararepresentant' : 'Stortingsrepresentant'), href: '#rep-' + r.h, keys: ['rep:' + id], andre };
  if (g) return { id, navn: g.navn, parti: g.parti, gruppe: p.gruppe || 'Regjeringen', rolle: p.rolle || g.tittel, href: '#statsrad-' + hid(id), keys: govKeys(g), andre };
  const f = (D.forrige?.reps || []).find(x => x.id === id);
  return { id, navn: p.navn, parti: f?.parti || '', gruppe: p.gruppe || 'Andre med makt', rolle: p.rolle || '', href: /^dommer-\d+$/.test(id) ? '#' + id : /^[A-Za-z0-9-]{1,80}$/.test(id) ? '#makt-' + id : '#aksjonaerer', keys: f ? ['rep:' + id] : [], andre };
}
/** Aksjene for én person siste år, med endring fra året før: ny, økt, redusert eller solgt. */
function arFor(id) {
  const A = AR(), p = A?.personer?.[id]; if (!p) return null;
  // Alle år i uttrekket, ikke bare årene personen eide noe: har noen solgt alt siste år, skal det synes
  const years = (A.aar?.length ? A.aar : Object.keys(p.aar)).map(Number).sort((a, b) => a - b), y = years.at(-1), y0 = years.at(-2);
  const key = h => h.nr + '|' + (h.klasse || '');
  const now = p.aar[y] || [], prev = new Map(((y0 && p.aar[y0]) || []).map(h => [key(h), h]));
  // Hvor lenge posten har vært eid sammenhengende (første år i rekken fram til året vi ser på)
  const sets = new Map(years.map(yy => [yy, new Set((p.aar[yy] || []).map(key))]));
  const since = (k, last) => { let f = last; for (let i = years.indexOf(last) - 1; i >= 0 && sets.get(years[i]).has(k); i--) f = years[i]; return f; };
  const rows = now.map(h => { const o = prev.get(key(h)); prev.delete(key(h)); return { ...h, endring: !y0 ? '' : !o ? 'ny' : h.aksjer > o.aksjer ? 'økt' : h.aksjer < o.aksjer ? 'redusert' : '', for: o?.aksjer, fra: since(key(h), y) }; });
  const solgt = y0 ? [...prev.values()].map(h => ({ ...h, endring: 'solgt alt', for: h.aksjer, aksjer: 0, fra: since(key(h), y0) })) : [];
  const n = years.map(yy => [yy, (p.aar[yy] || []).filter(h => h.aksjer > 0).length]);
  // Gjennom egne selskaper: samme sammenligning med året før (bare når selskapet var personens også da)
  const via = Object.entries(p.via || {}).map(([nr, v]) => {
    const pv = y0 && v.aar[y0] ? new Map(v.aar[y0].map(h => [key(h), h])) : null;
    const list = (v.aar[y] || []).map(h => { const o = pv?.get(key(h)); pv?.delete(key(h)); return { ...h, endring: !pv ? '' : !o ? 'ny' : h.aksjer > o.aksjer ? 'økt' : h.aksjer < o.aksjer ? 'redusert' : '', for: o?.aksjer }; });
    return { nr, navn: v.navn, list: [...list, ...(pv ? [...pv.values()].map(h => ({ ...h, endring: 'solgt alt', for: h.aksjer, aksjer: 0 })) : [])].sort((a, b) => (arPct(b) || 0) - (arPct(a) || 0)), sam: !!pv };
  }).filter(v => v.list.length && v.list.some(h => h.aksjer > 0) || false);
  return { y, y0, years, n, rows: [...rows, ...solgt].sort((a, b) => (arPct(b) || 0) - (arPct(a) || 0)), via };
}
const coName = n => /[a-zæøå]/.test(n) ? n : title(n);
const coRef = (nr, navn) => { const st = stockByName(navn, nr), n = coName(navn); return st ? `<a href="#aksje-${st.k}">${esc(st.navn)}</a>` : /^\d{9}$/.test(nr) ? `<a href="#org-${nr}">${esc(n)}</a>` : esc(n); };
const arHow = id => { const g = arWho(id)?.gruppe; return g === 'Store private eiere' ? 'Funnet i registeret selv fordi personen eier minst 5 % av et børsselskap eller kontrollerer et selskap med minst 250 ansatte' : AR_ANKER.has(g) ? 'Koblet på navn og selskaper personen selv har oppgitt i sitt register, fordi fødselsåret ikke er kjent' : 'Koblet på navn og fødselsår, som ikke vises'; };
function arBlock(id) {
  const a = arFor(id); if (!a || (!a.rows.length && !a.via.length)) return '';
  const tbl = rows => `<div class="tw"><table><thead><tr><th>Selskap</th><th class="n">Aksjer</th><th class="n">Andel</th>${a.y0 ? `<th>Siden ${a.y0}</th>` : ''}</tr></thead><tbody>${rows.map(h => `<tr><td>${coRef(h.nr, h.selskap)}${h.klasse && !/^(ordinære( aksjer)?|a-aksjer)$/i.test(h.klasse) ? ` <span class="meta">${esc(h.klasse)}</span>` : ''}</td><td class="n">${nf(h.aksjer)}</td><td class="n">${h.aksjer ? arPctTxt(arPct(h)) : '–'}</td>${a.y0 ? `<td>${h.endring ? `<span class="${h.endring === 'ny' || h.endring === 'økt' ? 'k' : h.endring === 'solgt alt' || h.endring === 'redusert' ? 's' : ''}">${esc(h.endring)}</span>${h.for != null && h.endring !== 'ny' ? ` <span class="meta">fra ${nf(h.for)}</span>` : ''}` : h.ny ? '' : '<span class="meta">uendret</span>'}${h.fra && h.fra < (h.endring === 'solgt alt' ? a.y0 : a.y) ? ` <span class="meta">· eid siden ${h.fra}</span>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  return su(sec('s-ar', `Aksjer per 31. desember ${a.y}`, `${a.rows.length ? tbl(a.rows) : '<p class="empty">Ingen aksjer i eget navn.</p>'}
  ${a.via.map(v => `<h3>Gjennom ${coRef(v.nr, v.navn)}</h3>${v.sam ? tbl(v.list) : `<p class="meta">Personen kontrollerte ikke selskapet i ${a.y0}, så endringene vises ikke.</p>` + tbl(v.list.map(h => ({ ...h, endring: '', ny: 1 })))}`).join('')}
  ${a.n.length > 1 ? `<p class="meta">Antall selskaper med aksjer: ${a.n.map(([yy, c]) => `${yy}: <b>${c}</b>`).join(' · ')}</p>` : ''}
  <p class="meta">Fra <a href="${url(D.aksjonaer.url)}" rel="noopener">Aksjonærregisteret</a> hos Skatteetaten: aksjer i norske aksjeselskaper per 31. desember ${a.y}${a.y0 ? `, sammenlignet med ${a.y0}` : ''}${a.years.length > 2 ? ` (data fra ${a.years[0]})` : ''}. Viser aksjer i eget navn og i selskaper personen eier mer enn halvparten av. ${arHow(id)}. Aksjefond og utenlandske aksjer er ikke med. <a href="#aksjonaerer">Alle med makt</a></p>`), pl(new Set([...a.rows, ...a.via.flatMap(v => v.list)].map(h => h.nr || h.selskap)).size, 'selskap', 'selskaper'));
}
const arKort = id => { const a = arFor(id); if (!a) return ''; const n = a.rows.filter(h => h.aksjer > 0).length, ch = a.rows.filter(h => h.endring && h.endring !== '').length; return n || a.via.length ? `Eide aksjer i ${n} ${n === 1 ? 'selskap' : 'selskaper'} per 31. desember ${a.y} ifølge Aksjonærregisteret${a.via.length ? `, og mer gjennom ${a.via.length === 1 ? 'eget selskap' : a.via.length + ' egne selskaper'}` : ''}${a.y0 && ch ? `. ${ch} ${ch === 1 ? 'endring' : 'endringer'} fra året før` : ''}.` : ''; };
/** Alle personene med tall, til oversikten, søket og kartet. */
function arAll() {
  const A = AR(); if (!A) return [];
  return Object.keys(A.personer).map(id => { const w = arWho(id), a = arFor(id); if (!w || !a) return null; const own = a.rows.filter(h => h.aksjer > 0); return { ...w, a, n: own.length, ch: a.rows.filter(h => h.endring).length, top: [...own].sort((x, y) => (arPct(y) || 0) - (arPct(x) || 0))[0] }; }).filter(Boolean);
}
/** Liten oversikt på Aksjeposter-siden, med lenke til hele listen. */
function arOverview() {
  const all = arAll().filter(x => x.n); if (!all.length) return '';
  const y = Math.max(...all.map(x => x.a.y));
  return sec('h-ar', `Aksjonærregisteret per 31. desember ${y}`, `<p class="meta">Aksjer i norske aksjeselskaper i eget navn eller gjennom selskaper personen eier mer enn halvparten av, ifølge Skatteetaten. Dette fanger også opp små poster og aksjer i unoterte selskaper som ikke står i interesseregistrene.</p>
  <ul class="feed">${[...all].sort((a, b) => b.n - a.n).slice(0, 8).map(x => `<li><div class="grow"><a href="${x.href}">${esc(x.navn)}</a><div class="meta">${esc(x.rolle || x.gruppe)}</div></div><b class="n">${x.n}</b></li>`).join('')}</ul>
  <div class="links"><a href="#aksjonaerer">Alle ${nf(all.length)} med makt som eier aksjer</a></div>`);
}
/** Siden «Aksjer per 31.12»: alle med makt, filtrerbar, og selskapene flest eier. */
function aksjonaerView() {
  const v = $('v-aksjonaerer'), A = AR();
  if (!A) { v.innerHTML = `<h1>Aksjer per 31. desember</h1><p class="lede">${D.aksjonaerMeta ? 'Henter aksjene fra Aksjonærregisteret …' : 'Her kommer aksjene til alle med makt, fra Aksjonærregisteret hos Skatteetaten, når uttrekket er lest inn.'}</p>`; if (D.aksjonaerMeta) loadAR().then(a => { if (a && location.hash === '#aksjonaerer') aksjonaerView(); }); return; }
  const all = arAll(), y = Math.max(...all.map(x => x.a.y)), y0 = all.find(x => x.a.y0)?.a.y0;
  const grp = ARG.filter(g => all.some(x => x.gruppe === g)).concat([...new Set(all.map(x => x.gruppe))].filter(g => !ARG.includes(g)));
  const sjekket = A.grupper || {};
  if (!v.dataset.ok) {
    v.dataset.ok = 1;
    v.innerHTML = `<h1>Aksjer per 31. desember ${y}</h1>
    <p class="lede">Hvem med makt eier aksjer i norske selskaper, og hva har endret seg${y0 ? ` siden ${y0}` : ''}? Stortinget, regjeringen, politisk ansatte, tidligere representanter, dommere, ledelse og styre i statens selskaper og børsselskapene, og de store private eierne, fra Aksjonærregisteret hos Skatteetaten.</p>
    <div class="kpis">${grp.map(g => { const l = all.filter(x => x.gruppe === g && x.n); return `<div><b>${nf(l.length)}${sjekket[g] && sjekket[g] !== l.length ? `<small> av ${nf(sjekket[g])}</small>` : ''}</b><span>${esc(g)}</span></div>`; }).join('')}</div>
    <div class="row"><input id="aq" type="search" placeholder="Søk etter person eller selskap" aria-label="Søk etter person eller selskap"><select id="ag" aria-label="Gruppe"><option value="">Alle grupper</option>${grp.map(g => `<option>${esc(g)}</option>`).join('')}</select><select id="as" aria-label="Sorter"><option value="n">Flest selskaper</option>${y0 ? '<option value="ch">Flest endringer</option>' : ''}<option value="navn">Navn</option></select></div>
    <p class="meta" id="ak" aria-live="polite"></p>
    <div class="tw"><table id="aTable"><thead><tr><th>Person</th><th class="hide-s">Gruppe</th><th class="n">Selskaper</th>${y0 ? `<th class="n hide-s">Endringer</th>` : ''}<th class="hide-s">Største eierandel</th></tr></thead><tbody></tbody></table></div>
    <div id="aCos"></div>
    ${sec('a-om', 'Slik er dette laget', `<ul class="blist"><li><b>Kilden</b> er Aksjonærregisteret hos Skatteetaten: alle aksjeeiere i norske aksjeselskaper per 31. desember, oppgitt av selskapene selv. Registeret er offentlig, og hvem som helst kan bestille det.</li>
    <li><b>Hvem som er med:</b> stortingsrepresentanter, statsråder, representanter fra forrige periode, styreleder og daglig leder i statens selskaper, og daglig leder, styreleder og styremedlemmer i børsselskapene kobles på navn og fødselsår. Ansattvalgte styremedlemmer og varamedlemmer er ikke med. Statssekretærer, politiske rådgivere og dommere kobles på navn pluss minst ett selskap de selv har oppgitt i sitt register, siden fødselsåret deres ikke er kjent.</li>
    <li><b>Store private eiere</b> finnes i registeret selv: alle som eier minst 5 % av et børsselskap, eller mer enn halvparten av et selskap med minst 250 ansatte, direkte eller gjennom selskaper de kontrollerer. Personer under 18 år er ikke med.</li>
    <li><b>Vi tar heller med for lite enn feil person.</b> Finnes det flere med samme navn og fødselsår, eller samme navn og flere mulige personer, er ingen av dem med.</li>
    <li><b>Ikke med:</b> aksjefond, utenlandske aksjer, aksjer på forvalterkonto og aksjer eid sammen med ektefelle eller barn. Fødselsår og adresse vises aldri, og ingen andre aksjeeiere enn personene over er tatt med.</li></ul>
    <p class="meta">Hentet ${date(A.hentet)}. <a href="${url(A.url)}" rel="noopener">Om Aksjonærregisteret</a> · <a href="#ansvar">Meld feil</a></p>`)}`;
    ['aq', 'ag', 'as'].forEach(id => $(id).addEventListener('input', aksjonaerList));
    // Selskapene flest med makt eier aksjer i
    const by = new Map();
    for (const x of all) for (const h of x.a.rows) if (h.aksjer > 0) { const o = by.get(h.nr) || { nr: h.nr, navn: h.selskap, who: [] }; o.who.push(x); by.set(h.nr, o); }
    const top = [...by.values()].filter(o => o.who.length > 1).sort((a, b) => b.who.length - a.who.length).slice(0, 12);
    $('aCos').innerHTML = top.length ? sec('a-cos', 'Selskapene flest eier', `<ul class="feed">${top.map(o => `<li><div class="grow">${coRef(o.nr, o.navn)}<div class="meta">${esc(names(o.who.map(x => x.navn), 4))}</div></div><b class="n">${o.who.length}</b></li>`).join('')}</ul>`) : '';
  }
  aksjonaerList();
}
function aksjonaerList() {
  const all = arAll(), q = $('aq').value.trim().toLowerCase(), g = $('ag').value, so = $('as').value, y0 = all.find(x => x.a.y0)?.a.y0;
  const L = all.filter(x => (x.n || x.ch) && (!g || x.gruppe === g) && (!q || (x.navn + ' ' + x.rolle + ' ' + x.a.rows.map(h => h.selskap).join(' ')).toLowerCase().includes(q)))
    .sort((a, b) => so === 'navn' ? a.navn.localeCompare(b.navn, 'nb') : so === 'ch' ? b.ch - a.ch || b.n - a.n : b.n - a.n || b.ch - a.ch);
  $('ak').textContent = `${nf(L.length)} ${L.length === 1 ? 'person' : 'personer'}`;
  $('aTable').tBodies[0].innerHTML = L.slice(0, 500).map(x => `<tr data-go="${esc(x.href.slice(1))}"><td><div class="who">${avatar(x.keys, x.navn, x.parti)}<div><a href="${x.href}">${esc(x.navn)}</a><div class="meta">${esc(cut(x.rolle, 70))}</div></div></div></td><td class="hide-s">${esc(x.gruppe)}</td><td class="n">${x.n || '<span class="zero">0</span>'}</td>${y0 ? `<td class="n hide-s">${x.ch || '<span class="zero">–</span>'}</td>` : ''}<td class="hide-s">${x.top ? `${esc(coName(x.top.selskap))} <span class="meta">${arPctTxt(arPct(x.top))}</span>` : ''}</td></tr>`).join('')
    || `<tr><td colspan="5" class="empty">Ingen treff.</td></tr>`;
}
/** Rollene en leder har i statens selskaper (fra Enhetsregisteret). */
const statLeder = w => w.gruppe !== 'Ledere i statens selskaper' ? [] : (ST().eierskap?.selskaper || []).flatMap(x => (x.ledere || []).filter(l => l.navn === w.navn && /^\d{9}$/.test(x.nr)).map(l => ({ rolle: l.rolle, nr: x.nr, navn: x.navn, andel: x.andel })));
/** Egen side for personer med makt som ikke har en annen profil her (politisk ansatte, tidligere representanter, ledere). */
function renderMakt(id) {
  const w = arWho(id), v = $('v-makt');
  const f = (D.forrige?.reps || []).find(x => x.id === id);
  v.innerHTML = `<a class="back" href="#aksjonaerer">← Alle med makt</a>
  ${profileHead({ keys: w.keys, navn: w.navn, parti: w.parti, kicker: esc(AR_EN[w.gruppe] || w.gruppe), sub: [esc(w.rolle), ...w.andre.map(x => esc(x.rolle)), f?.parti ? esc(pname(f.parti)) : '', f?.fylke ? esc(f.fylke) : ''].filter(Boolean).join(' · ') })}
  ${kort([arKort(id), f ? `Satt på Stortinget i perioden ${esc(D.forrige.periode)}, men ikke nå.` : '',
    ...statLeder(w).map(x => `${esc(x.rolle)} i <a href="#org-${x.nr}">${esc(x.navn)}</a>, som staten eier ${pctx(x.andel)} av.`), AR_ANKER.has(w.gruppe) ? 'Koblet til Aksjonærregisteret gjennom aksjer personen selv har oppgitt.' : ''])}
  ${arBlock(id)}`;
  document.title = `${w.navn} – Maktkartet`;
}

/* ---------- eiendom: næringseiendom i interesseregisteret og eiendomsselskaper koblet til politikere ---------- */
const EIENDOM_NAR = /eiendom|bolig|byggeprosjekt|tomt|utleie av egen|fast eiendom/i;
function eiendomData() {
  const pers = [
    ...reps.filter(r => r.reg?.['8']).map(r => ({ av: ['rep:' + r.id], navn: r.navn, parti: r.parti, href: '#rep-' + r.h, rolle: r.vara ? 'Vararepresentant' : 'Stortingsrepresentant', tekst: r.reg['8'] })),
    ...govs.filter(g => g.reg?.['8'] && !byId[g.id]).map(g => ({ av: ['gov:' + g.id], navn: g.navn, parti: g.parti, href: '#statsrad-' + hid(g.id), rolle: g.tittel, tekst: g.reg['8'] })),
  ].sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
  const sel = cos.filter(c => EIENDOM_NAR.test(c.nar || '') || /eiendom/i.test(c.navn)).map(c => ({ ...c, pol: c.ids.filter(id => byId[id]).map(id => ({ r: byId[id], rolle: (c.roles?.[id] || []).join(', ') })) })).filter(c => c.pol.length).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
  return { pers, sel };
}
function eiendomView() {
  const { pers, sel } = eiendomData(), v = $('v-eiendom');
  const nPol = new Set([...pers.map(p => p.navn), ...sel.flatMap(c => c.pol.map(p => p.r.navn))]).size;
  v.innerHTML = `<h1>Eiendom</h1>
  <p class="lede">Eiendom politikerne bruker i næring, slik de selv har oppgitt den i Stortingets interesseregister, og eiendomsselskaper de eier eller sitter i styret for ifølge Brønnøysundregistrene.</p>
  ${kort([
    `${pers.length} ${pers.length === 1 ? 'politiker har' : 'politikere har'} oppgitt næringseiendom i interesseregisteret, og ${sel.length} ${sel.length === 1 ? 'eiendomsselskap er' : 'eiendomsselskaper er'} koblet til stortingsrepresentanter. Til sammen gjelder det ${nPol} politikere.`,
    'Registeret gjelder bare eiendom som brukes i næring, for eksempel utleie eller gårdsbruk. Egen bolig og fritidsbolig er ikke med.',
    'Grunnboken hos Kartverket viser hvem som eier en eiendom, men bare ved oppslag på én og én eiendom med innlogging. Den kan derfor ikke brukes til en samlet oversikt over hva politikere eier.',
  ])}
  <div class="kpis"><div><b>${pers.length}</b><span>har oppgitt næringseiendom</span></div><div><b>${sel.length}</b><span>eiendomsselskaper koblet til politikere</span></div><div><b>${nPol}</b><span>politikere i alt</span></div></div>
  ${sec('e-reg', 'Næringseiendom i interesseregisteret', pers.length ? `<ul class="news">${pers.map(p => `<li><div class="who">${avatar(p.av, p.navn, p.parti)}<div><a href="${hashLink(p.href)}"><b>${esc(p.navn)}</b></a><div class="meta">${dot(p.parti)}${esc(pname(p.parti))} · ${esc(p.rolle)}</div></div></div><p style="margin:8px 0 0">${esc(p.tekst)}</p></li>`).join('')}</ul><p class="meta">Gjengitt ordrett fra <a href="${url(D.regUrl)}" rel="noopener">Stortingets register</a> per ${date(D.regDato, true)}, § 8 Eiendom i næring.</p>` : '<p class="empty">Ingen har oppgitt næringseiendom.</p>')}
  ${sec('e-sel', 'Eiendomsselskaper koblet til politikere', sel.length ? `<div class="tw"><table><thead><tr><th>Selskap</th><th>Politiker</th><th class="hide-s">Virksomhet</th><th class="hide-s">Kommune</th></tr></thead><tbody>${sel.map(c => `<tr><td><b><a href="#org-${org(c.nr).replace(/\D/g, '')}">${esc(c.navn)}</a></b></td><td>${c.pol.map(p => `<a href="#rep-${p.r.h}">${esc(p.r.navn)}</a> <span class="meta">(${esc(p.r.parti)}${p.rolle ? ', ' + esc(p.rolle.toLowerCase()) : ', oppgitt i registeret'})</span>`).join('<br>')}</td><td class="hide-s">${esc(c.nar || '–')}</td><td class="hide-s">${esc(c.kommune || '–')}</td></tr>`).join('')}</tbody></table></div><p class="meta">Selskaper med eiendom som virksomhet (næringskode for utleie, utvikling eller salg av eiendom) eller med «eiendom» i navnet, som en representant har oppgitt i interesseregisteret eller har en rolle i ifølge Brønnøysundregistrene.</p>` : '<p class="empty">Ingen eiendomsselskaper er koblet til politikere.</p>')}`;
}

/* ---------- innsidehandel (Oslo Børs) ---------- */
const ITYPE = { K: '<span class="k">Kjøp</span>', S: '<span class="s">Salg</span>', T: 'Tildeling', A: 'Selskapets program', U: '–' };
function insiderView() {
  const L = D.innside || [], t = $('it').value, q = $('iq').value.trim().toLowerCase(), pol = $('ip').checked;
  const k = L.filter(x => x.k === 'K'), s = L.filter(x => x.k === 'S');
  $('ik').innerHTML = `<div><b>${L.length}</b><span>meldinger siste 60 dager</span></div><div><b>${k.length}</b><span>kjøp</span></div><div><b>${s.length}</b><span>salg</span></div><div><b>${L.filter(x => x.pol).length}</b><span>nevner en politiker</span></div>`;
  const list = L.filter(x => (!t || x.k === t) && (!pol || x.pol) && (!q || (x.sel + ' ' + x.tekst + ' ' + x.tittel).toLowerCase().includes(q)));
  $('insTable').tBodies[0].innerHTML = list.slice(0, 300).map(x => `<tr><td class="d">${sdate(x.d)}</td><td><b>${stocks.has(slug(x.tick || x.sel)) ? `<a href="#aksje-${slug(x.tick || x.sel)}">${esc(x.sel)}</a>` : esc(x.sel)}</b><div class="meta">${ITYPE[x.k] || '–'}${x.navn ? ' · ' + hvemHandlet(x) : ''}${x.rolle ? ', ' + esc(x.rolle) : ''}</div></td><td>${esc(x.tekst || x.tittel)} <a href="${url(x.u)}" rel="noopener">Les meldingen</a>${x.pol ? `<div>${x.pol.map(p => `<span class="chip ok">${esc(p.navn)} · ${esc(p.gruppe)}</span>`).join(' ')}</div>` : ''}</td><td class="n hide-s">${money(x)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Ingen meldinger.</td></tr>';
}

/* ---------- eiere og innsidere ---------- */
const kr = n => n >= 1e9 ? nf(Math.round(n / 1e8) / 10) + ' mrd.' : n >= 1e6 ? nf(Math.round(n / 1e5) / 10) + ' mill.' : nf(n);
function flaggingView() {
  const r = $('fr').value, q = $('fq').value.trim().toLowerCase();
  const list = (D.flagging || []).filter(f => (!r || f.retning === r) && (!q || (f.sel + ' ' + (f.eier || '') + ' ' + f.tekst).toLowerCase().includes(q)));
  $('flagTable').tBodies[0].innerHTML = list.slice(0, 300).map(f => `<tr><td class="d">${sdate(f.d)}</td><td><b>${stocks.has(slug(f.tick || f.sel)) ? `<a href="#aksje-${slug(f.tick || f.sel)}">${esc(f.sel)}</a>` : esc(f.sel)}</b></td><td>${ownerLink(f.eier)}${f.retning ? `<div class="meta">${f.retning === 'opp' ? '<span class="k">▲ økte</span>' : '<span class="s">▼ reduserte</span>'}</div>` : ''}</td><td class="n">${f.pst != null ? String(f.pst).replace('.', ',') + ' %' : '–'}</td><td class="hide-s">${esc(f.tekst || f.tittel)} <a href="${url(f.u)}" rel="noopener">Les meldingen</a></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Ingen meldinger.</td></tr>';
}

/* ---------- biografi og godtgjøring (Stortinget) ---------- */
// Full biografi ligger i en egen fil (bio.json) og lastes først når noen åpner en profil.
let BIO = null, bioP = null;
async function loadBio() {
  if (BIO) return BIO;
  if (D.bio) return (BIO = D.bio);
  bioP ||= fetch('bio.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return (BIO = await bioP);
}
const VTYPE = { parti: 'Partiverv', kommune: 'Kommunestyre og kommune', fylke: 'Fylkesting og fylke', offentlig: 'Offentlige verv', organisasjon: 'Organisasjoner', 'organisasjoner': 'Organisasjoner', annet: 'Andre verv' };
const yrs = (f, t) => f ? ` <span class="meta">(${f}${t === f ? '' : '–' + (t || '')})</span>` : '';
const CURP = () => { const y = new Date().getFullYear(); return String(y - ((y - 2025) % 4 + 4) % 4); }; // startåret for perioden, f.eks. «2025»
/** Er personen komitéleder nå? (gir 7 % tillegg i godtgjøringen) */
const komLeder = b => (b?.kom || []).find(k => k[4] === 'KOMI' && /^leder$/i.test(k[1]) && !k[3] && String(k[5]).startsWith(CURP()));
function bioHtml(b) {
  const list = (items, n = 6) => items.length <= n ? `<ul class="blist">${items.join('')}</ul>` : `<ul class="blist">${items.slice(0, n).join('')}</ul><details class="more"><summary>Vis alle ${items.length}</summary><ul class="blist">${items.slice(n).join('')}</ul></details>`;
  const uy = k => b.uy.filter(x => x[0] === k).sort((a, c) => (c[2] || 0) - (a[2] || 0)).map(x => `<li>${esc(x[1])}${yrs(x[2], x[3])}</li>`);
  const per = [...b.per].reverse().map(x => `<li>${esc(x[0])} · ${esc(x[3] || 'Representant')}, ${esc(x[2])} <span class="meta">(${esc(x[1])})</span></li>`);
  const kom = [...b.kom].sort((a, c) => String(c[5]).localeCompare(String(a[5])) || (a[4] === 'KOMI' ? -1 : 1)).map(x => `<li>${esc(x[1] || 'Medlem')}, ${esc(x[0])} <span class="meta">${esc(x[5])}</span></li>`);
  const groups = {};
  for (const v of b.verv) (groups[v[0] || 'annet'] ||= []).push(v);
  const vg = Object.entries(groups).map(([t, l]) => `<div><h3>${esc(VTYPE[t] || t.charAt(0).toUpperCase() + t.slice(1))}</h3>${list(l.sort((a, c) => (c[4] || 0) - (a[4] || 0)).map(v => `<li>${esc([v[3], v[1]].filter(Boolean).join(', '))}${v[2] ? ` <span class="meta">${esc(v[2])}</span>` : ''}${yrs(v[4], v[5])}</li>`), 5)}</div>`).join('');
  const ans = b.ans?.[0] ? `${b.ans[0]} år${b.ans[1] ? ` og ${b.ans[1]} dager` : ''}` : '';
  return `<div class="bgrid">
    ${uy('u').length ? `<div><h3>Utdanning</h3>${list(uy('u'))}</div>` : ''}
    ${uy('y').length ? `<div><h3>Yrke</h3>${list(uy('y'))}</div>` : ''}
    ${per.length ? `<div><h3>På Stortinget${ans ? ` <span class="meta">· ${ans} til sammen</span>` : ''}</h3>${list(per, 4)}</div>` : ''}
    ${b.regj?.length ? `<div><h3>I regjering</h3><ul class="blist">${b.regj.map(r => `<li>${date(r[0])} – ${r[1] ? date(r[1]) : 'nå'}</li>`).join('')}</ul></div>` : ''}
    ${kom.length ? `<div><h3>Komiteer og delegasjoner</h3>${list(kom, 5)}</div>` : ''}
    </div>${vg ? `<div class="bgrid">${vg}</div>` : ''}<p class="meta">Fra Stortingets offisielle biografi. Foreldre, fødested og fødselsdato vises ikke.</p>`;
}
async function fillBio(id, box) {
  const want = location.hash; const el = $(box); if (!el) return;
  el.innerHTML = sec('s-bio', 'Biografi', '<p class="loading">Henter biografien …</p>');
  const b = (await loadBio())[id];
  if (location.hash !== want || !$(box)) return;
  $(box).innerHTML = b ? sec('s-bio', 'Biografi', bioHtml(b)) : '';
  const om = $('godtg'); if (om && b && komLeder(b) && D.godtgjoring) om.insertAdjacentHTML('beforeend', ` <span class="meta">Pluss ${D.godtgjoring.komiteleder} % som leder av ${esc(komLeder(b)[0])}.</span>`);
}
/** Godtgjøring fra Stortinget (fast, vedtatt av Stortinget hvert år). */
function payHtml(kind) {
  const G = D.godtgjoring; if (!G) return '';
  const v = kind === 'pm' ? G.statsminister : kind === 'gov' ? G.statsrad : G.representant;
  return `<dt>Godtgjøring</dt><dd id="godtg">${nf(v)} kr i året <span class="meta">fra ${date(G.fra, true)} (<a href="${url(G.url)}" rel="noopener">Stortinget</a>).</span></dd>`;
}

/** Selskapssiden lenker til børssiden når selskapet er notert. */
const listedLink = (nr, navn) => { const a = Object.values(D.aksjer || {}).find(a => a.nr === nr) || null, st = a ? stocks.get(slug(a.tick || a.navn)) : stockByName(navn, nr); return st?.notert ? `<p class="card">Børsnotert${st.marked ? ' på ' + esc(st.marked) : ''}${st.tick ? ` (<span class="tick">${esc(st.tick)}</span>)` : ''}. <a href="#aksje-${st.k}">Se innsidehandler, store eiere og mer</a></p>` : ''; };
/* ---------- penger til partiene (partifinansiering.no) ---------- */
const PF = () => D.partifin;
const PFTYPE = 'Privatpersoner står med navn når de har gitt minst 100 000 kr til sammen. Mindre private bidrag vises bare som sum, fordi de viser politisk tilhørighet.';
function partyMoney(p) {
  const F = PF()?.partier?.[p]; if (!F) return '';
  const yrs = PF().aar, max = Math.max(...yrs.map(y => F.aar[y]?.sum || 0), 1);
  return `<h2 id="p-penger">Penger til partiet</h2>
  <div class="tw"><table class="mxs"><thead><tr><th>År</th><th class="n">Bidrag i alt</th><th class="n hide-s">Fra organisasjoner og selskaper</th><th class="n hide-s">Fra privatpersoner</th><th></th></tr></thead><tbody>
  ${[...yrs].reverse().map(y => { const a = F.aar[y] || { sum: 0, org: 0, priv: 0, privN: 0 }; return `<tr><td>${y}${PF().kilder[y] === 'valgår' ? ' <span class="meta">valgår</span>' : ''}</td><td class="n"><b>${money2(a.sum)}</b></td><td class="n hide-s">${money2(a.org)}</td><td class="n hide-s">${money2(a.priv)} <span class="meta">(${a.privN})</span></td><td class="hide-s" style="width:30%"><div class="dubar"><i style="width:${(100 * a.sum / max).toFixed(0)}%;background:${col(p)}"></i></div></td></tr>`; }).join('')}
  </tbody></table></div>
  ${F.topp?.length ? `<h3>Største givere ${fraTil(yrs[0], yrs.at(-1))}</h3><ul class="feed cols-2">${F.topp.slice(0, 12).map(g => `<li><div class="grow">${donorLink(g.navn)}</div><b class="n">${money2(g.sum)}</b></li>`).join('')}</ul>` : ''}
  <p class="meta">Fra <a href="${url(PF().url)}" rel="noopener">partifinansiering.no</a>, alle partiledd. ${PFTYPE}</p>`;
}
const donorLink = n => { const c = cos.find(x => coKey(x.navn) === coKey(n)), st = stockByName(n); return c ? `<a href="#org-${c.nr}">${esc(n)}</a>` : st ? `<a href="#aksje-${st.k}">${esc(n)}</a>` : esc(n); };
/** Bidrag fra et bestemt selskap eller en organisasjon (samme navn). */
const donationsBy = navn => (PF()?.givere || []).find(g => coKey(g.navn) === coKey(navn));
const donationHtml = navn => { const g = donationsBy(navn); if (!g) return ''; return su(sec('s-pf', 'Bidrag til partier', `<p>Har gitt <b>${money2(g.sum)}</b> til politiske partier ${PF().aar[0]}–${PF().aar[PF().aar.length - 1]}.</p><ul class="feed">${Object.entries(g.partier).sort((a, b) => b[1] - a[1]).map(([p, s]) => `<li><div class="grow"><a href="#parti-${p}">${dot(p)}${esc(pname(p))}</a></div><b class="n">${money2(s)}</b></li>`).join('')}</ul><p class="meta">Fra <a href="${url(PF().url)}" rel="noopener">partifinansiering.no</a>. Koblet på navn.</p>`), money2(g.sum)); };
function moneyView() {
  const F = PF(); const v = $('v-money');
  if (!F) { v.innerHTML = '<h1>Penger til partiene</h1><p class="empty">Data mangler.</p>'; return; }
  const yrs = F.aar, last = yrs[yrs.length - 1], ps = PORDER().filter(p => F.partier[p]);
  const tot = y => ps.reduce((a, p) => a + (F.partier[p].aar[y]?.sum || 0), 0), max = Math.max(...ps.map(p => F.partier[p].aar[last]?.sum || 0), 1);
  v.innerHTML = `<h1>Penger til partiene</h1><p class="lede">Partiene må melde fra om bidrag de får fra selskaper, organisasjoner og privatpersoner. Her ser du hvem som gir mest, og til hvem.</p>
  <div class="kpis"><div><b>${money2(tot(last))}</b><span>til stortingspartiene i ${last}</span></div><div><b>${nf(F.givere.length)}${F.givere.length >= 400 ? '+' : ''}</b><span>givere med navn</span></div><div><b>${fraTil(yrs[0], last)}</b><span>${yrs[0] === last ? 'er året med data' : 'er årene med data'}</span></div></div>
  <div class="cols2"><section class="block"><div class="bh"><h2>Bidrag per parti, ${last}</h2></div>${ps.sort((a, b) => (F.partier[b].aar[last]?.sum || 0) - (F.partier[a].aar[last]?.sum || 0)).map(p => { const a = F.partier[p].aar[last] || { sum: 0 }; return `<div class="rrow"><a href="#parti-${p}">${dot(p)}${esc(PNICK(p))}</a><div class="dubar"><i style="width:${(100 * a.sum / max).toFixed(0)}%;background:${col(p)}"></i></div><b class="n">${kr(a.sum)}</b></div>`; }).join('')}
  <p class="meta">${F.kilder[last] === 'valgår' ? 'Valgår: bidrag meldt fortløpende.' : 'Hele året.'} Alle partiledd (sentralt, fylke, kommune og ungdom).</p></section>
  <section class="block"><div class="bh"><h2>Største givere ${fraTil(yrs[0], last)}</h2></div><ul class="feed">${F.givere.slice(0, 25).map(g => `<li><div class="grow">${donorLink(g.navn)}<div class="meta">${Object.entries(g.partier).sort((a, b) => b[1] - a[1]).map(([p, s]) => `${dot(p)}${esc(short(p))} ${kr(s)}`).join(' · ')}</div></div><b class="n">${kr(g.sum)}</b></li>`).join('')}</ul></section></div>
  <p class="meta">Kilde: <a href="${url(F.url)}" rel="noopener">partifinansiering.no</a> (Kommunal- og distriktsdepartementet og SSB). ${PFTYPE}</p>`;
}

/* ---------- børsen: ren oversikt og alle selskaper ---------- */
const MKT = { 'Oslo Børs': 'Oslo Børs', 'Euronext Expand': 'Expand', 'Euronext Growth': 'Growth' };
function bourseView() {
  const L = D.innside || [], F = D.flagging || [];
  const sum = l => l.reduce((a, x) => a + (x.ver || 0), 0), listed = [...stocks.values()].filter(s => s.notert);
  $('ok').innerHTML = `<a href="#borsselskaper"><b>${listed.length}</b><span>selskaper på børsen</span></a><a href="#innside"><b>${kr(sum(L.filter(x => x.k === 'K')))}</b><span>kjøpt av innsidere, 60 dager</span></a><a href="#innside"><b>${kr(sum(L.filter(x => x.k === 'S')))}</b><span>solgt av innsidere</span></a><a href="#storeeiere"><b>${F.length}</b><span>flaggemeldinger, 90 dager</span></a>`;
  const grp = new Map();
  for (const x of L) if (x.ver && (x.k === 'K' || x.k === 'S')) { const k = `${x.navn || ''}|${x.via || ''}|${x.sel}|${x.k}`, g = grp.get(k) || { ...x, sum: 0, n: 0 }; g.sum += x.ver; g.n++; if (x.d > g.d) g.d = x.d; grp.set(k, g); }
  const row = x => `<li>${avatar(x.navn ? ['ins:' + slug(x.navn)] : [], x.navn || '?')}<div class="grow">${hvemHandlet(x)}<div class="meta">${stockLink(x.sel)}${x.rolle ? ' · ' + esc(x.rolle) : ''}${x.n > 1 ? ` · ${x.n} handler` : ''}</div></div><b class="n">${kr(x.sum)}</b></li>`;
  const top = k => [...grp.values()].filter(x => x.k === k).sort((a, b) => b.sum - a.sum).slice(0, 6);
  const own = new Map(); for (const f of F.filter(f => f.eier)) { const o = own.get(f.eier) || { eier: f.eier, sel: new Set() }; o.sel.add(f.sel); own.set(f.eier, o); }
  const bk = sum(L.filter(x => x.k === 'K')), bs = sum(L.filter(x => x.k === 'S'));
  $('bKort').innerHTML = safe(() => kort([
    `Innsidere i ${new Set(L.map(x => x.sel)).size} børsselskaper har kjøpt aksjer for ${kr(bk)} kr og solgt for ${kr(bs)} kr de siste 60 dagene.`,
    bk > bs * 1.2 ? 'Det er kjøpt mer enn det er solgt. Innsidere kjenner selskapet best, og mange ser på kjøp som et tegn på tro på selskapet.' : bs > bk * 1.2 ? 'Det er solgt mer enn det er kjøpt. Salg kan ha mange grunner, for eksempel skatt eller at opsjoner er innløst.' : '',
    F.length ? `${F.length} flaggemeldinger de siste 90 dagene viser når store eiere har gått over eller under en grense.` : '',
    SHORT().filter(x => x.pst > 0).length ? `${SHORT().filter(x => x.pst > 0).length} aksjer blir shortet akkurat nå.` : '',
  ]));
  $('bourseDash').innerHTML = `<div class="cols2 even">
    ${sec('b-kjop', 'Største kjøp', `<ul class="feed">${top('K').map(row).join('')}</ul>`, '<a href="#innside">Alle</a>')}
    ${sec('b-salg', 'Største salg', `<ul class="feed">${top('S').map(row).join('')}</ul>`, '<a href="#innside">Alle</a>')}
    ${sec('b-short', 'Mest shortet', `<ul class="feed">${SHORT().filter(x => x.pst > 0).slice(0, 6).map(x => { const st = stockByName(x.navn); return `<li><div class="grow">${st ? `<a href="#aksje-${st.k}">${esc(st.navn)}</a>` : esc(title(x.navn))}<div class="meta">${x.eiere[0] ? esc(x.eiere[0][0]) + (x.eiere.length > 1 ? ` og ${x.eiere.length - 1} til` : '') : ''}</div></div><b class="n">${pct2(x.pst)}</b></li>`; }).join('')}</ul>`, '<a href="#short">Alle</a>')}
    ${sec('b-eiere', 'Mest aktive storeiere', `<ul class="feed">${[...own.values()].sort((a, b) => b.sel.size - a.sel.size).slice(0, 6).map(o => `<li><div class="grow">${ownerLink(o.eier)}<div class="meta">${[...o.sel].slice(0, 3).map(s => esc(s)).join(', ')}${o.sel.size > 3 ? ' …' : ''}</div></div><b class="n">${o.sel.size} selsk.</b></li>`).join('')}</ul>`, '<a href="#storeeiere">Alle</a>')}
  </div>`;
}
function listedView() {
  const q = $('lq').value.trim().toLowerCase(), m = $('lm').value, so = $('ls').value;
  const all = [...stocks.values()].filter(s => s.notert);
  const fin = s => { const nr = D.aksjer?.[s.tick || s.navn]?.nr; return nr ? RS(nr) : null; };
  const list = all.filter(s => (!m || s.marked === m) && (!q || (s.navn + ' ' + (s.tick || '') + ' ' + (s.bransje || []).join(' ')).toLowerCase().includes(q)))
    .sort((a, b) => so === 'inn' ? (fin(b)?.inn || -1) - (fin(a)?.inn || -1) : so === 'ins' ? b.ins.length - a.ins.length : a.navn.localeCompare(b.navn, 'nb'));
  $('lk').textContent = `${list.length} av ${all.length} selskaper`;
  $('listTable').tBodies[0].innerHTML = list.map(s => { const f = fin(s); return `<tr data-go="aksje-${s.k}"><td><a href="#aksje-${s.k}"><b>${esc(s.navn)}</b></a><div class="meta">${s.tick ? `<span class="tick">${esc(s.tick)}</span> ` : ''}${esc((s.bransje || []).join(', '))}</div></td><td class="hide-s">${esc(MKT[s.marked] || '–')}</td><td class="n">${f?.inn != null ? money2(f.inn, f.valuta) : '<span class="zero">–</span>'}</td><td class="n hide-s">${s.ins.length || '<span class="zero">0</span>'}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">Ingen treff.</td></tr>';
}

/* ---------- shortsalg (Finanstilsynet) ---------- */
const SHORT = () => D.short?.liste || [];
const shortFor = navn => SHORT().find(x => coKey(x.navn) === coKey(navn));
const pct2 = x => `${fmtNum(x, 2)} %`;
function shortBlock(st) {
  const s = shortFor(st.navn); if (!s) return '';
  return su(sec('a-short', 'Shortsalg' + term('shortsalg'), `<div class="kpis"><div><b>${pct2(s.pst)}</b><span>av aksjene er shortet (${sdate(s.d)})</span></div><div><b>${s.eiere.length}</b><span>${s.eiere.length === 1 ? 'aktør' : 'aktører'} med posisjon over 0,5 %</span></div>${s.serie.length > 2 ? `<div class="spk">${spark(s.serie.map(x => x[1]))}<span>siste år</span></div>` : ''}</div>
  ${s.eiere.length ? `<ul class="feed">${s.eiere.map(e => `<li><div class="grow">${ownerLink(e[0])}<div class="meta">siden ${sdate(e[2])}</div></div><b class="n">${pct2(e[1])}</b></li>`).join('')}</ul>` : ''}
  <p class="meta">Den som shorter, tjener på at kursen faller. Posisjoner fra 0,5 % av aksjene er offentlige. Fra <a href="${url(D.short.url)}" rel="noopener">Finanstilsynets shortregister</a>.</p>`), s.pst > 0 ? pct2(s.pst) : 'ingen nå');
}
function shortView() {
  const L = SHORT().filter(x => x.pst > 0);
  $('v-short').innerHTML = `<h1>Shortsalg</h1><p class="lede">Å shorte er å satse på at en aksje faller. Fond og selskaper må melde fra til Finanstilsynet når de shorter mer enn 0,5 % av aksjene i et norsk selskap.</p>
  <div class="kpis"><div><b>${L.length}</b><span>aksjer shortes nå</span></div><div><b>${new Set(L.flatMap(x => x.eiere.map(e => e[0]))).size}</b><span>aktører med offentlig posisjon</span></div></div>
  <div class="tw"><table class="list"><thead><tr><th>Selskap</th><th class="n">Shortet</th><th class="hide-s">Største shorter</th><th class="n hide-s">Siste år</th><th class="d">Endret</th></tr></thead><tbody>
  ${L.map(x => { const st = stockByName(x.navn); return `<tr><td>${st ? `<a href="#aksje-${st.k}"><b>${esc(st.navn)}</b></a>` : `<b>${esc(title(x.navn))}</b>`}<div class="meta">${x.eiere.length} ${x.eiere.length === 1 ? 'aktør' : 'aktører'}</div></td><td class="n"><b>${pct2(x.pst)}</b></td><td class="hide-s">${x.eiere[0] ? `${ownerLink(x.eiere[0][0])} <span class="meta">${pct2(x.eiere[0][1])}</span>` : '–'}</td><td class="n hide-s">${spark(x.serie.map(s => s[1]))}</td><td class="d">${sdate(x.d)}</td></tr>`; }).join('')}
  </tbody></table></div><p class="meta">Kilde: <a href="${url(D.short?.url || 'https://ssr.finanstilsynet.no/')}" rel="noopener">Finanstilsynets shortregister</a>, oppdatert ${D.short ? date(D.short.hentet) : '–'}.</p>`;
}
const title = s => String(s || '').toLowerCase().replace(/(^|[\s\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Asa|As|Bp|Abp|Ltd|Plc|Ii|Iii|Iv|Vi|Vii|Kml|Dnb|Tgs|Bw|Dof|Iss|Abb|Ibm|Cgi|Ikm|Cowi|Af(?= Gruppen))\b/g, x => x.toUpperCase());

/* ---------- havbruk og havfiske (Fiskeridirektoratet) ---------- */
const HAV = () => D.fiskeri?.havbruk, FLT = () => D.fiskeri?.fartoy;
const GENERIC = /^(norsk|norway|norwegian|nordic|nord|sjø|sea|fish|fisk|havbruk|aqua|holding|invest|group|the)$/i;
/** Datterselskaper med samme hovednavn (f.eks. «Grieg Seafood ASA» → «Grieg Seafood Rogaland AS»). */
const sameName = (navn, list) => { const w = String(navn).split(/\s+/)[0]; if (!w || w.length < 4 || GENERIC.test(w)) return []; const re = new RegExp('^' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'); return (list || []).filter(x => re.test(x.navn)); };
function seaBlock({ nr, navn, wide }) {
  const h = (HAV()?.eiere || []).filter(x => x.nr === nr), f = (FLT()?.eiere || []).filter(x => x.nr === nr);
  const hs = wide ? sameName(navn, HAV()?.eiere).filter(x => x.nr !== nr) : [], fs = wide ? sameName(navn, FLT()?.eiere).filter(x => x.nr !== nr) : [];
  const H = [...h, ...hs], F = [...f, ...fs]; if (!H.length && !F.length) return '';
  const sum = H.reduce((a, x) => a + x.mtb, 0), land = H.reduce((a, x) => a + (x.land || 0), 0), mat = H.reduce((a, x) => a + x.matf, 0);
  return sec('s-sea', 'Havbruk og fiske', `${H.length ? `<p>${mat ? `<b>${mat}</b> matfisktillatelser${sum ? ` med til sammen <b>${nf(sum)} tonn</b> tillatt biomasse (MTB) i sjø` : ''}${land ? `${sum ? ' og' : ' med'} <b>${nf(land)} tonn</b> på land` : ''}` : `<b>${H.reduce((a, x) => a + x.n, 0)}</b> havbrukstillatelser`}${hs.length ? ', fordelt på selskaper med samme navn' : ''}.</p>
  <ul class="feed">${H.map(x => `<li><div class="grow">${coLinkNr(x.nr, x.navn)}<div class="meta">${esc(x.fylker.join(', '))}</div></div><b class="n">${x.mtb ? nf(x.mtb) + ' t' : x.land ? nf(x.land) + ' t land' : x.n + ' till.'}</b></li>`).join('')}</ul>` : ''}
  ${F.length ? `<h3>Havfiskefartøy (28 meter og mer)</h3><ul class="feed">${F.flatMap(x => x.fartoy.map(v => `<li><div class="grow"><b>${esc(v[0])}</b><div class="meta">${esc([v[3], v[1] && v[1] + ' m', v[2] && 'bygget ' + v[2]].filter(Boolean).join(' · '))}${fs.length ? ' · ' + esc(x.navn) : ''}</div></div></li>`)).join('')}</ul>` : ''}
  <p class="meta">Kilde: Fiskeridirektoratet (akvakulturregisteret og fartøyregisteret).${wide && (hs.length || fs.length) ? ' Datterselskaper er funnet på navn og kan være ufullstendig.' : ''}</p>`);
}
const coLinkNr = (nr, navn) => `<a href="#org-${esc(nr)}">${esc(navn)}</a>`;
function seaView() {
  const H = HAV()?.eiere || [], F = FLT()?.eiere || [];
  const totMtb = H.reduce((a, x) => a + x.mtb, 0);
  $('v-sea').innerHTML = `<h1>Havbruk og fiske</h1><p class="lede">Retten til å drive oppdrett og fiske er begrenset av staten og verdt milliarder. Her ser du hvem som har tillatelsene til oppdrett av matfisk, og hvem som eier havfiskeflåten.</p>
  <div class="kpis"><div><b>${nf(H.reduce((a, x) => a + x.matf, 0))}</b><span>matfisktillatelser</span></div><div><b>${totMtb >= 1e6 ? fmtNum(totMtb / 1e6, 2) + ' mill. tonn' : nf(totMtb) + ' tonn'}</b><span>tillatt biomasse i sjø (MTB)${term('mtb')}</span></div><div><b>${nf(FLT()?.n || 0)}</b><span>fartøy på 28 meter og mer</span></div></div>
  <div class="cols2 even">
  <section class="block"><div class="bh"><h2>Største oppdrettere i sjø</h2></div><ul class="feed">${H.filter(x => x.mtb).slice(0, 25).map((x, i) => `<li><span class="rank">${i + 1}</span><div class="grow">${coLinkNr(x.nr, x.navn)}<div class="meta">${x.matf} tillatelser · ${esc(x.fylker.slice(0, 3).join(', '))}${x.fylker.length > 3 ? ' …' : ''}</div><div class="dubar"><i style="width:${(100 * x.mtb / (H[0]?.mtb || 1)).toFixed(0)}%;background:var(--hi)"></i></div></div><b class="n">${nf(x.mtb)} t</b></li>`).join('')}</ul></section>
  <section class="block"><div class="bh"><h2>Flest havfiskefartøy</h2></div><ul class="feed">${F.slice(0, 25).map((x, i) => `<li><span class="rank">${i + 1}</span><div class="grow">${coLinkNr(x.nr, x.navn)}<div class="meta">${esc(x.fartoy.map(v => v[0]).join(', '))}</div></div><b class="n">${x.fartoy.length}</b></li>`).join('')}</ul></section></div>
  <p class="meta">MTB (maksimalt tillatt biomasse) er hvor mye fisk et selskap kan ha i sjøen samtidig. Landbaserte anlegg holdes utenfor rangeringen og vises på selskapssidene. Konsernene eier ofte tillatelsene gjennom flere datterselskaper. Fartøy eid av privatpersoner er ikke med. Kilde: Fiskeridirektoratet, oppdatert ${D.fiskeri?.havbruk ? date(D.fiskeri.havbruk.hentet) : '–'}.</p>`;
}

/* ---------- støtte fra det offentlige til bedrifter (Støtteregisteret) ---------- */
// Oversikten er én fil. Tildelingene til hvert selskap ligger i hundre små filer etter de to siste sifrene i org.nr.
let STO = null, stoP = null; const STOB = new Map();
const SGR = [['Tilskudd', 'Penger selskapet får, ofte til et bestemt prosjekt.'], ['Skattelettelser', 'Skatt og avgift selskapet slipper å betale. Det er ikke penger det får.'], ['Garantier', 'Det offentlige lover å betale hvis selskapet ikke kan. Som regel blir ingenting betalt ut.'], ['Lån og annet', 'Beløpet er ofte en øvre ramme, ikke det som er betalt ut.']];
const SS = { g: 0, q: '', n: 10 };
async function loadStotte() {
  if (STO) return STO; if (!D.stotte && !D.stotteInfo) return null;
  stoP ||= (D.stotte ? Promise.resolve(D.stotte) : fetch('stotte.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null))).catch(() => null);
  const x = await stoP; if (!x?.mott) { stoP = null; return null; }
  x.by = new Map(x.mott.map(r => [r[0], r])); return (STO = x);
}
/** Alt om ett selskap: { r: raden i oversikten, x: [summer, antall, antall med intervall, tildelinger] }. */
async function stotteFor(nr) {
  if (!/^\d{9}$/.test(nr || '') || !(await loadStotte())) return null; const k = nr.slice(-2);
  if (D.stotteInfo?.biter) { if (!STOB.has(k)) STOB.set(k, fetch(`stotte/${k}.json`, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => { STOB.delete(k); return {}; })); const x = (await STOB.get(k))[nr]; if (x) return { x }; }
  const r = STO.by.get(nr); return r ? { x: [r.slice(2, 6).map(b => b * 1000), r[6], r[7], []] } : null;
}
const eur = (a, b) => `${nf(a / 1000)}${b ? `–${nf(b / 1000)}` : ''} tusen euro`;
function stotteHtml({ x: [s, n, iv, L] }) {
  const sum = s.map((b, i) => [SGR[i][0], b]).filter(([, b]) => b), hva = r => STO.hva[r[2]]?.[0] || SGR[r[3]][0];
  const li = r => `<li><span>${esc(hva(r))}<span class="meta">${esc([STO.giver[r[1]]?.[0], SGR[r[3]][0].toLowerCase(), r[0] && date(r[0])].filter(Boolean).join(', '))}${r[7] > 1 ? `. ${r[4] >= 1e7 ? 'Ført to ganger i registeret, telt én gang' : `${r[7]} like tildelinger`}` : ''}</span></span><b class="n">${r[4] ? money2(r[4]) : eur(r[5], r[6])}</b></li>`;
  return `<p>${sum.length ? sum.map(([l, b]) => `${esc(l)}: <b>${money2(b)}</b>`).join('. ') + '.' : ''}${iv ? ` ${pl(iv, 'tildeling er', 'tildelinger er')} bare oppgitt som et intervall og ikke med i summen.` : ''}</p>
  ${L.length ? `<ul class="rapl sakm tema">${L.slice(0, 5).map(li).join('')}</ul>${L.length > 5 ? `<details class="kd1"><summary>Vis ${L.length - 5} til</summary><ul class="rapl sakm tema">${L.slice(5).map(li).join('')}</ul></details>` : ''}${n > L.reduce((a, r) => a + (r[4] >= 1e7 ? 1 : r[7] || 1), 0) ? `<p class="meta">De ${L.length} største av ${nf(n)} tildelinger.</p>` : ''}` : ''}
  <p class="meta">Gjelder selskapet selv, ikke datterselskaper. Kilde: <a href="https://stotte.brreg.no/" rel="noopener">Støtteregisteret</a>. Mindre støtte er ikke alltid meldt inn. <a href="#stotte">Se hvem som får mest</a>.</p>`;
}
async function fillStotte(box, nr) {
  const want = location.hash, x = await stotteFor(nr).catch(() => null); if (!x || location.hash !== want || !$(box)) return;
  const mest = x.x[0].map((b, i) => [b, SGR[i][0]]).sort((a, b) => b[0] - a[0])[0];
  $(box).innerHTML = su(sec('s-stotte', 'Støtte fra det offentlige', stotteHtml(x) + `<p><a href="#penger-${nr}">Følg pengene til eierne og partiene</a></p>`), mest?.[0] ? money2(mest[0]) : '');
  safe(accAll);
}
const stLenke = (nr, navn) => { const st = stockByName(navn, nr); return `<a href="#${st ? 'aksje-' + st.k : 'org-' + String(nr).replace(/\D/g, '')}">${esc(navn)}</a>`; };
async function stotteView() {
  const v = $('v-stotte'); if (!v.dataset.ok) v.innerHTML = '<p class="loading">Henter Støtteregisteret …</p>';
  const S = await loadStotte(); if (location.hash !== '#stotte') return;
  if (!S) { v.innerHTML = '<h1>Støtte til bedrifter</h1><p>Støtteregisteret er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  v.dataset.ok = '1'; const t = S.giver.reduce((a, g) => a + g[1], 0), giv = [...S.giver].filter(g => g[1] >= 1e6 && g[0] !== 'Ikke oppgitt').sort((a, b) => b[1] - a[1]), hva = S.hva.filter(h => h[0] && h[2] >= 1e7).sort((a, b) => b[2] - a[2]);
  const gLi = g => `<li><span>${esc(g[0])}<span class="meta">${pl(g[5], 'tildeling', 'tildelinger')} i alt</span></span><b class="n">${money2(g[1])}</b></li>`, hLi = h => `<li><span>${esc(h[0])}<span class="meta">${esc(S.giver[h[1]]?.[0] || '')}</span></span><b class="n">${money2(h[2])}</b></li>`;
  const mer = (L, n, f) => `<ul class="rapl sakm tema">${L.slice(0, n).map(f).join('')}</ul>${L.length > n ? `<details class="kd1"><summary>Vis ${Math.min(40, L.length - n)} til</summary><ul class="rapl sakm tema">${L.slice(n, n + 40).map(f).join('')}</ul></details>` : ''}`;
  v.innerHTML = `<h1>Hvem får støtte fra det offentlige?</h1><p class="lede">Stat, fylker og kommuner må melde inn støtten de gir til bedrifter. Vi har gått gjennom alle ${nf(S.n)} tildelingene og lagt dem sammen for hvert selskap.</p>
  <p>${nf(S.mottakere)} selskaper og organisasjoner har fått støtte. ${money2(t)} av den er tilskudd, altså penger rett til bedriften.</p>
  <div class="row"><input type="search" id="stQ" placeholder="Finn et selskap" aria-label="Finn et selskap" value="${esc(SS.q)}" autocomplete="off"><select id="stG" aria-label="Hva slags støtte">${SGR.map(([l], i) => `<option value="${i}"${SS.g === i ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
  <section class="block"><div class="bh"><h2 id="stH"></h2></div><p class="meta" id="stM"></p><div id="stL" class="nofold" aria-live="polite"></div></section>
  <div id="stP"></div>
  <section class="block"><div class="bh"><h2>De som deler ut mest i tilskudd</h2></div>${mer(giv, 8, gLi)}</section>
  ${hva.length ? `<section class="block"><div class="bh"><h2>Hva pengene går til</h2></div><p class="meta">Ordningene med mest tilskudd.</p>${mer(hva, 10, hLi)}</section>` : ''}
  <p class="meta">Kilde: <a href="https://stotte.brreg.no/" rel="noopener">Støtteregisteret</a> hos Brønnøysundregistrene, lest ${esc(date(S.hentet || D.hentet, true))}. Reglene for hva som må meldes, er endret flere ganger, så årene kan ikke sammenlignes. ${S.dobbelt ? `${pl(S.dobbelt, 'stor tildeling står', 'store tildelinger står')} to ganger i registeret med samme dato og beløp. Vi teller dem én gang. ` : ''}Privatpersoner og enkeltpersonforetak er ikke med. Listen viser selskaper med minst ${money2(S.grense)} i alt, men du finner mindre støtte på siden til hvert selskap.</p>`;
  stotteList(); stottePol();
}
function stotteList() {
  const el = $('stL'); if (!el || !STO) return; const q = SS.q.trim().toLowerCase(), k = 2 + SS.g;
  $('stH').textContent = ['Har fått mest i tilskudd', 'Har spart mest i skatt og avgift', 'Har de største garantiene', 'Har de største lånene og rammene'][SS.g]; $('stM').textContent = SGR[SS.g][1];
  const R = STO.mott.filter(r => r[k] > 0 && (!q || r[1].toLowerCase().includes(q) || r[0] === q.replace(/\s/g, ''))).sort((a, b) => b[k] - a[k]);
  el.innerHTML = R.length ? `<ul class="rapl sakm tema">${R.slice(0, SS.n).map(r => `<li><span>${stLenke(r[0], r[1])}<span class="meta">${SS.g === 0 && STO.giver[r[8]] ? `Mest fra ${esc(STO.giver[r[8]][0])}` : pl(r[6], 'tildeling', 'tildelinger')}</span></span><b class="n">${money2(r[k] * 1000)}</b></li>`).join('')}</ul>${R.length > SS.n ? `<p><button type="button" class="linkbtn" data-stmer>Vis ${nf(Math.min(100, R.length - SS.n))} til av ${nf(R.length)}</button></p>` : ''}` : '<p class="empty">Ingen treff i listen. Mindre støtte står på siden til selskapet.</p>';
}
/** Selskaper som har fått tilskudd, og som også har gitt penger til et parti eller har en politiker som eier eller sitter i styret. */
function stotteBand(g) {
  const ut = [];
  for (const r of STO.mott) { if (r[2] < 1000) break; const n = g.nodes.get('c-' + r[0]); if (!n) continue;
    const L = g.adj.get(n.key), gitt = L.filter(e => e.k === 'bidrag' && e.a === n), pol = L.filter(e => ['rolle', 'aksje', 'oppgitt', 'eide'].includes(e.k) && e.a.t === 'pol'); if (gitt.length || pol.length) ut.push([r, gitt, pol, n]); }
  return ut;
}
async function stottePol() {
  const g = await proGraph(); const el = $('stP'); if (!el || location.hash !== '#stotte') return; const L = stotteBand(g); if (!L.length) return;
  const hv = { rolle: 'har en rolle i selskapet', aksje: 'har handlet aksjen', oppgitt: 'har oppgitt selskapet', eide: 'eide aksjer' };
  const li = ([r, gitt, pol, n]) => { const P = [...new Map(pol.map(e => [e.a.key, e])).values()]; return `<li><span>${stLenke(r[0], r[1])}<span class="meta">${[gitt.length && `Ga penger til ${esc(orList(gitt.map(e => short(e.b.parti || e.b.navn)), 'og'))}`, P.length && P.slice(0, 2).map(e => `<a href="${nodeHref(e.a)}">${esc(e.a.navn)}</a>${e.a.parti ? ` (${esc(short(e.a.parti))})` : ''} ${hv[e.k]}`).join(', ') + (P.length > 2 ? ` og ${P.length - 2} til` : '')].filter(Boolean).join('. ')}. <a href="#kart-${esc(n.key)}">Se i kartet</a></span></span><b class="n">${money2(r[2] * 1000)}</b></li>`; };
  el.innerHTML = `<section class="block"><div class="bh"><h2>Har fått tilskudd og har bånd til politikken</h2></div><p>Selskaper som har fått tilskudd, og som også har gitt penger til et parti eller har en politiker blant eierne eller i styret.</p><ul class="rapl sakm tema">${L.slice(0, 10).map(li).join('')}</ul>${L.length > 10 ? `<details class="kd1"><summary>Vis ${Math.min(60, L.length - 10)} til</summary><ul class="rapl sakm tema">${L.slice(10, 70).map(li).join('')}</ul></details>` : ''}<p class="meta">Listen viser bare at begge deler står i offentlige registre. Den sier ikke at det ene har noe med det andre å gjøre.</p></section>`;
}

/* ---------- olje og gass (Sokkeldirektoratet) ---------- */
const FAT = 6.29; // fat per standardkubikkmeter
const mfat = x => { const m = x * FAT; return m >= 1000 ? `${fmtNum(m / 1000, 1)} mrd. fat` : m >= 1 ? `${nf(Math.round(m))} mill. fat` : m > 0 ? 'under 1 mill. fat' : '–'; };
const OS = { q: '', o: '' };
function oljeBlock({ nr, navn, wide }) {
  const S = D.sokkel; if (!S) return ''; const w = String(navn || '').split(/\s+/)[0].toLowerCase(), self = wide && stockByName(navn, nr);
  // Børsselskapet eier ofte feltene gjennom et datterselskap med samme navn, men aldri gjennom et annet børsselskap
  const C = S.selskaper.map((c, i) => [c, i]).filter(([c]) => (nr && c.nr === nr) || (wide && w.length > 2 && !GENERIC.test(w) && c.navn.split(/\s+/)[0].toLowerCase() === w && [null, undefined, self].includes(stockByName(c.navn, c.nr)))); if (!C.length) return '';
  const ix = new Set(C.map(([, i]) => i)), F = S.felt.map(f => [f, f.e.filter(([i]) => ix.has(i)).reduce((a, [, p]) => a + p, 0)]).filter(([, p]) => p).sort((a, b) => b[0].rest * b[1] - a[0].rest * a[1]), rest = C.reduce((a, [c]) => a + c.rest, 0), dat = C.filter(([c]) => c.nr !== nr);
  const li = ([f, p]) => `<li><span>${esc(f.navn)}<span class="meta">${esc([f.st, f.omr].filter(Boolean).join(', '))}${ix.has(f.op) ? '. Driver feltet' : ''}</span></span><b class="n">${pctx(p)}</b></li>`;
  return su(sec('s-olje', 'Olje- og gassfelt', `<p>Eier andeler i ${pl(F.length, 'felt', 'felt')} på norsk sokkel${dat.length ? ` gjennom ${esc(orList(dat.map(([c]) => c.navn), 'og'))}` : ''}. ${rest > 0 ? `Andelen av det som er igjen, er ${mfat(rest)}, eller ${pctx(100 * rest / S.sum)} av hele sokkelen.` : ''}</p><ul class="rapl sakm tema">${F.slice(0, 6).map(li).join('')}</ul>${F.length > 6 ? `<details class="kd1"><summary>Vis ${F.length - 6} til</summary><ul class="rapl sakm tema">${F.slice(6).map(li).join('')}</ul></details>` : ''}<p class="meta">Kilde: <a href="https://factpages.sodir.no/" rel="noopener">Sokkeldirektoratet</a>. <a href="#oljefeltene">Se alle feltene</a>.</p>`), `${nf(F.length)} felt`);
}
function oljeView() {
  const v = $('v-olje'), S = D.sokkel; if (!S) { v.innerHTML = '<h1>Hvem eier oljen og gassen?</h1><p>Tallene er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  const pr = c => 100 * c.rest / (S.sum || 1), pet = S.selskaper.find(c => /^petoro/i.test(c.navn)), eq = S.selskaper.filter(c => /^equinor/i.test(c.navn)).reduce((a, c) => a + pr(c), 0), se = stateFor('Equinor ASA')?.andel;
  const sLi = c => `<li><span>${c.nr ? stLenke(c.nr, c.navn) : esc(c.navn)}<span class="meta">${pl(c.felt, 'felt', 'felt')}${c.op ? `, driver ${nf(c.op)}` : ''}</span></span><b class="n">${pctx(pr(c))}</b></li>`, omr = [...new Set(S.felt.map(f => f.omr))].filter(Boolean);
  v.innerHTML = `<h1>Hvem eier oljen og gassen?</h1><p class="lede">Selskapene eier feltene sammen, og staten bestemmer hvem som får være med. Her ser du hvem som eier hva, og hvor mye som er igjen.</p>
  ${pet && eq && se ? `<p>Staten eier ${pctx(pr(pet))} av det som er igjen, direkte gjennom Petoro. Equinor eier ${pctx(eq)}, og staten eier ${pctx(se)} av Equinor. Til sammen er omtrent <b>${nf(Math.round(pr(pet) + eq * se / 100))} prosent</b> av oljen og gassen som er igjen i feltene, statens.</p>` : ''}
  <section class="block"><div class="bh"><h2>Eierne</h2></div><p class="meta">Andel av det som er igjen i feltene, ${mfat(S.sum)} i alt.</p><ul class="rapl sakm tema">${S.selskaper.slice(0, 10).map(sLi).join('')}</ul>${S.selskaper.length > 10 ? `<details class="kd1"><summary>Vis ${S.selskaper.length - 10} til</summary><ul class="rapl sakm tema">${S.selskaper.slice(10).map(sLi).join('')}</ul></details>` : ''}</section>
  <section class="block"><div class="bh"><h2>Feltene</h2></div><div class="row"><input type="search" id="olQ" placeholder="Finn et felt eller en eier" aria-label="Finn et felt eller en eier" value="${esc(OS.q)}" autocomplete="off"><select id="olO" aria-label="Havområde"><option value="">Hele sokkelen</option>${omr.map(o => `<option${OS.o === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div><div id="olL" aria-live="polite"></div></section>
  <p class="meta">Olje, gass og andre produkter er regnet om til fat olje. Ressursene er Sokkeldirektoratets anslag per ${esc(date(S.per))}. Funn som ikke er bygget ut, er ikke med. Kilde: <a href="https://factpages.sodir.no/" rel="noopener">Sokkeldirektoratet</a> (NLOD).</p>`;
  oljeList();
}
function oljeList() {
  const el = $('olL'), S = D.sokkel; if (!el || !S) return; const q = OS.q.trim().toLowerCase();
  const R = S.felt.filter(f => (!OS.o || f.omr === OS.o) && (!q || (f.navn + ' ' + f.e.map(([i]) => S.selskaper[i].navn).join(' ')).toLowerCase().includes(q)));
  const rad = f => `<details class="kd1 olf"><summary><span>${esc(f.navn)}<span class="meta">${esc([f.st, f.omr, f.op != null && `drives av ${S.selskaper[f.op].navn}`].filter(Boolean).join(', '))}</span></span><b class="n">${mfat(f.rest)}</b></summary><ul class="rapl sakm">${f.e.map(([i, p]) => { const c = S.selskaper[i]; return `<li><span>${c.nr ? stLenke(c.nr, c.navn) : esc(c.navn)}</span><b class="n">${pctx(p)}</b></li>`; }).join('')}</ul>${f.funn || f.inv ? `<p class="meta">${[f.funn && `Funnet i ${f.funn}.`, f.inv && `Selskapene venter å investere ${money2(f.inv * 1e6)} til i feltet.`].filter(Boolean).join(' ')}</p>` : ''}</details>`;
  el.innerHTML = R.length ? R.slice(0, 20).map(rad).join('') + (R.length > 20 ? `<details class="kd1"><summary>Vis ${R.length - 20} til</summary>${R.slice(20).map(rad).join('')}</details>` : '') : '<p class="empty">Ingen treff.</p>';
}
/* ---------- offentlige kontrakter (TED) ---------- */
let KON = null, konP = null; const KO2 = { q: '', v: 'lev', n: 10 };
async function loadKon() {
  if (KON) return KON; if (!D.kontrakter && !D.kontraktInfo) return null;
  konP ||= (D.kontrakter ? Promise.resolve(D.kontrakter) : fetch('kontrakter.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null))).catch(() => null);
  const x = await konP; if (!x?.rader) { konP = null; return null; }
  x.levNr = new Map(x.lev.map((l, i) => [l[0], i]).filter(([k]) => k)); return (KON = x);
}
const tedUrl = id => `https://ted.europa.eu/en/notice/-/detail/${encodeURIComponent(id)}`;
const konLev = l => /^\d{9}$/.test(l[0]) ? stLenke(l[0], l[1]) : esc(l[1]);
/** Kontraktene til ett selskap: { l: leverandøren, R: kunngjøringene }. */
function konFor(nr) { const i = nr ? KON?.levNr.get(String(nr).replace(/\s/g, '')) : null; return i == null ? null : { l: KON.lev[i], R: KON.rader.filter(r => r[4].includes(i)) }; }
/** r[8] = beløpet i kunngjøringen stemmer ikke med de andre tallene i den, og er trolig en skrivefeil. */
const konVerdi = r => r[5] ? money2(r[5] * 1000) : r[8] ? 'usikkert beløp' : 'ikke oppgitt';
const konRad = (r, medLev = false) => `<li><span><a href="${tedUrl(r[0])}" rel="noopener">${esc(r[2] || 'Kontrakt')}</a><span class="meta">${esc(KON.kjop[r[3]][1])}, ${sdate(r[1])}${r[6] ? ', rammeavtale' : ''}${medLev ? `. Gikk til ${r[4].slice(0, 3).map(i => konLev(KON.lev[i])).join(', ')}${r[4].length > 3 ? ` og ${r[4].length - 3} til` : ''}` : r[4].length > 1 ? `. Delt på ${r[4].length + r[7]} leverandører` : ''}</span></span><b class="n">${konVerdi(r)}</b></li>`;
function konHtml({ l, R }) {
  const kj = new Map(); for (const r of R) kj.set(r[3], (kj.get(r[3]) || 0) + 1); const top = [...kj].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i]) => KON.kjop[i][1]);
  return `<p>Har fått ${pl(l[2], 'stor kontrakt', 'store kontrakter')} siden ${esc(date(KON.fra))}, blant annet fra ${esc(orList(top, 'og'))}.${l[3] ? ` Kontraktene selskapet har alene, er verdt <b>${money2(l[3] * 1000)}</b>.` : ''}</p><ul class="rapl sakm tema">${R.slice(0, 5).map(r => konRad(r)).join('')}</ul>${R.length > 5 ? `<details class="kd1"><summary>Vis ${Math.min(40, R.length - 5)} til</summary><ul class="rapl sakm tema">${R.slice(5, 45).map(r => konRad(r)).join('')}</ul></details>` : ''}<p class="meta">Verdien er den oppdragsgiveren har oppgitt for hele kontrakten. Bare kontrakter over EØS-terskelen er med. Kilde: <a href="https://ted.europa.eu/" rel="noopener">TED</a>. <a href="#kontrakter">Se hvem som får mest</a>${D.anbudInfo || D.anbud ? `, eller <a href="${konkId(l)}">når avtalene går ut</a> (Pro)` : ''}.</p>`;
}
async function fillKon(box, nr) {
  const want = location.hash; if (!nr || !(await loadKon())) return; const k = konFor(nr); if (!k || location.hash !== want || !$(box)) return;
  $(box).innerHTML = su(sec('s-kon', 'Offentlige kontrakter', konHtml(k) + `<p><a href="#penger-${esc(k.l[0])}">Følg pengene til eierne og partiene</a></p>`), pl(k.l[2], 'kontrakt', 'kontrakter'));
  safe(accAll);
}
async function kontraktView() {
  const v = $('v-kontrakter'); if (!v.dataset.ok) v.innerHTML = '<p class="loading">Henter kontraktene …</p>';
  const K = await loadKon(); if (location.hash !== '#kontrakter') return;
  if (!K) { v.innerHTML = '<h1>Offentlige kontrakter</h1><p>Kontraktene er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  v.dataset.ok = '1'; const uten = K.rader.filter(r => !r[5] && !r[8]).length, usikre = K.rader.filter(r => r[8]).length;
  v.innerHTML = `<h1>Hvem får de offentlige kontraktene?</h1><p class="lede">Når staten og kommunene kjøper for store beløp, må de fortelle hvem som vant. Her er alle kunngjøringene samlet.</p>
  <p>${nf(K.n)} kunngjøringer siden ${esc(date(K.fra))}, fra ${nf(K.kjop.length)} oppdragsgivere til ${nf(K.lev.length)} leverandører.</p>
  ${D.anbud || D.anbudInfo ? '<p>Selger du til det offentlige? <a href="#anbud">Se åpne anbud og hvilke kontrakter som snart går ut</a>.</p>' : ''}
  <div class="row"><input type="search" id="koQ" placeholder="Finn et selskap, en oppdragsgiver eller en kontrakt" aria-label="Finn et selskap, en oppdragsgiver eller en kontrakt" value="${esc(KO2.q)}" autocomplete="off"><select id="koV" aria-label="Hva du vil se">${[['lev', 'Selskaper'], ['kjop', 'Oppdragsgivere'], ['rad', 'Nyeste kontrakter'], ['stor', 'Største kontrakter']].map(([k, l]) => `<option value="${k}"${KO2.v === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
  <section class="block"><div class="bh"><h2 id="koH"></h2></div><p class="meta" id="koM"></p><div id="koL" class="nofold" aria-live="polite"></div></section>
  <div id="koP"></div>
  <p class="meta">Kilde: <a href="https://ted.europa.eu/" rel="noopener">TED (Tenders Electronic Daily)</a>, © Den europeiske union, lest ${esc(date(K.hentet || D.hentet, true))}. Verdien er det oppdragsgiveren selv har oppgitt. For rammeavtaler er det ofte et tak over flere år, ikke det som faktisk blir brukt. ${usikre ? `${usikre === 1 ? 'Én kunngjøring har' : `${nf(usikre)} kunngjøringer har`} et beløp som ikke stemmer med resten av teksten eller ikke kan kontrolleres. De er ikke regnet med. ` : ''}${uten ? `${nf(uten)} mangler verdi i kroner. ` : ''}Når flere leverandører deler en kontrakt, regner vi ikke verdien med på noen av dem. Kontrakter under EØS-terskelen er ikke med. Titlene står på engelsk, som er språket i TED. Leverandører som kan være privatpersoner, vises ikke med navn.</p>`;
  kontraktList(); kontraktPol();
}
function kontraktList() {
  const el = $('koL'); if (!el || !KON) return; const q = KO2.q.trim().toLowerCase(), nr = q.replace(/\s/g, ''), hit = x => !q || x[1].toLowerCase().includes(q) || (x[0] && x[0] === nr);
  $('koH').textContent = { lev: 'Har fått mest', kjop: 'Kjøper mest', rad: q ? 'Kontrakter' : 'De nyeste kontraktene', stor: q ? 'Kontrakter' : 'De største kontraktene' }[KO2.v]; $('koM').textContent = { lev: 'Verdien av kontraktene selskapet har alene.', kjop: 'Oppgitt verdi av kontraktene.', rad: 'Trykk på en kontrakt for å lese kunngjøringen.', stor: 'Trykk på en kontrakt for å lese kunngjøringen.' }[KO2.v];
  const erRad = KO2.v === 'rad' || KO2.v === 'stor', R = erRad ? KON.rader.filter(r => !q || (r[2] + ' ' + KON.kjop[r[3]][1] + ' ' + r[4].map(i => KON.lev[i][1]).join(' ')).toLowerCase().includes(q)).sort((a, b) => KO2.v === 'stor' ? b[5] - a[5] : 0) : [...KON[KO2.v]].filter(hit).sort((a, b) => b[3] - a[3] || b[2] - a[2]);
  const li = x => `<li><span>${KO2.v === 'lev' ? konLev(x) : esc(x[1])}<span class="meta">${pl(x[2], 'kontrakt', 'kontrakter')}</span></span><b class="n">${x[3] ? money2(x[3] * 1000) : 'ikke oppgitt'}</b></li>`;
  el.innerHTML = R.length ? `<ul class="rapl sakm tema">${R.slice(0, KO2.n).map(x => erRad ? konRad(x, true) : li(x)).join('')}</ul>${R.length > KO2.n ? `<p><button type="button" class="linkbtn" data-komer>Vis ${nf(Math.min(100, R.length - KO2.n))} til av ${nf(R.length)}</button></p>` : ''}` : '<p class="empty">Ingen treff.</p>';
}
async function kontraktPol() {
  const g = await proGraph(); const el = $('koP'); if (!el || location.hash !== '#kontrakter' || !KON) return;
  const L = [...KON.lev].filter(l => l[0]).map(l => { const n = g.nodes.get('c-' + l[0]); if (!n) return null; const E = g.adj.get(n.key), gitt = E.filter(e => e.k === 'bidrag' && e.a === n), pol = [...new Map(E.filter(e => ['rolle', 'aksje', 'oppgitt', 'eide'].includes(e.k) && e.a.t === 'pol').map(e => [e.a.key, e])).values()], mo = E.filter(e => e.k === 'mote'); return gitt.length || pol.length || mo.length ? [l, gitt, pol, mo, n] : null; }).filter(Boolean).sort((a, b) => b[0][3] - a[0][3] || b[0][2] - a[0][2]);
  if (!L.length) return; const hv = { rolle: 'har en rolle i selskapet', aksje: 'har handlet aksjen', oppgitt: 'har oppgitt selskapet', eide: 'eide aksjer' };
  const li = ([l, gitt, pol, mo, n]) => `<li><span>${konLev(l)}<span class="meta">${[gitt.length && `Ga penger til ${esc(orList(gitt.map(e => short(e.b.parti || e.b.navn)), 'og'))}`, pol.length && pol.slice(0, 2).map(e => `<a href="${nodeHref(e.a)}">${esc(e.a.navn)}</a>${e.a.parti ? ` (${esc(short(e.a.parti))})` : ''} ${hv[e.k]}`).join(', ') + (pol.length > 2 ? ` og ${pol.length - 2} til` : ''), mo.length && `Har møtt ${esc(orList(mo.slice(0, 2).map(e => e.a.navn), 'og'))}`].filter(Boolean).join('. ')}. <a href="#kart-${esc(n.key)}">Se i kartet</a></span></span><b class="n">${l[3] ? money2(l[3] * 1000) : pl(l[2], 'kontrakt', 'kontrakter')}</b></li>`;
  el.innerHTML = `<section class="block"><div class="bh"><h2>Har fått kontrakter og har bånd til politikken</h2></div><p>Selskaper som også har gitt penger til et parti, har møtt en statsråd, eller har en politiker blant eierne eller i styret.</p><ul class="rapl sakm tema">${L.slice(0, 10).map(li).join('')}</ul>${L.length > 10 ? `<details class="kd1"><summary>Vis ${Math.min(60, L.length - 10)} til</summary><ul class="rapl sakm tema">${L.slice(10, 70).map(li).join('')}</ul></details>` : ''}<p class="meta">Listen viser bare at begge deler står i åpne kilder. Den sier ikke at det ene har noe med det andre å gjøre. Kontraktene er som regel lyst ut på anbud.</p></section>`;
}

/* ---------- bistand: hvor pengene går, gjennom hvem og til hva (Norad) ---------- */
// rader: [id, tittel, land eller region, formålskode, formålsgruppe, avtalepart, utfører eller -1, forvalter, beløp per år i tusen kroner]
let BIS = null, bisP = null, verdP = null; const BOM = new Map(), BS = { y: null, q: '', land: '', f: '', s: 'stor', n: 20, lq: '', ln: 20, mq: '', mg: '', mn: 20, hl: 0 };
async function loadBis() {
  if (BIS) return BIS; if (!D.bistand && !D.bistandInfo) return null;
  bisP ||= (D.bistand ? Promise.resolve(D.bistand) : fetch('bistand.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null))).catch(() => null);
  const x = await bisP; if (!x?.rader) { bisP = null; return null; }
  const sett = new Map(); x.slug = x.part.map(p => { const s = slug(p[0]) || 'ukjent', n = (sett.get(s) || 0) + 1; sett.set(s, n); return n > 1 ? `${s}-${n}` : s; });
  x.bySlug = new Map(x.slug.map((s, i) => [s, i])); x.byNr = new Map(x.part.map((p, i) => [p[2], i]).filter(([k]) => k)); x.i = x.aar.length - 1; BS.y ??= x.i;
  return (BIS = x);
}
const loadVerden = () => (verdP ||= fetch('verden.json').then(r => (r.ok ? r.json() : null)).catch(() => null));
/** Beskrivelsen av en avtale ligger i én av 64 små filer. Samme regel som bitFor i src/bistand.js. */
const bitFor = id => { let h = 0; for (const t of id) h = (h * 31 + t.codePointAt(0)) % 64; return String(h).padStart(2, '0'); };
async function bisOm(id) { const k = bitFor(id); if (!BOM.has(k)) BOM.set(k, fetch(`bistand-om/${k}.json`, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => { BOM.delete(k); return {}; })); return (await BOM.get(k))[id] || ''; }
const LANDN = { PS: 'Palestina', CD: 'DR Kongo', CG: 'Republikken Kongo', XK: 'Kosovo', CI: 'Elfenbenskysten', TL: 'Øst-Timor', CV: 'Kapp Verde', MM: 'Myanmar', SZ: 'Eswatini', BY: 'Belarus' };
const erLand = c => /^[A-Z]{2}$/.test(c), landNavn = c => erLand(c) ? LANDN[c] || land(c) : BIS?.fast?.regioner?.[c] || 'Flere land';
const bb = (r, i = BS.y) => i === 'alle' ? r[8].slice(0, BIS.aar.length).reduce((a, x) => a + x, 0) : r[8][i] || 0, tk = b => money2(b * 1000);
const bisNaar = (i = BS.y) => i === 'alle' ? `i ${BIS.aar[0]}–${BIS.aar.at(-1)}` : `i ${BIS.aar[i]}`;
/** Summerer avtaler per land, mottaker eller formål. Størst først. */
function bisSum(key, R = BIS.rader, i = BS.y) { const m = new Map(); for (const r of R) { const b = bb(r, i); if (!b) continue; const k = key(r); m.set(k, (m.get(k) || 0) + b); } return [...m].filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]); }
const bisTot = (R, i = BS.y) => R.reduce((a, r) => a + bb(r, i), 0);
const landLenke = c => erLand(c) ? `<a href="#land-${c}">${esc(landNavn(c))}</a>` : esc(landNavn(c));
/** Mottakere uten egen side: privatpersoner, og der Norad ikke har oppgitt noe navn. */
const UTENNAVN = /^(Enkeltperson|Ikke oppgitt)/;
const partLenke = i => i < 0 || !BIS.part[i] ? 'Ikke oppgitt' : UTENNAVN.test(BIS.part[i][0]) ? esc(BIS.part[i][0]) : `<a href="#mottaker-${BIS.slug[i]}">${esc(BIS.part[i][0])}</a>`;
const formalLenke = f => `<a href="#formal-${BIS.formal[f][0]}">${esc(BIS.formal[f][1])}</a>`;
const bisAarVelg = () => `<label class="bya">Vis <select data-bisaar aria-label="År">${BIS.aar.map((y, i) => `<option value="${i}"${BS.y === i ? ' selected' : ''}>${y}</option>`).reverse().join('')}<option value="alle"${BS.y === 'alle' ? ' selected' : ''}>${BIS.aar[0]}–${BIS.aar.at(-1)} samlet</option></select></label>`;
/** Liste med stolper. x = [lenke, beløp, liten tekst]. */
const bisListe = (L, n = 8, maks = 60) => { const topp = L[0]?.[1] || 1, li = x => `<li><span>${x[0]}${x[2] ? `<span class="meta">${x[2]}</span>` : ''}<i class="bst" style="--w:${Math.max(0.5, 100 * x[1] / topp).toFixed(1)}%"></i></span><b class="n">${tk(x[1])}</b></li>`; return `<ul class="rapl sakm tema bisl nofold">${L.slice(0, n).map(li).join('')}</ul>${L.length > n ? `<details class="kd1"><summary>Vis ${Math.min(maks, L.length - n)} til</summary><ul class="rapl sakm tema bisl nofold">${L.slice(n, n + maks).map(li).join('')}</ul></details>` : ''}`; };
/** Beløp per år som stolper. Årene framover er avtaler som alt er inngått. */
function bisAar(R) {
  const B = BIS, Y = [...B.aar, ...B.fram], S = Y.map((y, i) => bisTot(R, i)), topp = Math.max(...S, 1); let n = S.length; while (n > B.aar.length && S[n - 1] <= 0) n--;
  return `<ul class="yb">${S.slice(0, n).map((b, i) => `<li class="${i >= B.aar.length ? 'fr' : BS.y === 'alle' || BS.y === i ? 'on' : ''}"><span>${Y[i]}${i >= B.aar.length ? ' <small>avtalt</small>' : ''}</span><i style="--w:${Math.max(0, 100 * b / topp).toFixed(1)}%"></i><b>${tk(b)}</b></li>`).join('')}</ul>${n > B.aar.length ? `<p class="meta">Beløpene for ${B.fram[0]} og senere er avtaler som er inngått. Det kommer nye avtaler til.</p>` : ''}`;
}
/** Tittelen på avtalen. De største har fått norsk tittel; Norads egen står når avtalen åpnes. */
const bisTit = r => BIS?.fast?.titler?.[r[1]] || r[1];
/** Én avtale. Trykk åpner beskrivelsen. vis: hva som er kjent fra siden du står på og ikke trengs. */
const bisRad = (r, uten = '') => { const sek = BIS.fast?.sektorer?.[r[3]]; return `<details class="olf bav" data-bid="${esc(r[0])}"><summary><span>${esc(bisTit(r))}<span class="meta">${[uten !== 'land' && esc(landNavn(r[2])), esc(r[4] === BIS.formal.findIndex(f => f[0] === 'kjerne') ? BIS.formal[r[4]][1] : sek || BIS.formal[r[4]][1]), uten !== 'part' && r[5] >= 0 && esc(BIS.part[r[5]][0])].filter(Boolean).join('. ')}</span></span><b class="n">${tk(bb(r))}</b></summary><div class="bavb"></div></details>`; };
async function bisAapne(d) {
  const el = d.querySelector('.bavb'), r = BIS.rader.find(x => x[0] === d.dataset.bid); if (!r || el.dataset.ok) return; el.dataset.ok = '1'; const no = BIS.fast?.forklart?.[r[0]], Y = [...BIS.aar, ...BIS.fram];
  const vis = om => { el.innerHTML = `${no ? `<p>${esc(no)}</p>` : ''}${om ? `<p class="${no ? 'meta' : ''}" lang="en">${esc(om)}</p>${no ? '' : '<p class="meta">Teksten er skrevet av Norad, på engelsk.</p>'}` : no ? '' : '<p class="meta">Norad har ikke lagt ut noen beskrivelse.</p>'}
  <dl class="facts slim">${bisTit(r) !== r[1] ? `<dt>Norads tittel</dt><dd lang="en">${esc(r[1])}</dd>` : ''}<dt>Land</dt><dd>${landLenke(r[2])}</dd><dt>Formål</dt><dd>${formalLenke(r[4])}${BIS.fast?.sektorer?.[r[3]] && r[4] !== BIS.formal.findIndex(f => f[0] === 'kjerne') ? `: ${esc(BIS.fast.sektorer[r[3]].charAt(0).toLowerCase() + BIS.fast.sektorer[r[3]].slice(1))}` : ''}</dd><dt>Avtalen er med</dt><dd>${partLenke(r[5])}</dd>${r[6] >= 0 ? `<dt>Gjør arbeidet</dt><dd>${partLenke(r[6])}</dd>` : ''}<dt>Forvaltes av</dt><dd>${esc(BIS.giver[r[7]] || '')}</dd><dt>Beløp</dt><dd>${r[8].map((b, i) => b ? `${Y[i]}: ${tk(b)}${i >= BIS.aar.length ? ' (avtalt)' : ''}` : '').filter(Boolean).join('<br>')}</dd></dl>
  <p class="meta"><a href="https://resultater.norad.no/avtale/${encodeURI(r[0])}" rel="noopener">Se avtalen hos Norad</a>, nummer ${esc(r[0])}.${r[8].some(b => b < 0) ? ' Minus betyr at penger er betalt tilbake.' : ''}</p>`; };
  vis(''); if (!D.bistandInfo || D.bistandInfo.biter) { const om = await bisOm(r[0]).catch(() => ''); if (om && el.isConnected) vis(om); }
}
const bisKilde = () => `<p class="meta">Kilde: <a href="https://resultater.norad.no/" rel="noopener">Norad</a> (NLOD), lest ${esc(date(BIS.hentet || D.hentet, true))}. Tallene er offisiell norsk bistand etter OECDs regler, i løpende kroner. En avtale regnes bare til ett land, ett formål og én mottaker. Støtte som er spredt på flere land, står under regionen eller «ikke knyttet til ett land». Norad skjuler selv navn når det kan sette folk i fare, for eksempel lokale partnere i Afghanistan. Enkeltpersoner vises ikke med navn her.</p>`;
const bisTom = h => `<h1>${h}</h1><p>Tallene er ikke hentet ennå. Prøv igjen om noen timer.</p>`;

/* verdenskartet */
const BTR = [1e3, 1e4, 1e5, 5e5, 1e6], btr = b => BTR.filter(x => b >= x).length;
function verdenSvg(V, m, valgt = '') {
  let vb = `96 46 846 ${V.h - 50}`;
  if (valgt && V.midt[valgt]) { const n = (V.land[valgt].match(/-?\d+(?:\.\d+)?/g) || []).map(Number), X = n.filter((x, i) => i % 2 === 0), w = Math.min(420, Math.max(120, 2.4 * (Math.max(...X) - Math.min(...X)))), h = w * .5, [cx, cy] = V.midt[valgt]; vb = `${Math.max(0, Math.min(V.w - w, cx - w / 2)).toFixed(0)} ${Math.max(0, Math.min(V.h - h, cy - h / 2)).toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}`; }
  return `<svg class="verden${valgt ? ' vz' : ''}" viewBox="${vb}" role="img" aria-label="${valgt ? `Kartutsnitt som viser ${esc(landNavn(valgt))}` : `Verdenskart. Landene som får mest bistand fra Norge, er gulest. De samme tallene står i listen.`}">${Object.entries(V.land).map(([c, d]) => `<path d="${d}" data-c="${c}" class="${valgt ? (c === valgt ? 't5' : '') : `t${btr(m.get(c) || 0)}`}"/>`).join('')}</svg>`;
}
async function bisKart() {
  const V = await loadVerden(), el = $('biK'); if (!el || !V) return; const m = new Map(bisSum(r => r[2]));
  el.innerHTML = `${verdenSvg(V, m)}<p class="bkt" id="biT" aria-live="polite">Velg et land i kartet.</p><p class="bkl meta">${['1–10 mill.', '10–100 mill.', '100–500 mill.', '500 mill.–1 mrd.', 'over 1 mrd.'].map((t, i) => `<span><i class="t${i + 1}"></i>${t}</span>`).join('')}</p>`;
  const svg = el.querySelector('svg'), T = $('biT'); let sist = null;
  const finn = e => { const p = e.target.closest('path[data-c]'); if (p && m.get(p.dataset.c)) return p.dataset.c; const q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY; const k = q.matrixTransform(svg.getScreenCTM().inverse()), sk = svg.getScreenCTM().a; let best = null, bd = 16 / sk; for (const [c, b] of m) { const o = V.midt[c]; if (!o || b <= 0) continue; const d = Math.hypot(o[0] - k.x, o[1] - k.y); if (d < bd) { bd = d; best = c; } } return best || p?.dataset.c || null; };
  const vis = c => { if (c === sist) return; sist = c; svg.querySelector('.on')?.classList.remove('on'); if (!c) return; svg.querySelector(`[data-c="${c}"]`)?.classList.add('on'); T.innerHTML = `${m.get(c) > 0 ? landLenke(c) : esc(landNavn(c))}: ${m.get(c) > 0 ? `<b>${tk(m.get(c))}</b>` : 'ingen bistand registrert på landet'}`; };
  svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') vis(finn(e)); });
  svg.addEventListener('click', e => { const c = finn(e); if (e.pointerType === 'mouse' && c && m.get(c) > 0) location.hash = 'land-' + c; else { sist = null; vis(c); } });
}

/* hundrelappen: hvem pengene går gjennom */
function hundrelapp() {
  const B = BIS, fi = k => B.formal.findIndex(f => f[0] === k), fl = fi('flyktninger'), ad = fi('admin'), off = B.grupper.findIndex(g => g[0] === 'offentlig'), m = new Map(); let sum = 0;
  for (const r of B.rader) { const b = bb(r); if (!b) continue; const g = r[5] >= 0 ? B.part[r[5]][1] : B.grupper.length - 1, k = r[4] === ad ? 'admin' : r[4] === fl && g === off ? 'flyktninger' : g; m.set(k, (m.get(k) || 0) + b); sum += b; }
  const tekst = k => k === 'admin' ? ['Administrasjon', B.formal[ad][2]] : k === 'flyktninger' ? [B.formal[fl][1], B.formal[fl][2]] : k === off ? ['Norfund og andre offentlige i Norge', 'Statens investeringsfond Norfund, departementer og etater i Norge.'] : B.grupper[k].slice(1);
  const L = [...m].filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]).map(([k, b]) => ({ k, b, p: 100 * b / sum, t: tekst(k) })); let n = 100; for (const x of L) { x.n = Math.floor(x.p); n -= x.n; }
  for (const x of [...L].sort((a, b) => b.p % 1 - a.p % 1).slice(0, Math.max(0, n))) x.n++; return L;
}
function hundreHtml() {
  const L = hundrelapp(), v = Math.min(BS.hl, L.length - 1), blir = L.filter(x => x.k === 'admin' || x.k === 'flyktninger').reduce((a, x) => a + x.n, 0), mott = L.find(x => BIS.grupper[x.k]?.[0] === 'mottaker');
  return `<p>Bistanden går sjelden rett til landet. ${mott ? `${mott.n || 'Under 1'} av 100 kroner går til myndighetene der. ` : ''}${blir ? `${blir} av 100 kroner brukes på flyktninger i Norge og på administrasjon.` : ''}</p>
  <div class="hl" aria-hidden="true">${L.map((x, i) => `<i class="${i === v ? 'pa' : i % 2 ? 'b' : 'a'}"></i>`.repeat(x.n)).join('')}</div>
  <ul class="hll">${L.map((x, i) => `<li><button type="button" data-hl="${i}" aria-pressed="${i === v}"><b>${x.n || 'Under 1'} kr</b><span>${esc(x.t[0])}</span><span class="n">${tk(x.b)}</span></button>${i === v ? `<p class="meta">${esc(x.t[1])}</p>` : ''}</li>`).join('')}</ul>`;
}

/* oversikten */
async function bistandView() {
  const v = $('v-bistand'); if (!v.dataset.ok) v.innerHTML = '<p class="loading">Henter bistanden …</p>';
  const B = await loadBis(); if (location.hash !== '#bistand') return; if (!B) { v.innerHTML = bisTom('Hvor går bistanden?'); return; }
  v.dataset.ok = '1'; const i = BS.y, tot = bisTot(B.rader), Ld = bisSum(r => r[2]).filter(([c]) => erLand(c)), inh = (D.tall || []).find(t => t.id === 'befolkning')?.verdi, S6 = B.fast?.siden1960, ny = i === 'alle' ? B.i : i, F = bisSum(r => r[4]);
  const foer = ny > 0 ? new Map(bisSum(r => r[2], B.rader, ny - 1)) : null, naa = new Map(bisSum(r => r[2], B.rader, ny)), E = foer ? [...new Set([...foer.keys(), ...naa.keys()])].filter(erLand).map(c => [c, (naa.get(c) || 0) - (foer.get(c) || 0)]) : [], opp = E.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5), ned = E.filter(x => x[1] < 0).sort((a, b) => a[1] - b[1]).slice(0, 5);
  const enLi = ([c, d]) => `<li><span>${landLenke(c)}<span class="meta">${tk(foer.get(c) || 0)} i ${B.aar[ny - 1]}, ${tk(naa.get(c) || 0)} i ${B.aar[ny]}</span></span><b class="n">${d > 0 ? '+' : '−'}${tk(Math.abs(d))}</b></li>`;
  const fr = B.fram.map((y, k) => [y, bisTot(B.rader, B.aar.length + k)]).filter(([, b]) => b > 0), R4 = D.statsbudsjett?.rammer?.find(x => x.nr === 4);
  v.innerHTML = `<h1>Hvor går bistanden?</h1><p class="lede">Norge ga ${tk(tot)} i bistand ${bisNaar()}. Her kan du følge pengene: til hvilket land, gjennom hvem og hva de skulle brukes til.</p>
  <p>${inh > 1e6 && i !== 'alle' ? `Det er om lag ${nf(Math.round(tot * 1000 / inh / 100) * 100)} kroner per innbygger. ` : ''}${S6 ? `Siden 1960 har Norge gitt ${nf(S6.sum / 1000)} milliarder kroner.` : ''}</p>${bisAarVelg()}
  <section class="block" id="bi-land" data-open="1"><div class="bh"><h2>Landene</h2><a href="#bistandland">Se alle landene</a></div><div id="biK" class="bik"></div>${bisListe(Ld.slice(0, 6).map(([c, b]) => [landLenke(c), b, `Mest til ${esc(B.formal[bisSum(r => r[4], B.rader.filter(r => r[2] === c))[0]?.[0] ?? 0][1].toLowerCase())}`]), 6)}</section>
  <section class="block" id="bi-hl" data-open="1"><div class="bh"><h2>Av hver hundrelapp</h2><a href="#bistandmottakere">Se alle mottakerne</a></div><div id="biH">${hundreHtml()}</div></section>
  <section class="block" id="bi-formal" data-open="1"><div class="bh"><h2>Hva pengene går til</h2><a href="#bistandavtaler">Se alle avtalene</a></div>${bisListe(F.map(([f, b]) => [formalLenke(f), b, esc(B.formal[f][2])]), 8)}</section>
  <div id="biP"></div>
  ${opp.length && ned.length ? su(sec('bi-endr', 'Størst endring fra året før', `<div class="cols2 even"><div><h3>Har økt mest</h3><ul class="rapl sakm tema">${opp.map(enLi).join('')}</ul></div><div><h3>Har gått mest ned</h3><ul class="rapl sakm tema">${ned.map(enLi).join('')}</ul></div></div>`), `${B.aar[ny - 1]} til ${B.aar[ny]}`) : ''}
  ${fr.length ? `<section class="block" id="bi-fram" data-sum="${esc(tk(fr.reduce((a, x) => a + x[1], 0)))}"><div class="bh"><h2>Avtalt framover</h2></div><p>Avtaler som alt er inngått, binder opp ${fr.map(([y, b]) => `${tk(b)} i ${y}`).slice(0, 3).join(', ')}.</p>${bisListe(B.rader.map(r => [r, r[8].slice(B.aar.length).reduce((a, x) => a + x, 0)]).filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([r, b]) => [`<a href="https://resultater.norad.no/avtale/${encodeURI(r[0])}" rel="noopener">${esc(r[1])}</a>`, b, `${esc(landNavn(r[2]))}. ${r[5] >= 0 ? esc(B.part[r[5]][0]) : ''}`]), 5)}</section>` : ''}
  ${R4 ? `<section class="block" id="bi-parti" data-sum="${pl(D.statsbudsjett.partier.length, 'parti', 'partier')}"><div class="bh"><h2>Hva partiene ville i ${D.statsbudsjett.aar}</h2><a href="#budsjett-utenriks">Se budsjettet</a></div><p>Bistanden er den største delen av rammen for utenriks. Tallene viser hvor mye partiene ville endre hele rammen, sammenlignet med regjeringens forslag.</p><ul class="feed">${D.statsbudsjett.partier.map(p => [p, R4.alt[p] - R4.forslag]).sort((a, b) => b[1] - a[1]).map(([p]) => `<li><div class="grow">${dot(p)}<a href="#parti-${esc(p)}">${esc(pname(p))}</a></div><span class="n">${budDelta(R4, R4.alt[p])}</span></li>`).join('')}</ul></section>` : ''}
  ${bisKilde()}`;
  safe(accAll); bisKart(); bisMakt();
}
/** Organisasjoner som får bistand, og som også gir innspill til Stortinget, møter statsråder eller har en politiker i ledelsen. */
async function bisMakt() {
  const P = await loadPaav().catch(() => null), el = $('biP'); if (!el || location.hash !== '#bistand') return; const fnG = BIS.grupper.findIndex(g => g[0] === 'offentlig');
  const L = bisSum(r => r[5]).filter(([i]) => i >= 0 && BIS.part[i][1] !== fnG).map(([i, b]) => { const n = BIS.part[i][0], l = P ? lobbyFinn(n) : null, k = moteKey(n), mo = (D.moter?.moter || []).filter(m => m.mot.some(o => moteKey(o) === k)).length, le = BIS.ledere?.[i], pol = [...(le?.leder || []).map(p => [p, 'leder']), ...(le?.styre || []).map(p => [p, 'styreleder'])].filter(([p]) => p.rep || p.pep || p.tid); return l?.H.length || mo || pol.length ? [i, b, l, mo, pol] : null; }).filter(Boolean).slice(0, 30);
  if (!L.length) return; const li = ([i, b, l, mo, pol]) => `<li><span>${partLenke(i)}<span class="meta">${[l?.H.length && `<a href="#lobby-${esc(l.s)}">${pl(l.H.length, 'høring', 'høringer')} i Stortinget</a>`, mo && `${pl(mo, 'møte', 'møter')} med statsråder`, ...pol.map(([p, r]) => `${pLenke(p)} er ${r}`)].filter(Boolean).join('. ')}</span></span><b class="n">${tk(b)}</b></li>`;
  el.innerHTML = `<section class="block" id="bi-makt" data-sum="${pl(L.length, 'organisasjon', 'organisasjoner')}"><div class="bh"><h2>Får bistand og er med på å påvirke</h2></div><p>Organisasjoner som får penger over bistandsbudsjettet, og som også gir innspill til Stortinget eller møter statsråder.</p><ul class="rapl sakm tema nofold">${L.slice(0, 8).map(li).join('')}</ul>${L.length > 8 ? `<details class="kd1"><summary>Vis ${L.length - 8} til</summary><ul class="rapl sakm tema nofold">${L.slice(8).map(li).join('')}</ul></details>` : ''}<p class="meta">Mange av dem har fagkunnskap Stortinget ber om. Listen viser bare at begge deler står i åpne kilder.</p></section>`;
}

/* landene, mottakerne og avtalene */
async function bisListeView(v, hash, tittel, tegn) {
  if (!v.dataset.ok) v.innerHTML = '<p class="loading">Henter bistanden …</p>'; const B = await loadBis(); if (location.hash !== hash) return; if (!B) { v.innerHTML = bisTom(tittel); return; } v.dataset.ok = '1'; tegn(B);
}
const bisMer = (a, n, tot) => tot > n ? `<p><button type="button" class="linkbtn" data-bmer="${a}">Vis ${nf(Math.min(100, tot - n))} til av ${nf(tot)}</button></p>` : '';
const bistandLand = () => bisListeView($('v-bland'), '#bistandland', 'Bistand til hvert land', B => {
  const L = bisSum(r => r[2]), u = L.filter(([c]) => !erLand(c)), n = L.length - u.length;
  $('v-bland').innerHTML = `<h1>Bistand til hvert land</h1><p class="lede">${nf(n)} land fikk bistand fra Norge ${bisNaar()}. Trykk på et land for å se hva pengene gikk til.</p>
  <div class="row"><input type="search" id="blQ" placeholder="Finn et land" aria-label="Finn et land" value="${esc(BS.lq)}" autocomplete="off">${bisAarVelg()}</div><div id="blL" aria-live="polite"></div>
  <section class="block"><div class="bh"><h2>Ikke knyttet til ett land</h2></div><p>${tk(u.reduce((a, x) => a + x[1], 0))} er ikke ført på et bestemt land. Det gjelder fast støtte til FN og bankene, flyktninger i Norge, administrasjon og prosjekter i flere land.</p>${bisListe(u.map(([c, b]) => [esc(landNavn(c)), b, '']), 5)}</section>${bisKilde()}`; blListe();
});
function blListe() {
  const el = $('blL'); if (!el || !BIS) return; const q = BS.lq.trim().toLowerCase(), S6 = BIS.fast?.siden1960?.land || {}, L = bisSum(r => r[2]).filter(([c]) => erLand(c) && (!q || landNavn(c).toLowerCase().includes(q))), f = bisSum(r => r[2] + r[4]);
  const mest = new Map(); for (const [k] of f) { const c = k.slice(0, 2); if (!mest.has(c)) mest.set(c, +k.slice(2)); }
  el.innerHTML = L.length ? bisListe(L.slice(0, BS.ln).map(([c, b]) => [landLenke(c), b, `${esc(BIS.formal[mest.get(c)]?.[1] || '')}${S6[c] ? `. ${money2(S6[c] * 1e6)} siden 1960` : ''}`]), BS.ln) + bisMer('land', BS.ln, L.length) : `<p class="empty">Ingen land med det navnet fikk bistand ${bisNaar()}.</p>`;
}
const bistandMott = () => bisListeView($('v-bmott'), '#bistandmottakere', 'Hvem får pengene?', B => {
  $('v-bmott').innerHTML = `<h1>Hvem får pengene?</h1><p class="lede">Norge gir sjelden penger rett til et land. Som regel går de til en organisasjon som gjør jobben. Her er alle mottakerne.</p>
  <div class="row"><input type="search" id="bmQ" placeholder="Finn en organisasjon" aria-label="Finn en organisasjon" value="${esc(BS.mq)}" autocomplete="off"><select id="bmG" aria-label="Type mottaker"><option value="">Alle mottakere</option>${B.grupper.map((g, i) => `<option value="${i}"${BS.mg === String(i) ? ' selected' : ''}>${esc(g[1])}</option>`).join('')}</select>${bisAarVelg()}</div><p class="meta" id="bmM"></p><div id="bmL" aria-live="polite"></div>${bisKilde()}`; bmListe();
});
function bmListe() {
  const el = $('bmL'); if (!el || !BIS) return; const q = BS.mq.trim().toLowerCase(), L = bisSum(r => r[5]).filter(([i]) => i >= 0 && (!BS.mg || BIS.part[i][1] === +BS.mg) && (!q || (BIS.part[i][0] + ' ' + BIS.part[i][3]).toLowerCase().includes(q))), nl = new Map();
  for (const r of BIS.rader) if (bb(r) > 0 && erLand(r[2])) { if (!nl.has(r[5])) nl.set(r[5], new Set()); nl.get(r[5]).add(r[2]); }
  $('bmM').textContent = BS.mg ? BIS.grupper[+BS.mg][2] : ''; const le = i => { const x = BIS.ledere?.[i]?.leder?.[0]; return x ? `. Leder: ${esc(x.navn)}` : ''; };
  el.innerHTML = L.length ? bisListe(L.slice(0, BS.mn).map(([i, b]) => [partLenke(i), b, `${esc(BIS.grupper[BIS.part[i][1]][1])}${nl.get(i)?.size ? `. ${pl(nl.get(i).size, 'land', 'land')}` : ''}${le(i)}`]), BS.mn) + bisMer('mott', BS.mn, L.length) : '<p class="empty">Ingen treff.</p>';
}
const bistandAvt = () => bisListeView($('v-bavt'), '#bistandavtaler', 'Alle avtalene', B => {
  const C = bisSum(r => r[2], B.rader, 'alle').map(([c]) => c), til = C.filter(erLand).sort((a, b) => landNavn(a).localeCompare(landNavn(b), 'nb')), reg = C.filter(c => !erLand(c));
  $('v-bavt').innerHTML = `<h1>Alle avtalene</h1><p class="lede">Hver krone i bistanden er knyttet til en avtale. Søk i ${nf(B.rader.length)} av dem, og trykk for å lese hva pengene skal brukes til.</p>
  <div class="row"><input type="search" id="baQ" placeholder="Søk etter prosjekt, organisasjon eller land" aria-label="Søk i avtalene" value="${esc(BS.q)}" autocomplete="off"><select id="baL" aria-label="Land"><option value="">Alle land</option>${til.map(c => `<option value="${c}"${BS.land === c ? ' selected' : ''}>${esc(landNavn(c))}</option>`).join('')}<optgroup label="Flere land">${reg.map(c => `<option value="${esc(c)}"${BS.land === c ? ' selected' : ''}>${esc(landNavn(c))}</option>`).join('')}</optgroup></select><select id="baF" aria-label="Formål"><option value="">Alle formål</option>${B.formal.map((f, i) => `<option value="${i}"${BS.f === String(i) ? ' selected' : ''}>${esc(f[1])}</option>`).join('')}</select>${bisAarVelg()}</div><p class="meta" id="baM"></p><div id="baR" aria-live="polite"></div><p class="meta">Beskrivelsene er skrevet av Norad, de fleste på engelsk.</p>${bisKilde()}`; baListe();
});
function baListe() {
  const el = $('baR'); if (!el || !BIS) return; const w = BS.q.trim().toLowerCase().split(/\s+/).filter(Boolean), R = BIS.rader.filter(r => bb(r) && (!BS.land || r[2] === BS.land) && (!BS.f || r[4] === +BS.f) && (!w.length || w.every(x => `${bisTit(r)} ${r[1]} ${r[0]} ${landNavn(r[2])} ${r[5] >= 0 ? BIS.part[r[5]][0] + ' ' + BIS.part[r[5]][3] : ''} ${r[6] >= 0 ? BIS.part[r[6]][0] : ''} ${BIS.fast?.sektorer?.[r[3]] || ''}`.toLowerCase().includes(x)))).sort((a, b) => bb(b) - bb(a));
  $('baM').textContent = R.length ? `${pl(R.length, 'avtale', 'avtaler')}, ${money2(bisTot(R) * 1000)} ${bisNaar()}.` : '';
  el.innerHTML = R.length ? R.slice(0, BS.n).map(r => bisRad(r)).join('') + bisMer('avt', BS.n, R.length) : '<p class="empty">Ingen avtaler passer.</p>';
}

/* siden til ett land, én mottaker eller ett formål */
const bisAvtaler = (R, uten) => { const L = R.filter(r => bb(r)).sort((a, b) => bb(b) - bb(a)); return L.length ? `${L.slice(0, 10).map(r => bisRad(r, uten)).join('')}${L.length > 10 ? `<details class="kd1"><summary>Vis ${Math.min(150, L.length - 10)} til</summary>${L.slice(10, 160).map(r => bisRad(r, uten)).join('')}</details>` : ''}${L.length > 160 ? '<p class="meta"><a href="#bistandavtaler">Søk i alle avtalene</a> for å se resten.</p>' : ''}<p class="meta">Beskrivelsene er skrevet av Norad, de fleste på engelsk.</p>` : `<p class="empty">Ingen avtaler ${bisNaar()}.</p>`; };
async function bisDetalj(type, key) {
  if (type === 'land' && !/^(?:[A-Z]{2}|r\d{3})$/.test(key)) key = ''; // ukjent adresse, ikke en landkode
  const v = $('v-bdet'), hash = location.hash; if (v.dataset.key !== hash) v.innerHTML = '<p class="loading">Henter bistanden …</p>';
  const B = await loadBis(); if (location.hash !== hash) return; if (!B) { v.innerHTML = bisTom('Bistand'); return; }
  const pi = type === 'mottaker' ? B.bySlug.get(key) : -1, fi = type === 'formal' ? B.formal.findIndex(f => f[0] === key) : -1, R = B.rader.filter(r => type === 'land' ? r[2] === key : type === 'mottaker' ? r[5] === pi : r[4] === fi), S6 = type === 'land' ? B.fast?.siden1960?.land?.[key] : 0;
  const navn = type === 'land' ? key && landNavn(key) : type === 'mottaker' ? B.part[pi]?.[0] : B.formal[fi]?.[1], tilbake = { land: ['bistandland', 'Alle landene'], mottaker: ['bistandmottakere', 'Alle mottakerne'], formal: ['bistand', 'Hvor går bistanden?'] }[type], utf = type === 'mottaker' && pi >= 0 ? B.rader.filter(r => r[6] === pi) : [];
  if (!navn || (!R.length && !utf.length && !S6)) { v.innerHTML = `<h1>${type === 'land' && navn ? esc(navn) : 'Fant ikke siden'}</h1><p>Vi har ikke registrert norsk bistand her de siste årene. <a href="#${tilbake[0]}">${tilbake[1]}</a>.</p>`; return; }
  v.dataset.key = hash; const tot = bisTot(R), kf = r => type === 'land' ? r[2] : type === 'mottaker' ? r[5] : r[4], rang = bisSum(kf).filter(([k]) => type !== 'land' || erLand(k)).findIndex(([k]) => k === (type === 'land' ? key : type === 'mottaker' ? pi : fi)) + 1;
  const F = bisSum(r => r[4], R), M = bisSum(r => r[5], R).filter(([i]) => i >= 0), C = bisSum(r => r[2], R), Cl = C.filter(([c]) => erLand(c)), ny = BS.y === 'alle' ? B.i : BS.y, f0 = ny > 0 ? bisTot(R, ny - 1) : 0, n0 = bisTot(R, ny), fr = B.fram.reduce((a, y, i) => a + bisTot(R, B.aar.length + i), 0), p = pi >= 0 ? B.part[pi] : null, le = pi >= 0 ? B.ledere?.[pi] : null;
  const gk = type === 'land' ? 'l-' + key : '', andel = b => tot > 0 ? `${fmtNum(100 * b / tot, b / tot < .1 ? 1 : 0)} %` : '';
  const lede = type === 'land' ? (tot > 0 ? `Norge ga ${tk(tot)} i bistand til ${esc(navn)} ${bisNaar()}${F.length ? `, mest til ${esc(B.formal[F[0][0]][1].toLowerCase())}` : ''}.` : `Norge ga ingen bistand direkte til ${esc(navn)} ${bisNaar()}.`)
    : type === 'mottaker' ? (tot > 0 ? `Fikk ${tk(tot)} i norsk bistand ${bisNaar()}.` : `Har ingen egne avtaler ${bisNaar()}.`) : `${esc(B.formal[fi][2])} Norge brukte ${tk(tot)} på dette ${bisNaar()}.`;
  const K = [rang > 0 && type !== 'formal' ? (rang === 1 ? `${type === 'land' ? 'Ingen andre land' : 'Ingen andre'} fikk mer.` : `Nummer ${nf(rang)} på listen over ${type === 'land' ? 'landene' : 'mottakerne'} som får mest.`) : '',
    f0 > 0 && n0 > 0 ? `${B.aar[ny]}: ${n0 >= f0 ? 'opp' : 'ned'} ${tk(Math.abs(n0 - f0))} fra året før.` : '', S6 ? `Siden 1960 har landet fått ${money2(S6 * 1e6)} i alt.` : '', type === 'land' && M.length ? `Mest går gjennom ${partLenke(M[0][0])}.` : '', type === 'mottaker' && Cl.length ? `Mest brukes i ${landLenke(Cl[0][0])}.` : '', type === 'formal' && Cl.length ? `Mest går til ${landLenke(Cl[0][0])}.` : '', fr > 0 ? `${tk(fr)} er alt avtalt for ${B.fram[0]} og senere.` : ''].filter(Boolean);
  const grp = p ? esc(B.grupper[p[1]][1]) : '';
  v.innerHTML = `<a class="back" href="#${tilbake[0]}">← ${tilbake[1]}</a><div class="bdh"><div><div class="kicker">${type === 'land' ? 'Norsk bistand' : type === 'mottaker' ? grp : 'Formål'}</div><h1>${esc(navn)}</h1><p class="lede">${lede}</p><p class="pact" id="bdKn"></p></div>${type === 'land' ? '<div id="biZ"></div>' : ''}</div>
  ${p ? `<dl class="facts slim">${p[3] ? `<dt>Navn hos Norad</dt><dd>${esc(p[3])}</dd>` : ''}${le?.leder?.length ? `<dt>Leder</dt><dd>${le.leder.map(pLenke).join(' og ')}</dd>` : ''}${le?.styre?.length ? `<dt>Styreleder</dt><dd>${le.styre.map(pLenke).join(' og ')}</dd>` : ''}${p[2] ? `<dt>Org.nr.</dt><dd><a href="#org-${esc(p[2])}">${org(p[2])}</a></dd>` : ''}</dl>` : ''}
  ${kort(K)}${bisAarVelg()}${bisAar(R)}
  ${gr('Pengene',
    type !== 'formal' ? su(sec('b-formal', 'Hva pengene går til', bisListe(F.map(([f, b]) => [formalLenke(f), b, andel(b)]), 8)), F.length ? `mest til ${B.formal[F[0][0]][1].toLowerCase()}` : '') : '',
    type !== 'mottaker' ? su(sec('b-mott', 'Hvem som får pengene', bisListe(M.map(([i, b]) => [partLenke(i), b, `${andel(b)}. ${esc(B.grupper[B.part[i][1]][1])}`]), 8)), pl(M.length, 'mottaker', 'mottakere')) : '',
    type !== 'land' && C.some(([c]) => c !== 'r998') ? su(sec('b-land', 'Landene', bisListe(C.map(([c, b]) => [landLenke(c), b, andel(b)]), 8)), Cl.length ? pl(Cl.length, 'land', 'land') : pl(C.length, 'region', 'regioner')) : '',
    R.length ? su(sec('b-avt', 'Avtalene', bisAvtaler(R, type === 'land' ? 'land' : type === 'mottaker' ? 'part' : '')), pl(R.filter(r => bb(r)).length, 'avtale', 'avtaler')) : '',
    utf.some(r => bb(r)) ? su(sec('b-utf', 'Gjør arbeid i andres avtaler', `<p>Avtalen er med en annen organisasjon, men ${esc(navn)} står for gjennomføringen. Beløpene er ikke med i summen øverst.</p>${bisAvtaler(utf, '')}`), pl(utf.filter(r => bb(r)).length, 'avtale', 'avtaler')) : '')}
  <div id="bdX"></div>${bisKilde()}`;
  document.title = `${navn}: ${type === 'mottaker' ? 'får bistand fra Norge' : 'norsk bistand'} – Maktkartet`; safe(accAll); safe(kildeFold);
  if (type === 'land') loadVerden().then(V => { const z = $('biZ'); if (z && V?.land[key] && location.hash === hash) z.innerHTML = verdenSvg(V, new Map(), key); });
  bisMerOm(type, key, navn, hash, pi);
}
/** Det andre nettstedet vet om landet eller mottakeren: oljefondet, Stortinget, høringer og møter. */
async function bisMerOm(type, key, navn, hash, pi) {
  const her = () => location.hash === hash && $('bdX'); const ut = [];
  if (type === 'land') {
    const [FO, S] = await Promise.all([loadFund().catch(() => null), loadSaker().catch(() => null)]); if (!her()) return;
    const H = FO?.beholdning, sum = H?.land?.find(x => x[0] === key)?.[1], A = (H?.aksjer || []).filter(x => x[1] === key).sort((a, b) => b[2] - a[2]);
    if (sum > 0) ut.push(su(sec('b-olje', 'Oljefondet i landet', `<p>Oljefondet har investert ${money2(sum)} i ${esc(navn)}${H.dato ? ` per ${esc(date(H.dato))}` : ''}. Det er sparepenger som skal gi avkastning, ikke bistand.</p>${A.length ? `<ul class="rapl sakm tema">${A.slice(0, 6).map(x => `<li><span>${esc(x[0])}<span class="meta">Eier ${fmtNum(x[3], 2)} % av selskapet</span></span><b class="n">${money2(x[2])}</b></li>`).join('')}</ul>` : ''}<p class="meta">Kilde: Norges Bank Investment Management. <a href="#fondinvesteringer">Se alle investeringene</a>.</p>`), money2(sum)));
    const ord = { UA: 'Ukraina|ukrainsk\\p{L}*|ukrainer\\p{L}*', PS: 'Palestina|palestin\\p{L}*|Gaza|Vestbredden|UNRWA', RU: 'Russland|russisk\\p{L}*' }[key] || navn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`(?<![\\p{L}-])(?:${ord})(?![\\p{L}])`, 'iu'), sk = (S?.saker || []).filter(s => re.test(s.t)), sp = (S?.sp || []).filter(x => re.test(x[5]));
    const hvem = new Map(); for (const x of sp) if (byId[x[0]]) hvem.set(x[0], (hvem.get(x[0]) || 0) + 1); const T = [...hvem].sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (sk.length || sp.length) ut.push(su(sec('b-sp', 'Landet på Stortinget', `${T.length ? `<p>${T.length > 1 ? 'Disse har spurt regjeringen mest om landet' : 'Har spurt regjeringen om landet'}: ${T.map(([id, n]) => `<a href="#rep-${byId[id].h}">${esc(byId[id].navn)}</a> (${esc(short(byId[id].parti))}) ${n > 1 ? `${nf(n)} ganger` : 'én gang'}`).join(', ')}.</p>` : ''}${sk.length ? `<h3>Saker</h3><ul class="rapl sakl">${sk.slice(0, 6).map(s => `<li><a href="${sakLenke(s.id)}" rel="noopener">${esc(s.t)}</a><span class="meta">${s.s ? 'Avgjort' : 'Til behandling'}${s.d ? ', ' + sdate(s.d) : ''}</span></li>`).join('')}</ul>` : ''}${sp.length ? `<h3>Siste spørsmål</h3><ul class="rapl sakl">${sp.slice(0, 6).map(x => `<li><a href="${url(qUrl({ t: x[3], id: x[4] }))}" rel="noopener">${esc(cut(x[5], 170))}</a><span class="meta">${[byId[x[0]]?.navn, sdate(x[1])].filter(Boolean).map(esc).join(', ')}</span></li>`).join('')}</ul>` : ''}<p class="meta">Funnet på navnet til landet i titler og spørsmål denne stortingsperioden.</p>`), pl(sk.length + sp.length, 'treff', 'treff')));
  } else if (type === 'mottaker') {
    const P = await loadPaav().catch(() => null); if (!her()) return; const l = P ? lobbyFinn(navn) : null, g = donationsBy(navn);
    if (l?.H.length) ut.push(su(sec('b-lob', 'Innspill til Stortinget', `<p>Har deltatt i ${pl(l.H.length, 'høring', 'høringer')}.</p><ul class="rapl sakl">${[...l.H].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 6).map(h => `<li><a href="${horUrl(h.id)}" rel="noopener">${esc(h.t || 'Høring')}</a><span class="meta">${esc(h.k)}, ${sdate(h.d)}</span></li>`).join('')}</ul><p class="meta"><a href="#lobby-${esc(l.s)}">Se alle høringene</a>.</p>`), pl(l.H.length, 'høring', 'høringer')));
    ut.push(safe(() => moteBlock(navn)) || ''); if (g) ut.push(su(sec('b-gave', 'Penger til partier', `<p>Har gitt ${money2(g.sum)}: ${Object.entries(g.partier).sort((a, b) => b[1] - a[1]).map(([q, s]) => `<a href="#parti-${esc(q)}">${esc(pname(q))}</a> ${money2(s)}`).join(', ')}.</p>`), money2(g.sum)));
  }
  if (her() && ut.some(Boolean)) { $('bdX').innerHTML = gr(type === 'land' ? 'Norge og landet ellers' : 'Påvirkning i Norge', ...ut); safe(accAll); }
  const g = type === 'formal' ? null : await proGraph().catch(() => null), k = type === 'land' ? 'l-' + key : g?.bis?.get(pi), kn = $('bdKn');
  if (kn && k && g.nodes.has(k) && location.hash === hash) { kn.innerHTML = actsHtml(k); safe(proWire); }
}
/** Bistandsdelen på selskapssider, i rapporten og på organisasjonssider. */
function bisIx(navn, nr) { if (!BIS) return -1; const n9 = String(nr || '').replace(/\D/g, ''); if (n9 && BIS.byNr.has(n9)) return BIS.byNr.get(n9); if (!navn) return -1; const k = coKey(navn); if (k.length < 3) return -1; BIS.byKey ||= new Map([...BIS.part.entries()].reverse().map(([i, p]) => [coKey(p[0].replace(/\s*\([^)]*\)$/, '')), i])); return BIS.byKey.get(k) ?? -1; }
function bisHtml(i) {
  const R = BIS.rader.filter(r => r[5] === i), C = bisSum(r => r[2], R, 'alle').filter(([c]) => erLand(c)).slice(0, 5), F = bisSum(r => r[4], R, 'alle'); if (!R.length) return '';
  return `<p>Har fått ${tk(bisTot(R, 'alle'))} i norsk bistand ${bisNaar('alle')}${F.length ? `, mest til ${esc(BIS.formal[F[0][0]][1].toLowerCase())}` : ''}.${C.length ? ` Pengene er blant annet brukt i ${orList(C.map(([c]) => landLenke(c)), 'og')}.` : ''}</p><p class="meta">Kilde: <a href="https://resultater.norad.no/" rel="noopener">Norad</a>. <a href="#mottaker-${BIS.slug[i]}">Se alle avtalene</a>.</p>`;
}
async function fillBis(box, nr, navn) { const want = location.hash; if (!(await loadBis())) return; const i = bisIx(navn, nr), h = i >= 0 ? bisHtml(i) : ''; if (!h || location.hash !== want || !$(box)) return; $(box).innerHTML = su(sec('s-bis', 'Bistandspenger', h), tk(bisTot(BIS.rader.filter(r => r[5] === i), 'alle'))); safe(accAll); }
/** Tegner siden om bistand som står i adressen. */
function bisTegn() {
  const h = decodeURIComponent(location.hash).slice(1);
  if (h === 'bistand') return bistandView(); if (h === 'bistandland') return bistandLand(); if (h === 'bistandmottakere') return bistandMott(); if (h === 'bistandavtaler') return bistandAvt();
  const m = /^(land|mottaker|formal)-(.+)$/.exec(h); if (m) return bisDetalj(m[1], m[2]);
}
function bisWire() {
  if (bisWire.ok) return; bisWire.ok = 1;
  document.addEventListener('change', e => { const t = e.target; if (t.matches?.('[data-bisaar]')) { BS.y = t.value === 'alle' ? 'alle' : +t.value; const y = scrollY; Promise.resolve(bisTegn()).then(() => { document.querySelector('.view:not([hidden]) [data-bisaar]')?.focus({ preventScroll: true }); scrollTo(0, y); }); } if (t.id === 'bmG') { BS.mg = t.value; BS.mn = 20; bmListe(); } if (t.id === 'baL') { BS.land = t.value; BS.n = 20; baListe(); } if (t.id === 'baF') { BS.f = t.value; BS.n = 20; baListe(); } });
  document.addEventListener('input', e => { const t = e.target; if (t.id === 'blQ') { BS.lq = t.value; BS.ln = 20; blListe(); } if (t.id === 'bmQ') { BS.mq = t.value; BS.mn = 20; bmListe(); } if (t.id === 'baQ') { BS.q = t.value; BS.n = 20; baListe(); } });
  document.addEventListener('click', e => {
    const h = e.target.closest?.('[data-hl]'); if (h && $('biH')) { BS.hl = +h.dataset.hl; $('biH').innerHTML = hundreHtml(); $('biH').querySelector(`[data-hl="${BS.hl}"]`)?.focus({ preventScroll: true }); }
    const m = e.target.closest?.('[data-bmer]'); if (m) { const a = m.dataset.bmer, [k, f, el] = { land: ['ln', blListe, 'blL'], mott: ['mn', bmListe, 'bmL'], avt: ['n', baListe, 'baR'] }[a], b = BS[k]; BS[k] += 100; f(); $(el).querySelectorAll('li a,summary')[b]?.focus({ preventScroll: true }); }
  });
  document.addEventListener('toggle', e => { if (e.target.matches?.('details.bav[open]')) bisAapne(e.target); }, true);
}

/* ---------- ledere i staten og partienes styrer (Enhetsregisteret) ---------- */
const ES = { q: '', dep: '' };
/** Lenke til profilen når personen er en politiker vi allerede viser. */
const pLenke = p => p.rep && byId[p.rep] ? `<a href="#rep-${byId[p.rep].h}">${esc(p.navn)}</a>` : p.pep && govById[p.pep] ? `<a href="#statsrad-${hid(p.pep)}">${esc(p.navn)}</a>` : esc(p.navn);
const etLi = x => `<li><span>${esc(x.navn)}<span class="meta">${x.leder.length ? x.leder.map(pLenke).join(' og ') : 'Leder ikke registrert'}${x.styre.length ? `. Styreleder: ${x.styre.map(pLenke).join(' og ')}` : ''}</span></span><b class="n">${x.ans ? `${nf(x.ans)} ansatte` : ''}</b></li>`;
function etatView() {
  const v = $('v-etater'), E = D.styring?.etater || []; if (!E.length) { v.innerHTML = '<h1>Hvem leder staten?</h1><p>Listen er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  const deps = [...new Set(E.map(x => x.dep))].sort((a, b) => a.localeCompare(b, 'nb')), ny = [...E].filter(x => x.leder.length && x.endret).sort((a, b) => b.endret.localeCompare(a.endret)).slice(0, 8), pol = E.filter(x => [...x.leder, ...x.styre].some(p => p.rep || p.pep || p.tid));
  const tid = p => p.tid ? 'tidligere stortingsrepresentant' : p.pep ? 'statsråd' : 'stortingsrepresentant';
  v.innerHTML = `<h1>Hvem leder staten?</h1><p class="lede">Statsrådene kommer og går. Embetslederne og direktørene styrer departementene og etatene til daglig, uansett hvem som vinner valget.</p>
  <p>${nf(E.length)} departementer og etater.</p>
  <div class="row"><input type="search" id="etQ" placeholder="Finn en etat eller en leder" aria-label="Finn en etat eller en leder" value="${esc(ES.q)}" autocomplete="off"><select id="etD" aria-label="Departement"><option value="">Alle departementer</option>${deps.map(d => `<option${ES.dep === d ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
  <section class="block"><div class="bh"><h2>Etatene</h2></div><div id="etL" aria-live="polite"></div></section>
  ${pol.length ? `<section class="block"><div class="bh"><h2>Politikere i ledelsen</h2></div><ul class="rapl sakm tema">${pol.map(x => `<li><span>${esc(x.navn)}<span class="meta">${[...x.leder.map(p => [p, 'leder']), ...x.styre.map(p => [p, 'styreleder'])].filter(([p]) => p.rep || p.pep || p.tid).map(([p, r]) => `${pLenke(p)}, ${tid(p)}, er ${r}`).join('. ')}</span></span></li>`).join('')}</ul><p class="meta">Kjent igjen på navn og fødselsår.</p></section>` : ''}
  <section class="block"><div class="bh"><h2>Sist endret i registeret</h2></div><ul class="rapl sakm tema">${ny.map(x => `<li><span>${x.leder.map(pLenke).join(' og ')}<span class="meta">${esc(x.navn)}</span></span><b class="n">${sdate(x.endret)}</b></li>`).join('')}</ul><p class="meta">Datoen er når registeret ble endret. Det betyr som regel ny leder.</p></section>
  <p class="meta">Kilde: <a href="https://data.brreg.no/enhetsregisteret/oppslag/enheter" rel="noopener">Enhetsregisteret</a> (NLOD), lest ${esc(date(D.styring.hentet, true))}. Et nytt navn kan komme inn i registeret litt etter at lederen har begynt. Antall ansatte gjelder enheten som står i listen. Etater som er delt i flere enheter, har flere ansatte enn dette.</p>`;
  etatList();
}
function etatList() {
  const el = $('etL'); if (!el) return; const q = ES.q.trim().toLowerCase(), R = (D.styring?.etater || []).filter(x => (!ES.dep || x.dep === ES.dep) && (!q || (x.navn + ' ' + [...x.leder, ...x.styre].map(p => p.navn).join(' ')).toLowerCase().includes(q)));
  const er = x => /departementet$|statsministerens kontor/i.test(x.navn.replace(/\s*\([^)]*\)$/, '')), S = [...R].sort((a, b) => q || ES.dep ? er(b) - er(a) || (b.ans || 0) - (a.ans || 0) : (b.ans || 0) - (a.ans || 0));
  el.innerHTML = S.length ? `<ul class="rapl sakm tema">${S.slice(0, 20).map(etLi).join('')}</ul>${S.length > 20 ? `<details class="kd1"><summary>Vis ${S.length - 20} til</summary><ul class="rapl sakm tema">${S.slice(20).map(etLi).join('')}</ul></details>` : ''}` : '<p class="empty">Ingen treff.</p>';
}
const styreTxt = x => { const L = x.styre.filter(m => m.rolle !== 'Styremedlem'), M = x.styre.filter(m => m.rolle === 'Styremedlem'); return `<p>${[...L.map(m => `${esc(m.rolle)}: ${pLenke(m)}`), ...x.daglig.map(m => `Daglig leder: ${pLenke(m)}`)].join('. ')}.</p>${M.length ? `<p>${M.map(pLenke).join(', ')}.</p>` : ''}`; };
function partiStyre(p) {
  const x = D.styring?.partier?.[p]; if (!x) return ''; const st = x.styre.filter(m => m.rep || m.pep).length;
  return `<h2 id="p-styre">Partiets styre</h2>${styreTxt(x)}<p class="meta">${st ? `${nf(st)} av ${nf(x.styre.length)} sitter på Stortinget eller i regjeringen. ` : ''}Kilde: Enhetsregisteret${x.endret ? `, endret ${sdate(x.endret)}` : ''}. Varamedlemmer og ansattes representanter er ikke med.</p>`;
}
function partistyreView() {
  const v = $('v-partistyrer'), X = D.styring?.partier || {}, ps = PORDER().filter(p => X[p]); if (!ps.length) { v.innerHTML = '<h1>Hvem styrer partiene?</h1><p>Listen er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  v.innerHTML = `<h1>Hvem styrer partiene?</h1><p class="lede">Styret leder partiet mellom landsmøtene. Mange sitter også på Stortinget eller i regjeringen, men ikke alle.</p>
  ${ps.map(p => `<section class="block"><div class="bh"><h2>${dot(p)} ${esc(pname(p))}</h2><a href="#parti-${esc(p)}">Se partiet</a></div>${styreTxt(X[p])}</section>`).join('')}
  <p class="meta">Kilde: <a href="https://data.brreg.no/enhetsregisteret/oppslag/enheter" rel="noopener">Enhetsregisteret</a> (NLOD), lest ${esc(date(D.styring.hentet, true))}. Partiene melder selv inn endringer. Varamedlemmer og ansattes representanter er ikke med.</p>`;
}

/* ---------- hvem statsrådene møter (kalenderen på regjeringen.no) ---------- */
const MS = { q: '' };
const moteKey = o => { const k = typeof coKey === 'function' ? coKey(o) : ''; return k.length > 1 ? k : slug(o); };
/** «Energiministeren» og «Statsministeren og helse- og omsorgsministeren» → statsrådene det gjelder. */
function moteHvem(t) { const s = ' ' + String(t).toLowerCase().replace(/likesttil/g, 'likestil').replace(/utanriks/g, 'utenriks') + ' '; return govs.filter(g => { const x = g.tittel.toLowerCase().trim(); return x.length > 5 && s.includes(' ' + x + 'en '); }); }
const lobbyFinn = o => PV ? lobbyIdx(PV).byKey.get(coKey(o)) || null : null;
const moteLenke = o => { const st = stockByName(o), l = lobbyFinn(o); return st ? `<a href="#aksje-${st.k}">${esc(o)}</a>` : l ? lobLenke({ s: l.s, n: o }) : esc(o); };
const moteLi = (m, vis = 'begge') => { const G_ = moteHvem(m.hvem); return `<li><span>${vis === 'mot' ? orList(m.mot.map(moteLenke), 'og') : `${G_.length ? G_.map(g => `<a href="#statsrad-${hid(g.id)}">${esc(g.navn)}</a>`).join(' og ') : esc(m.hvem)}${vis === 'begge' ? ` ${m.v ? 'besøkte' : 'møtte'} ${orList(m.mot.map(moteLenke), 'og')}` : ''}`}<span class="meta">${G_.length && vis !== 'mot' ? esc(orList(G_.map((g, i) => i ? g.tittel.toLowerCase() : g.tittel), 'og')) + '. ' : ''}${m.v && vis !== 'begge' ? 'Besøk. ' : ''}<a href="${url(m.u)}" rel="noopener">Se kalenderen</a></span></span><b class="n">${sdate(m.d)}</b></li>`; };
function moteBlock(navn) {
  const k = moteKey(navn), L = (D.moter?.moter || []).filter(m => m.mot.some(o => moteKey(o) === k)); if (!L.length) return '';
  return su(sec('s-mote', 'Møter med statsråder', `<ul class="rapl sakm tema">${L.slice(0, 12).map(m => moteLi(m, 'hvem')).join('')}</ul><p class="meta">Fra departementenes kalender siden ${esc(date(D.moter.fra))}. Ikke alle møter står der. <a href="#moter">Se alle</a>.</p>`), pl(L.length, 'møte', 'møter'));
}
function ministerMoter(g) {
  const L = (D.moter?.moter || []).filter(m => moteHvem(m.hvem).some(x => x.id === g.id)); if (!L.length) return '';
  return su(sec('s-mote', 'Har møtt', `<ul class="rapl sakm tema">${L.slice(0, 8).map(m => moteLi(m, 'mot')).join('')}</ul>${L.length > 8 ? `<details class="kd1"><summary>Vis ${L.length - 8} til</summary><ul class="rapl sakm tema">${L.slice(8, 80).map(m => moteLi(m, 'mot')).join('')}</ul></details>` : ''}<p class="meta">Møter og besøk hos organisasjoner, selskaper og offentlige organer, fra departementets kalender siden ${esc(date(D.moter.fra))}. Ikke alle møter står der. <a href="#moter">Se alle statsrådene</a>.</p>`), pl(L.length, 'møte', 'møter'));
}
function moteView() {
  const v = $('v-moter'), M = D.moter?.moter || []; if (!M.length) { v.innerHTML = '<h1>Hvem møter statsrådene?</h1><p>Kalenderen er ikke hentet ennå. Prøv igjen om noen timer.</p>'; return; }
  const org = new Map(); for (const m of M) for (const o of m.mot) { const k = moteKey(o), x = org.get(k) || { n: 0, navn: o, hv: new Set() }; x.n++; for (const g of moteHvem(m.hvem)) x.hv.add(g.navn); org.set(k, x); }
  const T = [...org.values()].filter(x => x.n > 1).sort((a, b) => b.n - a.n || a.navn.localeCompare(b.navn, 'nb')).slice(0, 15);
  v.innerHTML = `<h1>Hvem møter statsrådene?</h1><p class="lede">Departementene legger ut en kalender med noe av det statsrådene gjør. Her er møtene og besøkene hos organisasjoner, selskaper og offentlige organer.</p>
  ${T.length ? `<section class="block"><div class="bh"><h2>Har fått flest møter</h2></div><ul class="rapl sakm tema">${T.map(x => `<li><span>${moteLenke(x.navn)}<span class="meta">${esc([...x.hv].slice(0, 3).join(', '))}${x.hv.size > 3 ? ` og ${x.hv.size - 3} til` : ''}</span></span><b class="n">${nf(x.n)}</b></li>`).join('')}</ul></section>` : ''}
  <section class="block"><div class="bh"><h2>Møtene</h2></div><div class="row"><input type="search" id="moQ" placeholder="Finn en organisasjon eller en statsråd" aria-label="Finn en organisasjon eller en statsråd" value="${esc(MS.q)}" autocomplete="off"></div><div id="moL" aria-live="polite"></div></section>
  <p class="meta">Kilde: <a href="https://www.regjeringen.no/no/aktuelt/kalender/id1330/" rel="noopener">kalenderen på regjeringen.no</a>, fra ${esc(date(D.moter.fra))}${D.moter.hentet ? `, lest ${esc(date(D.moter.hentet, true))}` : ''}. Departementene velger selv hva de legger ut, så listen er ikke fullstendig. ${nf(D.moter.antall - M.length)} andre hendelser, som taler, reiser og møter i Stortinget, er ikke med. Møter med privatpersoner vises ikke.</p>`;
  moteList();
}
function moteList() {
  const el = $('moL'); if (!el) return; const q = MS.q.trim().toLowerCase(), R = (D.moter?.moter || []).filter(m => !q || (m.hvem + ' ' + m.mot.join(' ') + ' ' + moteHvem(m.hvem).map(g => g.navn).join(' ')).toLowerCase().includes(q));
  el.innerHTML = R.length ? `<ul class="rapl sakm tema">${R.slice(0, 25).map(m => moteLi(m)).join('')}</ul>${R.length > 25 ? `<details class="kd1"><summary>Vis ${Math.min(300, R.length - 25)} til</summary><ul class="rapl sakm tema">${R.slice(25, 325).map(m => moteLi(m)).join('')}</ul></details>` : ''}` : '<p class="empty">Ingen treff.</p>';
}
function stotteWire() {
  if (stotteWire.ok) return; stotteWire.ok = 1;
  document.addEventListener('change', e => { const t = e.target; if (t.id === 'stG') { SS.g = +t.value; SS.n = 10; stotteList(); } if (t.id === 'olO') { OS.o = t.value; oljeList(); } if (t.id === 'koV') { KO2.v = t.value; KO2.n = 10; kontraktList(); } if (t.id === 'etD') { ES.dep = t.value; etatList(); } });
  document.addEventListener('input', e => { const t = e.target; if (t.id === 'stQ') { SS.q = t.value; SS.n = 10; stotteList(); } if (t.id === 'olQ') { OS.q = t.value; oljeList(); } if (t.id === 'koQ') { KO2.q = t.value; KO2.n = 10; kontraktList(); } if (t.id === 'etQ') { ES.q = t.value; etatList(); } if (t.id === 'moQ') { MS.q = t.value; moteList(); } });
  document.addEventListener('click', e => { if (e.target.closest('[data-komer]')) { const b = KO2.n; KO2.n += 100; kontraktList(); $('koL').querySelectorAll('li a')[b]?.focus({ preventScroll: true }); } if (e.target.closest('[data-stmer]')) { const b = SS.n; SS.n += 100; stotteList(); $('stL').querySelectorAll('li a')[b]?.focus({ preventScroll: true }); } });
}

/* ---------- statsbudsjettet (Stortinget og Finansdepartementet, content/statsbudsjett.json) ---------- */
// Rammene er netto i 1000 kroner. Olje og energi, skatt og utbytte er netto inntekter og står som negative tall i kilden.
// På siden vises de som inntekter med positive tall.
let BUDP = '';
const mrd1 = x => fmtNum(x / 1e6, 1).replace(/^-/, '−');
const INNT = new Set([12, 21, 22]);
/** Endring fra regjeringens forslag i ord: utgiftsrammer øker eller reduseres, inntektsrammer gir høyere eller lavere inntekt. */
function budDelta(r, x) {
  const d = x - r.forslag; if (!d) return 'uendret';
  const n = Math.abs(d), a = n >= 1e6 ? `${fmtNum(n / 1e6, 1)} mrd.` : `${nf(Math.round(n / 1e3))} mill.`;
  if (r.nr === 21) return `${a} ${d > 0 ? 'lavere' : 'høyere'}`;
  if (INNT.has(r.nr)) return `${a} ${d > 0 ? 'lavere' : 'høyere'} inntekt`;
  return `${a} ${d > 0 ? 'mer' : 'mindre'}`;
}
/** Samme endring som tall med fortegn. Pluss er mer penger til området, eller mer inntekt til staten. */
const budSign = (r, x) => (INNT.has(r.nr) ? -1 : 1) * (x - r.forslag);
const signMrd = d => !d ? '0' : Math.abs(d) < 5e4 ? 'under 0,1' : (d > 0 ? '+' : '−') + fmtNum(Math.abs(d) / 1e6, 1);
const BTABS = [['', 'Oversikt'], ['deg', 'For deg'], ['vedtatt', 'Vedtatt'], ['partiene', 'Partiene'], ['prosessen', 'Tidslinje']];
// Hverdagsord som ikke står i tekstene, så søket finner riktig side
const BORD = { kommunene: 'skole sfo sykehjem hjemmehjelp eldre eldreomsorg barnehage barnehagepris', helse: 'lege fastlege tannlege medisin psykiatri egenandel', samferdsel: 'buss tog ferge ferje trikk bil bompenger fly jernbane', 'arbeid-sosial': 'nav aap ufør uføretrygd dagpenger arbeidsledig sykmeldt sykepenger pensjon', folketrygden: 'nav aap ufør dagpenger pensjonist minstepensjon', utdanning: 'student studielån lånekassen stipend', 'innvandring-bolig': 'husleie leie boliglån startlån asyl', 'olje-energi': 'strøm strømpris strømregning', elavgift: 'strøm strømregning', 'andre-avgifter': 'bensin diesel drivstoff', motorvogn: 'bil elbil bensin diesel', 'alkohol-tobakk': 'øl vin snus røyk sigaretter', familie: 'barn barnetrygd mamma pappa permisjon foreldrepenger', skatt: 'lønn skattekort trinnskatt rik formue', trygdeavgift: 'lønn', toll: 'klær netthandel ost', mva: 'moms matpris', landbruk: 'bonde mat matpriser', justis: 'politi fengsel kriminalitet', utenriks: 'ukraina bistand', forsvar: 'militær nato ukraina', kultur: 'nrk idrett aviser', miljo: 'klima natur', fiskeri: 'oppdrett laks' };
const bText = (k, x) => `${x.navn} ${x.hva} ${BORD[k] || ''} ${x.folk.concat(x.makt).map(p => p.t).join(' ')}`.toLowerCase();
/** Søk i budsjettsidene: alle ordene må finnes. Treff i navn først, så hverdagsord, så teksten. */
function budgetSearch(q) {
  const w = q.toLowerCase().split(/\s+/).filter(x => x.length > 1); if (!w.length) return [];
  return Object.entries(BF().sider).map(([k, x]) => { const t = bText(k, x); if (!w.every(o => t.includes(o))) return null;
    const hit = x.folk.concat(x.makt).find(p => w.some(o => p.t.toLowerCase().includes(o))), n = x.navn.toLowerCase();
    return { k, x, om: hit ? hit.t : x.hva, p: w.some(o => n.includes(o)) ? 0 : w.some(o => (BORD[k] || '').includes(o)) ? 1 : 2 }; }).filter(Boolean).sort((a, b) => a.p - b.p);
}
// «For deg»: punktene med kilde fra sidene, samlet etter livssituasjon
const BLIV = [['Du har barn', ['familie', 'kommunene']], ['Du er i jobb', ['skatt', 'trygdeavgift']], ['Du er student', ['utdanning']], ['Du er pensjonist eller får trygd', ['arbeid-sosial', 'folketrygden']], ['Du trenger lege eller tannlege', ['helse']], ['Du kjører bil eller reiser kollektivt', ['samferdsel', 'motorvogn', 'andre-avgifter']], ['Du betaler strømregning', ['olje-energi', 'elavgift']], ['Du leier eller vil kjøpe bolig', ['innvandring-bolig']]];
function budgetView(tab = '') {
  const B = D.statsbudsjett, el = $('v-budget');
  if (!B) { el.innerHTML = '<h1>Statsbudsjettet</h1><p class="empty">Ikke hentet.</p>'; return; }
  if (!$('bpseg')) budgetRender(B, el);
  for (const p of el.querySelectorAll('[data-btab]')) p.hidden = p.dataset.btab !== tab;
  for (const l of el.querySelectorAll('.btabs a')) l.dataset.t === tab ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current');
  const n = BTABS.find(t => t[0] === tab); document.title = `Statsbudsjettet ${B.aar}${tab ? ': ' + n[1] : ''} – Maktkartet`;
}
function budgetRender(B, el) {
  const H = B.hovedtall, K = B.kilder, a = (k, t) => `<a href="${url(K[k].url)}" rel="noopener">${esc(t || K[k].navn)}</a>`;
  const R = B.rammer, tax = R.find(r => r.nr === 21), up = R.filter(r => !INNT.has(r.nr)).sort((x, y) => (y.vedtatt - y.forslag) - (x.vedtatt - x.forslag));
  const li = (rows, tot, max) => rows.map(([n, v, om]) => `<li><div class="grow">${bLink(BF().lenker[n], n)}${om ? `<div class="meta">${esc(om)}</div>` : ''}<div class="dubar"><i style="width:${(100 * v / max).toFixed(1)}%;background:var(--hi)"></i></div></div><b class="n">${fmtNum(v, 1)} mrd.<div class="meta">${fmtNum(100 * v / tot, 1)} %</div></b></li>`).join('');
  const list = (rows, tot, n = 6) => `<ul class="feed">${li(rows.slice(0, n), tot, rows[0][1])}</ul><details class="more"><summary>Vis resten (${rows.length - n})</summary><ul class="feed">${li(rows.slice(n), tot, rows[0][1])}</ul></details>`;
  const bruk = H.brukForslag + H.brukEndring, T = r => INNT.has(r.nr) ? -1 : 1;
  const tab = (L, id, h) => `<div class="tw"><table class="list budt" id="${id}"><thead><tr><th>${h}</th><th class="n hide-s">Forslag</th><th class="n">Vedtatt</th><th class="n">Endring</th></tr></thead><tbody>${[...L].sort((x, y) => Math.abs(y.vedtatt - y.forslag) - Math.abs(x.vedtatt - x.forslag)).map(r => { const d = budSign(r, r.vedtatt); return `<tr data-go="budsjett-${bRamme(r.nr)}"><td>${bLink(bRamme(r.nr), r.navn)}</td><td class="n hide-s" data-v="${T(r) * r.forslag}">${mrd1(T(r) * r.forslag)}</td><td class="n" data-v="${T(r) * r.vedtatt}"><b>${mrd1(T(r) * r.vedtatt)}</b></td><td class="n" data-v="${d}">${signMrd(d)}</td></tr>`; }).join('')}</tbody></table></div>`;
  const liv = BLIV.map(([t, ks]) => { const P = ks.filter(k => BF().sider[k]).flatMap(k => BF().sider[k].folk.filter(p => p.s).map(p => ({ ...p, slug: k }))); return P.length ? `<details class="more bliv"><summary>${esc(t)}</summary><ul class="blist bpts">${P.map(p => `<li>${esc(p.t)}<div class="meta">${BSTAT[p.s]} · <a href="#budsjett-${p.slug}">Les mer om ${esc(BF().sider[p.slug].navn.replace(/ mv\.$/, '').toLowerCase())}</a></div></li>`).join('')}</ul></details>` : ''; }).join('');
  el.innerHTML = `<h1>Statsbudsjettet ${B.aar}${term('statsbudsjett')}</h1><p class="lede">Hva staten skal bruke penger på neste år, hvor pengene kommer fra, og hva det betyr for deg.</p>
  <nav class="btabs" aria-label="Deler av statsbudsjettet">${BTABS.map(([t, l]) => `<a href="#statsbudsjettet${t ? '-' + t : ''}" data-t="${t}">${l}</a>`).join('')}</nav>

  <div data-btab="">
  <div class="bfind"><label for="bq">Hva lurer du på?</label><input id="bq" type="search" placeholder="For eksempel barnehage" autocomplete="off"><p class="try" id="bqtry">Prøv ${orList(['tannlege', 'diesel', 'pensjon', 'strøm'].map(w => `<button type="button" class="linkbtn" data-bq="${w}">${w}</button>`))}.</p><div id="bqout" aria-live="polite"></div></div>
  ${kort([
    `Regjeringen foreslo å bruke <b>${nf(H.utgifter)} milliarder kroner</b> i ${B.aar}. Folketrygden er den klart største utgiften.`,
    `${esc(andList(B.avtale.partier.map(pname)))} ble enige, og Stortinget vedtok rammene ${date('2026-12-07', true)}.`,
    `Kommunene fikk mest ekstra (${budDelta(up[0], up[0].vedtatt)}), så samferdsel (${budDelta(up[1], up[1].vedtatt)}).`,
    `Bruken av oljepenger økte fra ${fmtNum(H.brukForslag, 1)} til om lag ${fmtNum(bruk, 1)} milliarder kroner.`,
  ])}
  <div class="cols2 even">
  <section class="block"><div class="bh"><h2>Hva pengene går til</h2></div>${list([...B.utgifter].sort((x, y) => (x[0] === 'Alt annet') - (y[0] === 'Alt annet')), H.utgifterUtenOlje)}</section>
  <section class="block"><div class="bh"><h2>Hvor pengene kommer fra</h2></div>${list([...B.inntekter].sort((x, y) => /^Andre/.test(x[0]) - /^Andre/.test(y[0])), H.utgifterUtenOlje)}</section></div>
  <p class="meta">Trykk på en linje for å lese hva den betyr for vanlige folk og for dem med makt. Listene viser regjeringens forslag, uten oljevirksomhet og lån, fordi vi ikke har funnet det vedtatte budsjettet fordelt på denne måten. Kilde: ${a('forslag')}. Oljepengebruken er forslaget pluss økningen på ${fmtNum(H.brukEndring, 1)} mrd. i budsjettavtalen (${a('innstilling')}).</p></div>

  <div data-btab="deg" hidden>${calcHtml()}
  <section class="block"><div class="bh"><h2>Hva endrer seg for deg?</h2></div><p>Åpne det som passer. Hvert punkt er merket med om det er regjeringens forslag, budsjettavtalen eller en sats for 2027. Forslag kan ha blitt endret av Stortinget.</p>${liv}</section></div>

  <div data-btab="vedtatt" hidden><section class="block"><div class="bh"><h2>Hva Stortinget vedtok</h2></div>
  <p>Stortinget deler budsjettet i 22 rammer. Når rammene er vedtatt, kan komiteene bare flytte penger innenfor hver av dem. Tallene er milliarder kroner. De største endringene fra regjeringens forslag står øverst.</p>
  <h3>Rammer der staten bruker penger</h3>${tab(R.filter(r => !INNT.has(r.nr)), 'budTable', 'Ramme')}
  <h3>Rammer der staten får inn penger</h3>${tab(R.filter(r => INNT.has(r.nr)), 'budInn', 'Ramme')}
  <p class="meta">Alle beløp er netto: inntekter og utgifter på samme område er regnet sammen. I kilden står inntektsrammene som negative tall. Rammen for skatter og avgifter er ${fmtNum((tax.vedtatt - tax.forslag) / 1e6, 1)} milliarder lavere enn i forslaget. I avtalen mellom Ap, SV, Sp og Rødt var skatteøkningene og skattekuttene likevel omtrent like store, 3,7 milliarder hver. Kilde: ${a('vedtak')} og ${a('innstilling')}. Hentet ${date(B.hentet, true)}. Last ned <a href="data/statsbudsjettet.csv" download>statsbudsjettet.csv</a>.</p></section></div>

  <div data-btab="partiene" hidden><section class="block"><div class="bh"><h2>Hva partiene ville endret</h2></div>
  <p>Partiene legger fram egne, alternative budsjetter. Velg et parti for å se hva det ville endret i regjeringens forslag.</p>
  <div class="seg budseg" id="bpseg" role="group" aria-label="Velg parti">${B.partier.map(p => `<button type="button" data-bp="${esc(p)}" aria-pressed="false">${esc(pname(p))}</button>`).join('')}</div>
  <div id="bpout" aria-live="polite"></div>
  <details class="more"><summary>Sammenlign alle partiene i én tabell</summary><p class="meta">Milliarder kroner mer eller mindre enn regjeringens forslag. I inntektsrammene (olje og energi, skatt, utbytte) betyr pluss mer inntekt til staten.</p><div class="tw"><table class="list budm"><thead><tr><th>Ramme</th>${B.partier.map(p => `<th class="n"><abbr title="${esc(pname(p))}">${esc(p === 'FrP' ? 'Frp' : p)}</abbr></th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr><td>${bLink(bRamme(r.nr), r.navn)}</td>${B.partier.map(p => { const d = budSign(r, r.alt[p]); return `<td class="n" data-v="${d}">${Math.abs(d) < 5e4 && d ? '0,0' : signMrd(d)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></details>
  <p class="meta">Arbeiderpartiet står bak forslaget det sammenlignes med. Senterpartiet og Rødt har ingen egen kolonne i innstillingen, bare den felles avtalen med Ap og SV. Skatt på oljeselskapene er med i rammen for skatter og avgifter, men går inn i oljefondet og kan ikke brukes direkte. Begrunnelsene står i partienes merknader i ${a('innstilling', 'innstillingen')}.</p></section></div>

  <div data-btab="prosessen" hidden><section class="block"><div class="bh"><h2>Slik ble budsjettet til</h2></div>
  <ol class="btl">${B.tidslinje.map(x => `<li><div class="kicker">${date(x.d, true)}</div><h3>${esc(x.t)}</h3><p>${esc(x.om)}</p><p class="meta">Kilde for datoen: <a href="${url(x.u)}" rel="noopener">${esc(x.k)}</a></p></li>`).join('')}</ol>
  <p>Se også <a href="#oljefondet">oljefondet</a>, som dekker underskuddet, og <a href="#voteringer">hvordan representantene stemte</a> i andre saker. Alle innstillingene ligger hos ${a('oversikt')}.</p></section></div>`;
  $('bpseg').addEventListener('click', e => { const b = e.target.closest('[data-bp]'); if (b) { BUDP = b.dataset.bp; budgetParty(); } });
  const find = () => { const q = $('bq').value.trim(), L = budgetSearch(q); $('bqtry').hidden = !!q;
    $('bqout').innerHTML = q.length < 2 ? '' : L.length ? `<ul class="feed">${L.slice(0, 5).map(({ k, x, om }) => `<li><div class="grow"><a href="#budsjett-${k}">${esc(x.navn)}</a><div class="meta">${esc(om)}</div></div></li>`).join('')}</ul>` : `<p class="empty">Ingen treff på «${esc(q)}». Prøv et annet ord.</p>`; };
  $('bq').addEventListener('input', find);
  $('bqtry').addEventListener('click', e => { const b = e.target.closest('[data-bq]'); if (b) { $('bq').value = b.dataset.bq; find(); $('bq').focus(); } });
  calcWire(el); budgetParty();
}
function budgetParty() {
  const B = D.statsbudsjett, p = B.partier.includes(BUDP) ? BUDP : B.partier[0];
  for (const b of $('bpseg').children) b.setAttribute('aria-pressed', String(b.dataset.bp === p));
  const L = B.rammer.map(r => ({ r, d: r.alt[p] - r.forslag })).filter(x => x.d).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)), max = Math.abs(L[0]?.d || 1);
  const same = B.rammer.length - L.length;
  const row = A => A.map(({ r, d }) => `<li><div class="grow">${bLink(bRamme(r.nr), r.navn)}<div class="dubar"><i style="width:${Math.max(0.5, 100 * Math.abs(d) / max).toFixed(1)}%;background:${(INNT.has(r.nr) ? -d : d) > 0 ? 'var(--hi)' : 'var(--mute)'}"></i></div></div><span class="n">${budDelta(r, r.alt[p])}</span></li>`).join('');
  $('bpout').innerHTML = `<h3>${esc(pname(p))} mot regjeringens forslag</h3><ul class="feed">${row(L.slice(0, 8))}</ul>${L.length > 8 ? `<details class="more"><summary>Vis ${L.length - 8} mindre endringer</summary><ul class="feed">${row(L.slice(8))}</ul></details>` : ''}
  ${B.merknader?.[p] ? `<p>${esc(B.merknader[p].t)} <a href="${url(B.merknader[p].u)}" rel="noopener">${esc(B.merknader[p].k)}</a></p>` : ''}<p class="meta">Gul stolpe: mer penger til området, eller høyere inntekt. Grå stolpe: mindre.${same ? ` ${same} ${same === 1 ? 'ramme er' : 'rammer er'} uendret.` : ''}</p>`;
}

/* ---------- statsbudsjettet: én side per ramme, utgift og inntekt (content/budsjett-forklart.json) ---------- */
const BF = () => D.budsjettForklart || { sider: {}, lenker: {}, kilder: {} };
const bLink = (slug, t) => BF().sider[slug] ? `<a href="#budsjett-${slug}">${esc(t)}</a>` : `<b>${esc(t)}</b>`;
const bRamme = nr => Object.keys(BF().sider).find(k => BF().sider[k].type === 'ramme' && BF().sider[k].ref === nr) || '';
const BSTAT = { f: 'Regjeringens forslag', a: 'Budsjettavtalen', v: 'Sats for 2027', o: 'Vedtatt' };
const BREL = { mediene: 'Hvem eier mediene', dommere: 'Dommerne', havbruk: 'Havbruk og fiske', oljefondet: 'Oljefondet', staten: 'Statens selskaper', svingdora: 'Svingdøra' };
/** Skatt på lønn for én lønnstaker uten andre inntekter eller fradrag, med årets satser. */
function lonnsskatt(w, s) {
  const alm = Math.max(0, w - Math.min(w * s.minst[0], s.minst[1]) - s.person) * 0.22;
  const trinn = s.trinn.reduce((a, [fra, sats], i) => a + Math.max(0, Math.min(w, s.trinn[i + 1]?.[0] ?? Infinity) - fra) * sats, 0);
  return alm + trinn + Math.max(0, Math.min(w * s.trygd, (w - s.trygdMin) * 0.25));
}
const formuesskatt = (f, s) => s.formue.reduce((a, [fra, sats], i) => a + Math.max(0, Math.min(f, s.formue[i + 1]?.[0] ?? Infinity) - fra) * sats, 0);
const calcHtml = () => { const k = BF().kilder?.[BF().skatt?.kilde]; return k ? `<section class="block"><div class="bh"><h2>Regn ut for deg selv</h2></div>
  <p>Skriv inn lønn og formue, så ser du skatten med satsene for 2026 og 2027. Tallene blir i nettleseren din.</p>
  <div class="row bcalc"><label>Årslønn før skatt<input data-bl type="text" inputmode="numeric" value="650 000" autocomplete="off"></label><label>Skattepliktig formue<input data-bf type="text" inputmode="numeric" value="0" autocomplete="off"></label></div>
  <div data-bout aria-live="polite"></div>
  <p class="meta">Forenklet: én lønnstaker, samme lønn begge år, bare vanlige fradrag, ikke rentefradrag eller egne satser i Finnmark og Nord-Troms. Grensene i skatten øker omtrent like mye som lønningene, så får du lønnsøkning, sparer du mindre enn dette. Skattepliktig formue er det som er igjen etter gjeld og rabatter. Kilde: <a href="${url(k.url)}" rel="noopener">${esc(k.navn)}</a>.</p></section>` : ''; };
function calcRun(root) {
  const o = root.querySelector('[data-bout]'); if (!o) return;
  const num = s => Math.min(1e12, Number(String(root.querySelector(s).value).replace(/\D/g, '')) || 0), w = num('[data-bl]'), f = num('[data-bf]'), S = BF().skatt;
  const rows = [['Skatt på lønn', lonnsskatt(w, S[2026]), lonnsskatt(w, S[2027])], ...(f ? [['Formuesskatt', formuesskatt(f, S[2026]), formuesskatt(f, S[2027])]] : [])];
  const d = Math.round(rows.reduce((a, r) => a + r[2] - r[1], 0)), k = n => nf(Math.round(n));
  o.innerHTML = `<div class="tw"><table class="list"><thead><tr><th></th><th class="n">2026</th><th class="n">2027</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${k(r[1])} kr</td><td class="n"><b>${k(r[2])} kr</b></td></tr>`).join('')}</tbody></table></div><p>${d ? `Du betaler <b>${k(Math.abs(d))} kroner ${d < 0 ? 'mindre' : 'mer'}</b> i skatt i 2027 enn i 2026.` : 'Skatten blir den samme.'}</p>`;
}
const calcWire = root => { if (!root.querySelector('[data-bout]')) return; for (const i of root.querySelectorAll('.bcalc input')) i.addEventListener('input', () => calcRun(root)); calcRun(root); };
/** Politikere som har oppgitt eller handlet aksjer i ett av selskapene. Bare hele selskapsnavn gir treff. */
function budgetPeople(sel) {
  const L = sel.map(n => ({ n, re: new RegExp(`(^|[^\\p{L}])${n.replace(/\s+(ASA|AS|SF|RHF)$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu') })), by = new Map();
  const add = (key, x, n, how) => { const o = by.get(key) || { ...x, m: new Map() }; if (!o.m.has(n) || how === 'handlet') o.m.set(n, how); by.set(key, o); };
  for (const h of holdings) if (h.eier && (h.rid || h.gid)) for (const x of L) if (x.re.test(h.tekst)) add(h.rid || h.gid, { navn: h.navn, parti: h.parti, href: h.h ? '#rep-' + h.h : '#statsrad-' + h.g, rid: h.rid, gid: h.gid }, x.n, 'oppgitt');
  for (const t of trades) if (!t.tid) for (const x of L) if (x.re.test(t.sel)) { const r = byId[t.rep], g = govById[t.pep]; if (r || g) add(t.rep || t.pep, { navn: t.r.navn, parti: t.r.parti, href: r ? '#rep-' + r.h : '#statsrad-' + hid(t.pep), rid: r?.id, gid: g?.id }, x.n, 'handlet'); }
  return [...by.values()];
}
function budgetItem(slug) {
  const S = BF().sider[slug], B = D.statsbudsjett, el = $('v-budgetitem'), K = BF().kilder;
  const r = S.type === 'ramme' ? B.rammer.find(x => x.nr === S.ref) : null, row = S.type === 'ramme' ? null : B[S.type === 'utgift' ? 'utgifter' : 'inntekter'].find(x => x[0] === S.ref);
  const inh = (D.tall || []).find(t => t.id === 'befolkning')?.verdi, kr0 = r ? Math.abs(r.vedtatt) * 1000 : row[1] * 1e9;
  const inn = S.type === 'inntekt' || INNT.has(r?.nr) || r?.vedtatt < 0;
  const pts = L => `<ul class="blist bpts">${L.map(x => `<li>${esc(x.t)}${x.k && K[x.k] ? `<div class="meta">${BSTAT[x.s] || ''} · <a href="${url(K[x.k].url)}" rel="noopener">${esc(K[x.k].navn)}</a></div>` : ''}</li>`).join('')}</ul>`;
  const min = govs.filter(g => S.dep.some(d => d.toLowerCase() === String(g.dep || '').toLowerCase())), kom = S.kom ? reps.filter(x => (x.kom || []).includes(S.kom)).sort((a, b) => a.parti.localeCompare(b.parti, 'nb') || a.navn.localeCompare(b.navn, 'nb')) : [];
  const folk = budgetPeople(S.sel), ik = x => (x.rid && byId[x.rid]?.kom?.includes(S.kom)) || min.some(g => g.id === x.gid);
  folk.sort((a, b) => ik(b) - ik(a) || b.m.size - a.m.size || a.navn.localeCompare(b.navn, 'nb'));
  const coL = n => { const st = stockByName(n), s = ST().eierskap?.selskaper.find(x => x.navn === n), h = st ? 'aksje-' + st.k : s?.nr ? 'org-' + s.nr : ''; return `<li><div class="grow">${h ? `<a href="#${h}">${esc(n)}</a>` : `<b>${esc(n)}</b>`}</div>${s ? `<span class="meta">staten eier ${pctx(s.andel)}</span>` : ''}</li>`; };
  const keys = Object.keys(BF().sider).filter(k => BF().sider[k].type === S.type), i = keys.indexOf(slug), nav = d => { const k = keys[i + d]; return k ? `<a href="#budsjett-${k}">${d < 0 ? 'Forrige' : 'Neste'}: ${esc(BF().sider[k].navn)}</a>` : '<span></span>'; };
  const rel = S.se.map(k => BF().sider[k] ? `<a href="#budsjett-${k}">${esc(BF().sider[k].navn)}</a>` : BREL[k] ? `<a href="#${k}">${BREL[k]}</a>` : '').filter(Boolean);
  el.innerHTML = `<a class="back" href="#statsbudsjettet${r ? '-vedtatt' : ''}">← ${r ? 'Alle rammene' : 'Hele statsbudsjettet'}</a>
  <div class="kicker">${{ ramme: `Ramme ${S.ref} av 22`, utgift: 'Hva pengene går til', inntekt: 'Hvor pengene kommer fra' }[S.type]} · Statsbudsjettet ${B.aar}</div><h1>${esc(S.navn)}</h1><p class="lede">${esc(S.hva)}</p>
  ${kort([
    r ? `Stortinget vedtok <b>${mrd1(Math.abs(r.vedtatt))} milliarder kroner</b>${inn ? ' i netto inntekt' : ''}. Regjeringen foreslo ${mrd1(Math.abs(r.forslag))}.` : `Regjeringen foreslo <b>${fmtNum(row[1], 1)} milliarder kroner</b>, ${fmtNum(100 * row[1] / B.hovedtall.utgifterUtenOlje, 1)} % av budsjettet uten oljevirksomhet.`,
    r && r.vedtatt !== r.forslag ? `Endringen fra forslaget er ${budDelta(r, r.vedtatt).replace(/^(.*?(?:mrd|mill)\.) (.*)$/, '$1 kroner $2')}.` : r ? 'Stortinget endret ikke beløpet.' : '',
    inh > 1e6 ? `Det tilsvarer om lag ${nf(Math.round(kr0 / inh / 100) * 100)} kroner per innbygger.` : '',
  ])}
  <div class="cols2 even"><section class="block"><div class="bh"><h2>For vanlige folk</h2></div>${pts(S.folk)}</section>
  <section class="block"><div class="bh"><h2>For dem med makt</h2></div>${pts(S.makt)}</section></div>
  ${['skatt', 'skatter', 'trygdeavgift'].includes(slug) ? calcHtml() : ''}
  ${r ? `<section class="block"><div class="bh"><h2>Hva partiene ville</h2></div><p class="meta">Sammenlignet med regjeringens forslag. Trykk på et parti for å lese mer om det.</p><ul class="feed">${B.partier.map(p => `<li><div class="grow">${dot(p)}<a href="#parti-${p}">${esc(pname(p))}</a></div><span class="n">${budDelta(r, r.alt[p])}</span></li>`).join('')}</ul></section>` : ''}
  ${min.length || kom.length ? `<section class="block"><div class="bh"><h2>Hvem bestemmer</h2></div>
  ${min.length ? `<p>${min.map(g => `<a href="#statsrad-${hid(g.id)}">${esc(g.navn)}</a> (${esc(g.tittel.toLowerCase())})`).join(', ')} har ansvaret i regjeringen.</p>` : ''}
  ${kom.length ? `<details class="more"><summary>${esc(D.kom?.[S.kom] || 'Komiteen')} behandler saken på Stortinget. Se de ${kom.length} medlemmene</summary><ul class="feed">${kom.map(x => `<li>${avatar(['rep:' + x.id], x.navn, x.parti)}<div class="grow"><a href="#rep-${x.h}">${esc(x.navn)}</a><div class="meta">${dot(x.parti)}${esc(pname(x.parti))}, ${esc(x.fylke)}</div></div></li>`).join('')}</ul></details>` : ''}</section>` : ''}
  ${S.sel.length ? `<div class="cols2 even"><section class="block"><div class="bh"><h2>Selskaper som berøres</h2></div><ul class="feed">${S.sel.map(coL).join('')}</ul><p class="meta">Et utvalg gjort av Maktkartet, ikke en full liste.</p></section>
  <section class="block"><div class="bh"><h2>Politikere med aksjer i dem</h2></div>${folk.length ? `<ul class="feed">${folk.slice(0, 12).map(x => `<li>${avatar([(x.rid ? 'rep:' : 'gov:') + (x.rid || x.gid)], x.navn, x.parti)}<div class="grow"><a href="${hashLink(x.href)}">${esc(x.navn)}</a><div class="meta">${esc([...x.m].map(([n, how]) => `${n.replace(/\s+(ASA|AS)$/, '')} (${how})`).join(', '))}${ik(x) ? `<br><b>${x.rid && byId[x.rid]?.kom?.includes(S.kom) ? 'Sitter i komiteen' : 'Har ansvaret i regjeringen'}</b>` : ''}</div></div></li>`).join('')}</ul>${folk.length > 12 ? `<p class="meta">Og ${folk.length - 12} til.</p>` : ''}` : '<p>Ingen har oppgitt aksjer i disse selskapene.</p>'}
  <p class="meta">Fra interesseregisteret. «Oppgitt» betyr at selskapet er nevnt under aksjer, «handlet» at en handel er meldt. Det kan være solgt siden, og det betyr ikke at noe er galt.</p></section></div>` : ''}
  ${rel.length ? `<p>Se også ${orList(rel, 'og')}.</p>` : ''}
  <p class="meta">Punkter uten kilde er Maktkartets egen forklaring av hvordan ordningen virker.${r ? ` Beløp: <a href="${url(B.kilder.vedtak.url)}" rel="noopener">${esc(B.kilder.vedtak.navn)}</a>.` : ` Beløp: <a href="${url(B.kilder.forslag.url)}" rel="noopener">${esc(B.kilder.forslag.navn)}</a>.`} Forslag kan ha blitt endret av Stortinget. <a href="#ansvar">Meld feil</a></p>
  <nav class="bnav" aria-label="Flere deler av budsjettet">${nav(-1)}${nav(1)}</nav>`;
  calcWire(el);
  document.title = `${S.navn} – Statsbudsjettet ${B.aar} – Maktkartet`;
}

/* ---------- oljefondet (NBIM og Finansdepartementet) ---------- */
// Hele investeringslisten ligger i oljefondet.json og lastes først når fanen åpnes.
let FUND = null, fundP = null;
async function loadFund() {
  if (FUND) return FUND;
  if (D.oljefondet?.beholdning || D.oljefondet?.historikk) return (FUND = D.oljefondet);
  fundP ||= fetch('oljefondet.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return (FUND = await fundP);
}
const mrd = x => x == null ? '–' : `${nf(Math.round(x))} mrd.`;
const mrdKr = x => mrd(x / 1e9);
const LAND = (() => { try { return new Intl.DisplayNames(['nb'], { type: 'region' }); } catch { return null; } })();
const land = cc => { if (/^IX/.test(cc)) return 'Internasjonalt'; try { return LAND?.of(cc) || cc; } catch { return cc; } };
const SEKTOR = { Technology: 'Teknologi', Financials: 'Finans', Industrials: 'Industri', 'Consumer Discretionary': 'Forbruksvarer', 'Health Care': 'Helse', 'Consumer Staples': 'Dagligvarer', 'Basic Materials': 'Råvarer', Energy: 'Energi', Telecommunications: 'Telekom', Utilities: 'Kraft og vann', 'Real Estate': 'Eiendom', 'Government Related': 'Stat og statsrelatert', Treasuries: 'Statsobligasjoner', Corporate: 'Selskapsobligasjoner', Securitized: 'Pantesikrede obligasjoner' };
const BOND = { 'Government Related Bonds': 'Statsrelaterte', Treasuries: 'Statsobligasjoner', 'Index Linked Bonds': 'Inflasjonssikrede', 'Corporate Bonds': 'Selskapsobligasjoner', 'Securitized Bonds': 'Pantesikrede', 'Convertible Bonds': 'Konvertible' };
const sektor = s => SEKTOR[s] || (s && s.split('/').every(x => BOND[x]) ? s.split('/').map(x => BOND[x]).join(', ') : s) || '–';
const last = a => (a || []).slice(-1)[0];
const RE = { Office: 'kontor', Retail: 'handel', Industrial: 'logistikk', Residential: 'bolig' };
const SEKTOR_RE = s => s.split(', ').map(x => RE[x] || x).join(', ');
/** Søylediagram for avkastning per år, med negative år under streken. */
function yearBars(rows, unit = ' %') {
  if (!rows?.length) return '';
  const max = Math.max(...rows.map(r => r[1]), 1), H = 180;
  const sc = (H - 20) / (max + Math.max(0, -Math.min(...rows.map(r => r[1]))));
  const zero = 10 + max * sc;
  return `<svg class="ybars" viewBox="0 0 600 ${H}" preserveAspectRatio="none" role="img" aria-label="${unit === ' %' ? 'Avkastning per år' : 'Verdi per år'}">${rows.map(([y, v], i) => { const h = Math.abs(v) * sc, x = i * 600 / rows.length; return `<rect x="${(x + 1).toFixed(1)}" y="${(v >= 0 ? zero - h : zero).toFixed(1)}" width="${(600 / rows.length - 2).toFixed(1)}" height="${Math.max(h, 1).toFixed(1)}" class="${v >= 0 ? 'pos' : 'neg'}"><title>${y}: ${fmtNum(v, 1)}${unit}</title></rect>`; }).join('')}<line x1="0" x2="600" y1="${zero.toFixed(1)}" y2="${zero.toFixed(1)}" class="zl"/></svg>
  <div class="yax"><span>${rows[0][0]}</span><span>${rows[Math.floor(rows.length / 2)][0]}</span><span>${rows[rows.length - 1][0]}</span></div>`;
}
/** Én liggende stolpe delt i deler. */
const split = parts => { const t = parts.reduce((a, p) => a + Math.max(0, p[1]), 0) || 1; return `<div class="split">${parts.map(([l, v, c]) => `<i style="width:${(100 * Math.max(0, v) / t).toFixed(2)}%;background:${c}" title="${esc(l)}"></i>`).join('')}</div><ul class="slegend">${parts.map(([l, v, c, x]) => `<li><span class="sw" style="background:${c}"></span><span class="grow">${esc(l)}</span><b>${x ?? mrd(v)}</b><span class="meta">${fmtNum(100 * v / t, 1)} %</span></li>`).join('')}</ul>`; };
async function fundView(v) {
  const el = $('v-' + v);
  if (!FUND) el.innerHTML = '<h1>Oljefondet</h1><p class="loading">Henter tallene fra Norges Bank …</p>';
  const F = await loadFund(); if ((HASHVIEW[location.hash.slice(1)] || [])[0] !== v) return;
  if (!F.beholdning && !F.historikk) { el.innerHTML = '<h1>Oljefondet</h1><p class="empty">Tallene kunne ikke hentes fra nbim.no denne gangen.</p>'; return; }
  if (v === 'fund') fundMain(F); else if (v === 'fundinv') fundInv(F); else fundEx(F);
}
const nbimSrc = F => `<p class="meta">Kilde: <a href="https://www.nbim.no/no/" rel="noopener">Norges Bank Investment Management</a> (nbim.no). Investeringene er per ${F.beholdning ? date(F.beholdning.dato) : '–'}; verdi og avkastning fra siste kvartalsrapport. Hentet ${date(F.hentet, true)}.</p>`;
function fundMain(F) {
  const H = F.historikk || {}, B = F.beholdning, Bu = F.budsjett || D.oljefondet?.budsjett;
  const verdi = last(H.verdi), snitt = last(H.snitt), rel = last(H.relSnitt), yrNow = new Date().getFullYear();
  const aarlig = (H.aarlig || []).map(([y, x]) => [y, x]);
  const partial = verdi && verdi[0] >= yrNow;
  const best = [...aarlig].sort((a, b) => b[1] - a[1])[0], worst = [...aarlig].sort((a, b) => a[1] - b[1])[0];
  const til = last(H.tilforsel), avk = last(H.avkastning), kr = last(H.krone);
  const C = ['var(--hi)', '#66788c', '#a9b4c0', '#e1e5ea'];
  const top = (B?.aksjer || []).slice(0, 10);
  $('v-fund').innerHTML = `<h1>Oljefondet${term('oljefondet')}</h1><p class="lede">Statens pensjonsfond utland er Norges sparekonto for inntektene fra olje og gass. Pengene er investert i utlandet, og politikerne skal over tid bare bruke avkastningen.</p>
  <div class="kpis"><div><b>${verdi ? nf(verdi[1]) + ' mrd. kr' : '–'}</b><span>markedsverdi${partial ? ' ved siste kvartal' : ''}</span></div><div><b>${snitt ? fmtNum(snitt[1], 2) + ' %' : '–'}</b><span>årlig avkastning i snitt siden 1998</span></div><div><b>${B ? nf(B.antall.aksjer) : '–'}</b><span>selskaper fondet eier aksjer i</span></div><div><b>${B ? nf(B.land.length) : '–'}</b><span>land</span></div></div>

  <section class="block"><div class="bh"><h2>Slik forvaltes pengene</h2></div>
  <ol class="flow">
    <li><b>Staten tjener på olje og gass</b><span>Skatt fra oljeselskapene, statens egne felt (SDØE) og utbytte fra Equinor.</span></li>
    <li><b>Alt går inn i fondet</b><span>Inntektene settes i fondet i stedet for å brukes direkte. Slik skjermes økonomien fra svingninger i oljeprisen.</span></li>
    <li><b>Norges Bank investerer i utlandet</b><span>Finansdepartementet gir mandatet, og Norges Bank Investment Management kjøper aksjer, obligasjoner, eiendom og fornybar energi i land utenfor Norge.</span></li>
    <li><b>Handlingsregelen styrer bruken</b><span>Over tid skal bruken av fondsmidler følge den forventede realavkastningen, anslått til ${Bu?.forventetRealavkastning ?? 3} % i året. Penger kan bare flyttes til statsbudsjettet etter vedtak i Stortinget.</span></li>
  </ol>
  ${Bu ? `<div class="callout"><b>${fmtNum(Bu.bruk, 1)} mrd. kroner</b> foreslår regjeringen å bruke fra fondet i ${Bu.budsjettaar}${Bu.ukraina ? `, medregnet ${Bu.ukraina} mrd. i støtte til Ukraina` : ''}.${D.statsbudsjett?.aar === Bu.budsjettaar ? ` I budsjettavtalen på Stortinget økte bruken til om lag ${fmtNum(D.statsbudsjett.hovedtall.brukForslag + D.statsbudsjett.hovedtall.brukEndring, 1)} mrd. (<a class="inl" href="#statsbudsjettet">se statsbudsjettet</a>).` : ''} Det tilsvarer ${fmtNum(Bu.andelFond, 1)} % av fondets verdi og ${fmtNum(Bu.andelBnp, 1)} % av trend-BNP for Fastlands-Norge. <a href="${url(Bu.url)}" rel="noopener">${esc(Bu.kilde)}</a></div>` : ''}
  <div class="cols2 even"><div><h3>Hvem bestemmer</h3><ul class="blist">
    <li><b>Stortinget</b> vedtar loven om fondet og hvor mye som tas ut hvert år.</li>
    <li><b>Finansdepartementet</b> eier fondet på vegne av staten og bestemmer rammene: hvor mye som skal være i aksjer, hvilke land og hvor mye risiko.</li>
    <li><b>Norges Bank</b> forvalter fondet gjennom Norges Bank Investment Management (NBIM) og velger de enkelte investeringene.</li>
    <li><b>Etikkrådet</b> vurderer om selskaper bryter de etiske retningslinjene. Norges Bank bestemmer om de skal utelukkes.</li></ul></div>
  <div><h3>Hvor pengene kommer fra</h3>${til && avk ? split([['Tilført fra staten', til[1], C[1]], ['Avkastning på investeringene', avk[1], 'var(--hi)'], ['Svakere krone', kr?.[1] || 0, C[2]]]) : '<p class="empty">–</p>'}
  <p class="meta">Avkastningen har gitt mer enn det staten har satt inn. Når kronen svekker seg, blir fondet verdt flere kroner uten at det er verdt mer i utlandet.</p></div></div></section>

  <section class="block"><div class="bh"><h2>Avkastning hvert år</h2></div>
  ${yearBars(aarlig)}
  <p>${best ? `Beste år var <b>${best[0]}</b> med ${fmtNum(best[1], 1)} %, svakeste var <b>${worst[0]}</b> med ${fmtNum(worst[1], 1)} %.` : ''}${rel ? ` Siden 1998 har fondet gjort det ${rel[1] >= 0 ? 'bedre' : 'svakere'} enn referanseindeksen fra Finansdepartementet med ${fmtNum(Math.abs(rel[1]), 2)} prosentpoeng i året.` : ''}${partial ? ` Tallet for ${yrNow} gjelder hittil i år.` : ''}</p>
  ${H.kAksjer?.length ? `<div class="kpis small">${[['Aksjer', H.kAksjer], ['Obligasjoner', H.kRenter], ['Unotert eiendom', H.kEiendom], ['Fornybar infrastruktur', H.kInfra]].filter(x => x[1]?.length).map(([l, s]) => `<div><b>${fmtNum(last(s)[1], 1)} %</b><span>${l}, ${last(s)[0]}${partial ? ' hittil' : ''}</span></div>`).join('')}</div>` : ''}</section>

  <div class="cols2 even">
  <section class="block"><div class="bh"><h2>Hva pengene er investert i</h2></div>
  ${H.aksjer?.length ? split([['Aksjer', last(H.aksjer)[1], 'var(--hi)'], ['Obligasjoner (rentepapirer)', last(H.renter)?.[1] || 0, C[1]], ['Eiendom', last(H.eiendom)?.[1] || 0, C[2]], ['Fornybar infrastruktur', last(H.infra)?.[1] || 0, C[3]]]) : ''}
  ${H.verdi?.length > 2 ? `<h3>Markedsverdi, milliarder kroner</h3>${yearBars(H.verdi, ' mrd. kr')}` : ''}</section>
  <section class="block"><div class="bh"><h2>Største aksjeposter</h2><a href="#fondinvesteringer">Alle investeringene</a></div>
  <ul class="feed">${top.map((x, i) => `<li><span class="rank">${i + 1}</span><div class="grow"><b>${esc(x[0])}</b><div class="meta">${esc(land(x[1]))} · ${esc(sektor(x[4]))}${x[3] != null ? ` · eier ${fmtNum(x[3], 2)} %` : ''}</div></div><b class="n">${mrdKr(x[2])}</b></li>`).join('')}</ul></section></div>

  ${B ? `<div class="cols2 even"><section class="block"><div class="bh"><h2>Land</h2></div><ul class="feed">${B.land.slice(0, 10).map(([cc, v]) => `<li><div class="grow"><b>${esc(land(cc))}</b><div class="dubar"><i style="width:${(100 * v / B.land[0][1]).toFixed(0)}%;background:var(--hi)"></i></div></div><b class="n">${mrdKr(v)}</b></li>`).join('')}</ul></section>
  <section class="block"><div class="bh"><h2>Bransjer (aksjer)</h2></div><ul class="feed">${B.sektor.slice(0, 10).map(([s, v]) => `<li><div class="grow"><b>${esc(sektor(s))}</b><div class="dubar"><i style="width:${(100 * v / B.sektor[0][1]).toFixed(0)}%;background:var(--hi)"></i></div></div><b class="n">${mrdKr(v)}</b></li>`).join('')}</ul></section></div>` : ''}
  ${F.utelukket?.length ? `<section class="block"><div class="bh"><h2>Etikk</h2><a href="#fondutelukket">Se listen</a></div><p><b>${F.utelukket.filter(x => /utelukk/i.test(x.beslutning)).length}</b> selskaper er utelukket fra fondet, og <b>${F.utelukket.filter(x => /observ/i.test(x.beslutning)).length}</b> er satt til observasjon, for eksempel for kullproduksjon, våpen, menneskerettighetsbrudd eller alvorlig miljøskade.</p></section>` : ''}
  ${nbimSrc(F)}${Bu ? `<p class="meta">Bruken av fondsmidler: <a href="${url(Bu.url)}" rel="noopener">${esc(Bu.kilde)}</a>${Bu.url2 ? ` og <a href="${url(Bu.url2)}" rel="noopener">Nasjonalbudsjettet ${Bu.budsjettaar}, kap. 3</a>` : ''}.</p>` : ''}`;
}
function fundInv(F) {
  const B = F.beholdning; if (!B) { $('v-fundinv').innerHTML = '<h1>Investeringene</h1><p class="empty">Ikke hentet.</p>'; return; }
  if ($('oq')) return fundInvList();
  const sek = [...new Set(B.aksjer.map(x => x[4]).filter(Boolean))].sort((a, b) => sektor(a).localeCompare(sektor(b), 'nb'));
  const lands = B.land.map(x => x[0]).sort((a, b) => land(a).localeCompare(land(b), 'nb'));
  $('v-fundinv').innerHTML = `<h1>Investeringene</h1><p class="lede">Alle selskapene oljefondet eide aksjer i ved siste rapportering (${date(B.dato)}), med verdien av posten og hvor stor del av selskapet fondet eier.</p>
  <div class="kpis"><div><b>${nf(B.antall.aksjer)}</b><span>selskaper</span></div><div><b>${nf(B.antall.obligasjoner)}</b><span>utstedere av obligasjoner</span></div><div><b>${nf(B.antall.eiendom)}</b><span>eiendomsinvesteringer</span></div><div><b>${nf(B.antall.infrastruktur)}</b><span>fornybarprosjekter</span></div></div>
  <div class="row"><input id="oq" type="search" placeholder="Søk etter selskap" aria-label="Søk i investeringene"><select id="ol" aria-label="Land"><option value="">Alle land</option>${lands.map(c => `<option value="${esc(c)}">${esc(land(c))}</option>`).join('')}</select><select id="osek" aria-label="Bransje"><option value="">Alle bransjer</option>${sek.map(s => `<option value="${esc(s)}">${esc(sektor(s))}</option>`).join('')}</select></div>
  <p class="meta" id="ok2"></p>
  <div class="tw"><table class="list" id="oTable"><thead><tr><th>Selskap</th><th class="hide-s">Land</th><th class="n">Verdi</th><th class="n">Eierandel</th></tr></thead><tbody></tbody></table></div>
  <div class="cols2 even"><section class="block"><div class="bh"><h2>Største obligasjonsutstedere</h2></div><ul class="feed">${B.obligasjoner.slice(0, 15).map(x => `<li><div class="grow"><b>${esc(x[0])}</b><div class="meta">${esc(land(x[1]))} · ${esc(sektor(x[3]))}</div></div><b class="n">${mrdKr(x[2])}</b></li>`).join('')}</ul></section>
  <section class="block"><div class="bh"><h2>Eiendom og fornybar energi</h2></div><p class="meta">Fondet eier eiendom og vind- og solkraftverk sammen med partnere. Verdien oppgis bare samlet per land.</p><ul class="feed">${B.infrastruktur.map(x => `<li><div class="grow"><b>${esc(x[2] || x[0])}</b><div class="meta">${esc(land(x[1]))} · sammen med ${esc(x[0])}</div></div></li>`).join('')}${B.eiendom.slice(0, 12).map(x => `<li><div class="grow"><b>${esc(x[0])}</b><div class="meta">${esc(land(x[1]))}${x[3] ? ' · ' + esc(SEKTOR_RE(x[3])) : ''}</div></div><b class="n">${x[2]} ${x[2] === 1 ? 'eiendom' : 'eiendommer'}</b></li>`).join('')}</ul></section></div>
  ${nbimSrc(F)}`;
  ['oq', 'ol', 'osek'].forEach(id => $(id).addEventListener('input', fundInvList));
  fundInvList();
}
function fundInvList() {
  const q = $('oq').value.trim().toLowerCase(), l = $('ol').value, s = $('osek').value;
  const L = FUND.beholdning.aksjer.filter(x => (!l || x[1] === l) && (!s || x[4] === s) && (!q || x[0].toLowerCase().includes(q)));
  $('ok2').textContent = `${nf(L.length)} selskaper · ${mrdKr(L.reduce((a, x) => a + x[2], 0))} kroner`;
  $('oTable').tBodies[0].innerHTML = L.slice(0, 300).map(x => `<tr><td><b>${esc(x[0])}</b><div class="meta">${esc(sektor(x[4]))}<span class="show-s"> · ${esc(land(x[1]))}</span></div></td><td class="hide-s">${esc(land(x[1]))}</td><td class="n">${x[2] >= 1e9 ? mrdKr(x[2]) : fmtNum(x[2] / 1e6, 0) + ' mill.'}</td><td class="n">${x[3] != null ? fmtNum(x[3], 2) + ' %' : '–'}</td></tr>`).join('') + (L.length > 300 ? `<tr><td colspan="4" class="meta">Viser 300 av ${nf(L.length)}. Søk eller filtrer for å finne flere.</td></tr>` : '');
}
function fundEx(F) {
  const U = F.utelukket || [];
  if ($('xq')) return fundExList();
  const kat = [...new Set(U.map(x => x.kriterium).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nb'));
  $('v-fundex').innerHTML = `<h1>Utelukkede selskaper</h1><p class="lede">Oljefondet skal ikke eie selskaper som lager visse våpen eller tobakk, som baserer seg på kull, eller som medvirker til alvorlige brudd på menneskerettigheter, korrupsjon eller alvorlig miljøskade. Etikkrådet gir råd, og Norges Bank bestemmer.</p>
  <div class="kpis"><div><b>${U.filter(x => /utelukk/i.test(x.beslutning)).length}</b><span>utelukket</span></div><div><b>${U.filter(x => /observ/i.test(x.beslutning)).length}</b><span>til observasjon</span></div></div>
  <div class="row"><input id="xq" type="search" placeholder="Søk etter selskap" aria-label="Søk i utelukkede selskaper"><select id="xk" aria-label="Grunn"><option value="">Alle grunner</option>${kat.map(k => `<option>${esc(k)}</option>`).join('')}</select></div>
  <p class="meta" id="xn"></p>
  <div class="tw"><table class="list stk" id="xTable"><thead><tr><th>Selskap</th><th>Grunn</th><th class="hide-s">Beslutning</th><th class="d">Dato</th></tr></thead><tbody></tbody></table></div>
  <p class="meta">Kilde: <a href="https://www.nbim.no/no/ansvarlig-forvaltning/utelukkelse-av-selskaper/" rel="noopener">Norges Bank, utelukkelse av selskaper</a>. Hentet ${date(F.hentet, true)}.</p>`;
  ['xq', 'xk'].forEach(id => $(id).addEventListener('input', fundExList));
  fundExList();
}
function fundExList() {
  const q = $('xq').value.trim().toLowerCase(), k = $('xk').value;
  const L = FUND.utelukket.filter(x => (!k || x.kriterium === k) && (!q || x.navn.toLowerCase().includes(q))).sort((a, b) => String(b.dato).localeCompare(String(a.dato)));
  $('xn').textContent = `${L.length} selskaper`;
  $('xTable').tBodies[0].innerHTML = L.map(x => `<tr><td><b>${esc(x.navn)}</b><div class="meta">${esc(x.kategori)}</div></td><td>${esc(x.kriterium)}</td><td class="hide-s">${esc(x.beslutning)}</td><td class="d">${x.dato ? sdate(x.dato) : '–'}</td></tr>`).join('');
}

/* ---------- dommere (sidegjøremålsregisteret) ---------- */
// Ligger i egen fil (dommere.json) og lastes først når den trengs.
let JUD = null, judP = null;
async function loadJudges() {
  if (JUD) return JUD;
  if (D.dommere) return (JUD = D.dommere);
  judP ||= fetch('dommere.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { liste: [] })).catch(() => ({ liste: [] }));
  return (JUD = await judP);
}
const aktiv = x => !x.slutt;
const jCount = j => ({ inv: (j.inv || []).filter(aktiv).length, sel: (j.selskap || []).filter(aktiv).length, andre: [j.forening, j.offentlig, j.virksomhet, j.politisk].reduce((a, l) => a + (l || []).filter(aktiv).length, 0) });
async function judgesView() {
  const v = $('v-judges');
  if (!JUD) v.innerHTML = '<h1>Dommerne</h1><p class="loading">Henter registeret …</p>';
  const J = await loadJudges(); if (location.hash !== '#dommere') return;
  if (!$('jq')) {
    const courts = [...new Set(J.liste.map(j => j.domstol).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nb'));
    const withInv = J.liste.filter(j => jCount(j).inv).length;
    v.innerHTML = `<h1>Dommerne</h1><p class="lede">Dommere må registrere sidegjøremål${term('sidegjoremal')}: verv, investeringer i enkeltselskaper over 200 000 kroner og annet arbeid ved siden av dommerjobben. Det gjør det lettere å se om en dommer kan være inhabil i en sak.</p>
    <div class="kpis"><div><b>${nf(J.liste.length)}</b><span>dommere i registeret</span></div><div><b>${nf(withInv)}</b><span>har aksjer i enkeltselskaper</span></div><div><b>${nf(J.liste.filter(j => jCount(j).sel).length)}</b><span>har verv i selskaper</span></div></div>${J.lest < J.liste.length ? `<p class="card">Bare ${nf(J.lest)} av ${nf(J.liste.length)} dommere er lest inn så langt. Tallene over gjelder dem. De andre er merket «ikke lest inn».</p>` : ''}
    <div class="row"><input id="jq" type="search" placeholder="Søk etter dommer, domstol eller selskap" aria-label="Søk i dommere"><select id="jc" aria-label="Domstol"><option value="">Alle domstoler</option>${courts.map(c => `<option>${esc(c)}</option>`).join('')}</select><select id="jf" aria-label="Vis"><option value="">Alle dommere</option><option value="inv">Med aksjer</option><option value="sel">Med verv i selskaper</option></select></div>
    <p class="meta" id="jk"></p>
    <div class="tw"><table class="list" id="jTable"><thead><tr><th>Dommer</th><th class="n">Aksjer</th><th class="n hide-s">Selskapsverv</th><th class="n hide-s">Andre verv og oppdrag</th></tr></thead><tbody></tbody></table></div>
    <p class="meta">Kilde: <a href="${url(J.url || 'https://sidegjoremal.domstol.no/')}" rel="noopener">Sidegjøremålsregisteret</a> (Domstoladministrasjonen). ${J.lest < J.liste.length ? `${nf(J.lest)} av ${nf(J.liste.length)} dommere er lest inn så langt. Resten leses inn etter hvert som registeret svarer. ` : ''}Størrelsen på investeringene registreres ikke. Navn på private oppdragsgivere vises ikke.</p>`;
    ['jq', 'jc', 'jf'].forEach(id => $(id).addEventListener('input', judgesList));
  }
  judgesList();
}
function judgesList() {
  const q = $('jq').value.trim().toLowerCase(), c = $('jc').value, f = $('jf').value;
  const L = JUD.liste.filter(j => (!c || j.domstol === c) && (!f || jCount(j)[f]) && (!q || [j.navn, j.domstol, j.tittel, ...(j.inv || []).map(x => x.navn), ...(j.selskap || []).map(x => x.navn)].join(' ').toLowerCase().includes(q)));
  $('jk').textContent = `${L.length} dommere`;
  $('jTable').tBodies[0].innerHTML = L.slice(0, 400).map(j => { const n = jCount(j); return `<tr data-go="dommer-${j.id}"><td><a href="#dommer-${j.id}"><b>${esc(j.navn)}</b></a><div class="meta">${esc([j.tittel, j.domstol].filter(Boolean).join(', '))}</div></td><td class="n">${n.inv || (j.lest === false ? '<span class="meta">ikke lest inn</span>' : '<span class="zero">–</span>')}</td><td class="n hide-s">${n.sel || '<span class="zero">–</span>'}</td><td class="n hide-s">${n.andre || '<span class="zero">–</span>'}</td></tr>`; }).join('') + (L.length > 400 ? `<tr><td colspan="4" class="meta">Viser 400 av ${L.length}. Søk for å finne flere.</td></tr>` : '');
}
async function renderJudge(id) {
  const v = $('v-judge'); v.innerHTML = '<p class="loading">Henter …</p>';
  const J = await loadJudges(), j = J.liste.find(x => String(x.id) === String(id));
  if (location.hash !== '#dommer-' + id) return;
  if (!j) { v.innerHTML = '<a class="back" href="#dommere">← Alle dommere</a><h1>Fant ikke dommeren</h1><p>Dommeren står ikke i Sidegjøremålsregisteret lenger, eller registeret kunne ikke leses sist.</p>'; return; }
  const ended = x => x.slutt ? ` <span class="meta">(avsluttet ${date(x.slutt)})</span>` : '';
  const paid = x => x.betalt ? ' <span class="chip">betalt</span>' : '';
  const co = (navn, nr) => { const st = stockByName(navn, nr); return nr ? `<a href="#org-${nr}">${esc(navn)}</a>${st ? ` · <a href="#aksje-${st.k}">børs</a>` : ''}` : st ? `<a href="#aksje-${st.k}">${esc(navn)}</a>` : esc(navn); };
  const block = (idk, t, l, f) => l?.length ? sec(idk, t, `<ul class="feed">${l.map(x => `<li><div class="grow">${f(x)}</div></li>`).join('')}</ul>`) : '';
  v.innerHTML = `<a class="back" href="#dommere">← Alle dommere</a>
  ${profileHead({ keys: [], navn: j.navn, kicker: 'Dommer', sub: esc([j.tittel, j.domstol].filter(Boolean).join(', ')) })}
  ${j.lest === false ? '<p class="meta">Sidegjøremålene for denne dommeren er ikke lest inn ennå. Se <a href="https://sidegjoremal.domstol.no/" rel="noopener">registeret</a>.</p>' : ''}
  ${j.stilling ? `<dl class="facts slim"><dt>Før dommer</dt><dd>${esc([j.stilling.tittel, j.stilling.arbeidsgiver].filter(Boolean).join(', '))}</dd></dl>` : ''}
  ${block('j-inv', 'Aksjer og investeringer', j.inv, x => `${co(x.navn, x.nr)}${x.type && !new RegExp('\\b' + x.type.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i').test(x.navn) ? ` <span class="meta">${esc(x.type)}</span>` : ''}${ended(x)}`)}
  ${block('j-sel', 'Verv i selskaper', j.selskap, x => `${esc(x.verv)}, ${co(x.navn, x.nr)}${paid(x)}${ended(x)}`)}
  ${block('j-off', 'Offentlige utvalg, råd og nemnder', j.offentlig, x => `${esc(x.verv || 'Medlem')}, ${esc(x.navn)}${x.dep ? ` <span class="meta">${esc(x.dep)}</span>` : ''}${paid(x)}${ended(x)}`)}
  ${block('j-for', 'Foreninger og organisasjoner', j.forening, x => `${esc(x.verv)}, ${esc(x.navn)}${paid(x)}${ended(x)}`)}
  ${block('j-virk', 'Annet arbeid og oppdrag', j.virksomhet, x => `${esc(x.type)}${x.for ? ': ' + esc(x.for) : ''}${paid(x)}${ended(x)}`)}
  ${block('j-pol', 'Politiske verv', j.politisk, x => `${esc(x.tekst)}${ended(x)}`)}
  ${j.lest !== false && ![j.inv, j.selskap, j.offentlig, j.forening, j.virksomhet, j.politisk].some(l => l?.length) ? '<p>Ingen registrerte sidegjøremål.</p>' : ''}
  <p class="meta">Fra <a href="${url(J.url)}" rel="noopener">Sidegjøremålsregisteret</a>. Sidegjøremål slettes tre år etter at de er avsluttet. Størrelsen på investeringene registreres ikke.</p>
  ${safe(() => arBlock('dommer-' + j.id))}`;
  document.title = `${j.navn} – Maktkartet`;
}
/** Dommere som eier aksjer i eller har verv i et selskap (fylles inn etter at registeret er lastet). */
async function fillJudgesFor(box, nr, navn) {
  const want = location.hash, J = await loadJudges(), k = coKey(navn);
  if (location.hash !== want || !$(box)) return;
  const hit = x => aktiv(x) && ((nr && x.nr === nr) || (k && coKey(x.navn) === k));
  const L = J.liste.map(j => ({ j, inv: (j.inv || []).some(hit), sel: (j.selskap || []).filter(hit) })).filter(x => x.inv || x.sel.length);
  if (!L.length) return;
  $(box).innerHTML = su(sec('s-dom', 'Dommere med eierskap eller verv', `<ul class="feed">${L.map(x => `<li><div class="grow"><a href="#dommer-${x.j.id}">${esc(x.j.navn)}</a><div class="meta">${esc([x.j.tittel, x.j.domstol].filter(Boolean).join(', '))}</div></div><span class="meta">${[x.inv && 'eier aksjer', ...x.sel.map(s => s.verv.toLowerCase())].filter(Boolean).join(', ')}</span></li>`).join('')}</ul><p class="meta">Fra Sidegjøremålsregisteret. Dommere må vurdere habilitet i saker der selskapet er part.</p>`), pl(L.length, 'dommer', 'dommere'));
}

/* ---------- aksjeposter (alle PEP) ---------- */
function holdingsView() {
  const g = $('hg').value, p = $('hp').value, q = $('hq').value.trim().toLowerCase(), only = $('hh').checked;
  const groups = [...new Set(holdings.map(x => x.gruppe))];
  $('hk').innerHTML = groups.map(gr => { const l = holdings.filter(x => x.gruppe === gr); return `<div><b>${l.filter(x => x.eier).length} av ${l.length}</b><span>${esc(gr)}: oppgir aksjer eller eierandeler</span></div>`; }).join('');
  const list = holdings.filter(x => (!g || x.gruppe === g) && (!p || x.parti === p) && (!only || x.eier) && (!q || (x.navn + ' ' + x.tekst).toLowerCase().includes(q)))
    .sort((a, b) => b.eier - a.eier || a.navn.localeCompare(b.navn, 'nb'));
  if ($('hAr')) $('hAr').innerHTML = safe(arOverview);
  $('holdTable').tBodies[0].innerHTML = list.slice(0, 400).map(x => `<tr${x.h ? ` data-go="rep-${x.h}"` : x.g ? ` data-go="statsrad-${x.g}"` : ''}><td><div class="who">${avatar(x.rid ? ['rep:' + x.rid] : x.gid ? ['gov:' + x.gid] : [], x.navn, x.parti)}<div>${x.h ? `<a href="#rep-${x.h}">${esc(x.navn)}</a>` : x.g ? `<a href="#statsrad-${x.g}">${esc(x.navn)}</a>` : `<b>${esc(x.navn)}</b>`}<div class="meta">${esc(x.rolle)} · ${dot(x.parti)}${esc(x.parti)}</div></div></div></td><td>${x.tekst ? linkStocks(x.tekst) : `<span class="meta">${x.mangler ? 'Står ikke i registeret' : 'Ingen oppgitt'}</span>`}</td></tr>`).join('') || '<tr><td colspan="2" class="empty">Ingen treff.</td></tr>';
}

/* ---------- selskaper ---------- */
const polChips = ids => ids.map(i => { const r = byId[i]; return r ? `<a class="chip" href="#rep-${r.h}">${dot(r.parti)}${esc(r.navn)}</a>` : ''; }).join('');
function cosView() {
  const withRole = cos.filter(c => Object.keys(c.roles || {}).length).length;
  $('ck').innerHTML = `<div><b>${cos.length}</b><span>selskaper og organisasjoner</span></div><div><b>${new Set(cos.flatMap(c => c.ids)).size}</b><span>representanter</span></div><div><b>${withRole}</b><span>med rolle bekreftet</span></div>`;
  const f = $('cf').value, s = $('cs').value;
  const list = cos.filter(c => (f !== 'rolle' || Object.keys(c.roles || {}).length) && (f !== 'flagg' || c.flag))
    .sort((a, b) => s === 'inn' ? (RS(b.nr)?.inn || -1) - (RS(a.nr)?.inn || -1) : s === 'ans' ? b.ans - a.ans : s === 'rep' ? b.ids.length - a.ids.length || a.navn.localeCompare(b.navn, 'nb') : a.navn.localeCompare(b.navn, 'nb'));
  $('coTable').tBodies[0].innerHTML = list.map(c => `<tr data-go="org-${org(c.nr).replace(/ /g, '')}"><td><a href="#org-${org(c.nr).replace(/ /g, '')}">${esc(c.navn)}</a><div class="meta">${org(c.nr)} · ${esc(FORM[c.form] || c.form)}${flag(c.flag) ? ' · ' + flag(c.flag) : ''}</div></td><td class="hide-s">${esc(c.kommune || '–')}</td><td class="n">${RS(c.nr)?.inn != null ? `${money2(RS(c.nr).inn, RS(c.nr).valuta)}<div class="meta">${RS(c.nr).aar}</div>` : '–'}</td><td class="n hide-s">${c.ans > 0 ? nf(c.ans) : '–'}</td><td>${polChips(c.ids)}</td></tr>`).join('');
}
/** Feil fra nettleseren er på engelsk («Failed to fetch»); våre egne er på norsk. */
const netFeil = (e, ellers) => e instanceof TypeError || /fetch|network|load failed/i.test(e?.message || '') ? 'Brønnøysundregistrene svarer ikke akkurat nå. Prøv igjen om litt.' : e?.message || ellers;
async function liveSearch(q) {
  const box = $('live');
  if (q.length < 2) { box.innerHTML = '<p class="empty">Skriv minst to tegn.</p>'; return; }
  box.innerHTML = '<p class="loading">Søker …</p>';
  try {
    let d;
    if (SERVER) { const r = await fetch('/api/sok?q=' + encodeURIComponent(q.slice(0, 80))); d = await r.json(); if (!r.ok) throw new Error(d.feil); }
    else d = { treff: (await brSearch(q.slice(0, 80))).map(c => ({ ...c, politikere: (byNr[c.nr]?.ids || []).map(id => byId[id]) })) };
    box.innerHTML = d.treff.length ? `<div class="res">${d.treff.map(c => `<a href="#org-${org(c.nr).replace(/ /g, '')}"><span><b>${esc(c.navn)}</b><br><span class="meta">${org(c.nr)} · ${esc(c.kommune || '–')} · ${esc(c.nar || c.formNavn || '')}${flag(c.flag) ? ' · ' + flag(c.flag) : ''}</span></span><span>${(c.politikere || []).map(p => `<span class="chip ok">${dot(p.parti)}${esc(p.navn)}</span>`).join('')}</span></a>`).join('')}</div>` : '<p class="empty">Ingen treff.</p>';
  } catch (e) { box.innerHTML = `<p class="empty">${esc(netFeil(e, 'Søket feilet'))}</p>`; }
}
/* ---------- årsregnskap (Regnskapsregisteret, hentet i bygget) ---------- */
const RS = nr => D.regnskap?.[String(nr || '').replace(/\D/g, '')] || null;
const money2 = (v, cur = 'NOK') => v == null ? '–' : `${v < 0 ? '−' : ''}${kr(Math.abs(v))} ${cur === 'NOK' ? 'kr' : esc(cur)}`;
const chg = (a, b) => a != null && b ? `<span class="${a >= b ? 'pos' : 'neg'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(100 * (a - b) / Math.abs(b)))} %</span>` : '';
/** Nøkkeltall fra siste årsregnskap, med endring fra året før. */
function finBlock(nr, id = 'fin') {
  const r = RS(nr), n9 = String(nr || '').replace(/\D/g, '');
  if (!r) return sec(id, 'Økonomi', `<p class="meta">Har ikke levert årsregnskap til Regnskapsregisteret, eller Maktkartet har ikke hentet det. <a href="https://virksomhet.brreg.no/nb/oppslag/enheter/${n9}" rel="noopener">Se hos Brønnøysundregistrene</a></p>`);
  const f = r.forrige || {}, margin = r.inn ? Math.round(100 * r.drift / r.inn) : null, ekAndel = r.eiend ? Math.round(100 * r.ek / r.eiend) : null;
  return su(sec(id, `Økonomi ${r.aar}`, `<div class="kpis fin">
    <div><b>${money2(r.inn, r.valuta)}</b><span>driftsinntekter ${chg(r.inn, f.inn)}</span></div>
    <div><b class="${r.drift < 0 ? 'neg' : ''}">${money2(r.drift, r.valuta)}</b><span>driftsresultat${margin != null && r.inn > 0 ? ` (margin ${margin} %)` : ''}${term('driftsresultat')}</span></div>
    <div><b class="${r.res < 0 ? 'neg' : ''}">${money2(r.res, r.valuta)}</b><span>årsresultat ${chg(r.res, f.res)}</span></div>
    <div><b>${money2(r.ek, r.valuta)}</b><span>egenkapital${ekAndel != null ? ` (${ekAndel} % av eiendelene)` : ''}${term('egenkapital')}</span></div>
    <div><b>${money2(r.gjeld, r.valuta)}</b><span>gjeld</span></div>
  </div>
  ${f.aar ? `<p class="meta">Året før (${f.aar}): driftsinntekter ${money2(f.inn, r.valuta)}, årsresultat ${money2(f.res, r.valuta)}.</p>` : ''}
  <p class="meta">Årsregnskap for ${r.aar}${r.type === 'konsern' ? ' (konsern)' : ''} fra Regnskapsregisteret${r.revidert === false ? ', ikke revidert' : ''}. <a href="https://virksomhet.brreg.no/nb/oppslag/enheter/${n9}" rel="noopener">Hele regnskapet hos Brønnøysundregistrene</a></p>`), r.inn != null ? `${money2(r.inn, r.valuta)} i inntekter` : '');
}

function orgHtml(c, personer, pols) {
  const roleRows = (personer || []).map(p => { const r = p.rep && byId[p.rep]; return `<tr><td>${r ? `<a class="rep" href="#rep-${r.h}">${esc(p.navn)}</a> ${dot(r.parti)}<span class="meta">${esc(r.parti)}</span>` : esc(p.navn)}</td><td>${esc(p.rolle)}</td></tr>`; }).join('');
  const declOnly = pols.filter(p => !(personer || []).some(x => x.rep === p.id));
  const rs = RS(c.nr), s0 = safe(() => stateFor(c.navn, c.nr), null), dn = safe(() => donationsBy(c.navn), null), pn = safe(() => [...new Set([...(personer || []).filter(p => p.rep && byId[p.rep]).map(p => p.rep), ...pols.map(p => p.id).filter(id => byId[id])])], []);
  return `<a class="back" href="#selskaper">← Selskaper</a><div class="kicker">${esc(FORM[c.form] || c.formNavn || c.form || 'Selskap')}</div><div class="head"><h1>${esc(c.navn)}</h1>${followBtn('org', c.nr)}</div><div class="meta">Org.nr. ${org(c.nr)}${c.kommune ? ' · ' + esc(c.kommune) : ''}</div>${ACTS}
  ${safe(() => kort([
    `${esc(c.navn)} er ${c.nar ? `registrert innen «${esc(c.nar.replace(/^[\d.]+\s*/, '').toLowerCase())}»` : 'registrert'}${c.kommune ? ` i ${esc(c.kommune)}` : ''}${c.ans > 0 ? ` og har ${nf(c.ans)} ansatte` : ''}.${flag(c.flag) ? ` <b>${flag(c.flag)}.</b>` : ''}`,
    rs?.inn != null ? `Driftsinntektene var ${money2(rs.inn, rs.valuta)} i ${rs.aar}, og årsresultatet ${money2(rs.res, rs.valuta)}.` : '',
    pn.length ? `${pn.length === 1 ? 'Én stortingsrepresentant er' : pn.length + ' stortingsrepresentanter er'} koblet til selskapet: ${names(pn.map(id => `<a href="#rep-${byId[id].h}">${esc(byId[id].navn)}</a>`))}.` : '',
    s0 ? `Staten eier ${pctx(s0.andel)} gjennom ${esc(s0.dep)}.` : '',
    dn ? `Har gitt ${money2(dn.sum)} til politiske partier.` : '',
  ]))}
  <dl class="facts"><dt>Kommune</dt><dd>${esc(c.kommune || '–')}</dd><dt>Bransje</dt><dd>${esc(c.nar || '–')}</dd><dt>Ansatte</dt><dd>${c.ans > 0 ? nf(c.ans) : 'Ikke registrert'}</dd><dt>Registrert</dt><dd>${esc(c.ar || '–')}</dd><dt>Status</dt><dd>${flag(c.flag) || 'Aktiv'}</dd></dl>
  ${listedLink(c.nr, c.navn)}
  ${gr('Eiere og ledelse',
    su(sec('o-rol', 'Styre og ledelse', roleRows ? `<table><thead><tr><th>Navn</th><th>Rolle</th></tr></thead><tbody>${roleRows}</tbody></table>` : `<p class="empty">${c.nRoller ? `${c.nRoller} roller registrert. Henter navn fra Brønnøysund …` : 'Ingen personroller registrert.'}</p>`), pl(new Set((personer || []).map(p => p.navn)).size, 'person', 'personer')),
    pubOwnBlock(c.navn, c.nr))}
  ${gr('Økonomi og virksomhet',
    finBlock(c.nr),
    seaBlock({ nr: c.nr, navn: c.navn }),
    safe(() => oljeBlock({ nr: c.nr, navn: c.navn })),
    '<div id="oSt"></div><div id="oKon"></div><div id="oBi"></div>')}
  ${gr('Bånd til politikk og makt',
    declOnly.length ? su(sec('o-opp', 'Oppgitt i interesseregisteret', `<p>Disse har selv oppgitt selskapet: ${polChips(declOnly.map(p => p.id))}</p>`), pl(declOnly.length, 'politiker', 'politikere')) : '',
    donationHtml(c.navn),
    safe(() => moteBlock(c.navn)),
    '<div id="oJud"></div>',
    netBlock(orgNet(c, personer, pols)))}
  <div class="links"><a href="https://virksomhet.brreg.no/nb/oppslag/enheter/${org(c.nr).replace(/ /g, '')}">Brønnøysundregistrene</a></div>`;
}
async function renderOrg(nr) {
  if (!/^\d{9}$/.test(nr)) return;
  const v = $('v-org'), local = byNr[nr];
  const localPols = local ? local.ids.map(id => ({ id })) : [];
  v.innerHTML = local ? orgHtml(local, local.personer, localPols) : `<h1>Org.nr. ${org(nr)}</h1><p class="loading">Henter fra Brønnøysund …</p>`;
  if (local) { fillJudgesFor('oJud', nr, local.navn); fillStotte('oSt', nr); fillKon('oKon', nr); fillBis('oBi', nr, local.navn); }
  document.title = (local ? local.navn : 'Selskap') + ' – Maktkartet';
  try {
    let e;
    if (SERVER) { const r = await fetch('/api/enhet/' + nr); e = await r.json(); if (!r.ok) throw new Error(e.feil); }
    else { e = await brEnhet(nr); if (!e) throw new Error('Fant ikke enheten i Brønnøysund'); }
    if (location.hash.slice(1) === 'org-' + nr) { v.innerHTML = orgHtml(e, e.personer, e.politikere || []); document.title = e.navn + ' – Maktkartet'; safe(fyllActs); fillJudgesFor('oJud', nr, e.navn); fillStotte('oSt', nr); fillKon('oKon', nr); fillBis('oBi', nr, e.navn); }
  } catch (err) { if (!local) v.innerHTML = `<a class="back" href="#selskaper">← Selskaper</a><h1>Org.nr. ${org(nr)}</h1><p class="empty">${esc(netFeil(err, 'Fant ikke selskapet')).replace(/\.$/, '')}. <a href="https://virksomhet.brreg.no/oppslag/enheter/${nr}" rel="noopener">Slå opp i Brønnøysundregistrene</a>.</p>`; }
}

/* ---------- global søk ---------- */
let gi = -1;
function closeSearch() { $('gres').hidden = true; $('gq').setAttribute('aria-expanded', 'false'); $('gq').removeAttribute('aria-activedescendant'); document.body.classList.remove('sok'); gi = -1; }
function openSearch() { const b = document.querySelector('.top .bar').getBoundingClientRect(); document.body.style.setProperty('--sokt', Math.round(b.height) + 'px'); document.body.classList.add('sok'); $('gres').hidden = false; $('gq').setAttribute('aria-expanded', 'true'); gi = -1; }
/** Tomt søkefelt: det du sist så på, og snarveier til de mest brukte sidene. */
function searchTom() {
  const L = sistListe().slice(0, 5), G = [['#stortinget', 'Stortinget', 'Representantene'], ['#regjeringen', 'Regjeringen', 'Statsrådene'], ['#borsselskaper', 'Børsen', 'Alle selskapene'], ['#statsbudsjettet', 'Statsbudsjettet', 'Hva pengene går til'], ['#kart', 'Kartet', 'Hvem henger sammen med hvem']].filter(x => !L.some(y => y.h === x[0]));
  $('gres').innerHTML = (L.length ? `<div class="h">Sist besøkt</div>${L.map(x => `<a href="${hashLink(x.h)}"><span>${esc(x.t)}</span></a>`).join('')}` : '') + `<div class="h">Gå til</div>${G.map(([h, l, m]) => `<a href="${h}"><span>${l}</span><span class="meta">${m}</span></a>`).join('')}`;
  openSearch();
}
/** Løfter det beste treffet øverst og markerer bokstavene du skrev. */
function searchPynt(box, words, q) {
  const A = [...box.querySelectorAll('a')], navn = a => a.firstElementChild?.textContent.trim().toLowerCase() || '', poeng = a => { const n = navn(a).replace(/^[^\p{L}\d]+/u, ''); return n === q ? 4 : n.startsWith(q + ' ') ? 3 : n.startsWith(q) ? 2 : n.split(/[\s-]+/).some(x => x.startsWith(q)) ? 1 : 0; };
  let best = null, bp = 1; for (const a of A) { const p = poeng(a); if (p > bp) { best = a; bp = p; } }
  if (best && best !== A[0]) { const h = document.createElement('div'); h.className = 'h'; h.textContent = 'Beste treff'; box.prepend(h, best); }
  for (const h of box.querySelectorAll('.h')) if (!h.nextElementSibling || h.nextElementSibling.classList.contains('h')) h.remove();
  const re = new RegExp(`(${words.filter(w => w.length > 1).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '$^'})`, 'i');
  for (const a of A) { const W = document.createTreeWalker(a.firstElementChild || a, NodeFilter.SHOW_TEXT), T = []; while (W.nextNode()) if (!W.currentNode.parentElement.closest('.av')) T.push(W.currentNode);
    for (const t of T) { const d = t.data.split(re); if (d.length < 3) continue; const s = document.createElement('span'); s.append(...d.map((x, i) => { if (i % 2 === 0) return x; const m = document.createElement('mark'); m.textContent = x; return m; })); t.replaceWith(s); } }
}
function globalSearch() {
  const q = $('gq').value.trim().toLowerCase(), box = $('gres');
  if (!q) return document.activeElement === $('gq') ? searchTom() : closeSearch();
  const words = q.split(/\s+/);
  const rs = reps.filter(r => words.every(w => r.key.includes(w))).slice(0, 6);
  const cs = cos.filter(c => words.every(w => c.key.includes(w))).slice(0, 5);
  const gs = govs.filter(g => words.every(w => (g.navn + ' ' + g.tittel + ' ' + g.dep).toLowerCase().includes(w))).slice(0, 5);
  const is = [...insiders.values()].filter(x => words.every(w => (x.navn + ' ' + x.list.map(i => i.sel).join(' ')).toLowerCase().includes(w))).slice(0, 5);
  const ss = [...stocks.values()].filter(st => words.every(w => (st.navn + ' ' + (st.tick || '')).toLowerCase().includes(w))).slice(0, 5);
  const ps = P ? Object.keys(P.partier).filter(p => words.every(w => (pname(p) + ' ' + short(p) + ' ' + P.partier[p].leder).toLowerCase().includes(w))) : [];
  const treff = (ps.length ? '<div class="h">Partier</div>' + ps.map(p => `<a href="#parti-${p}"><span>${dot(p)}${esc(pname(p))}</span><span class="meta">${esc(P.partier[p].leder)}</span></a>`).join('') : '') + (gs.length ? '<div class="h">Regjeringen</div>' + gs.map(g => `<a href="#statsrad-${hid(g.id)}"><span class="who">${avatar(govKeys(g), g.navn, g.parti)}${esc(g.navn)}</span><span class="meta">${esc(g.tittel)}</span></a>`).join('') : '') + (rs.length ? '<div class="h">Representanter</div>' + rs.map(r => `<a href="#rep-${r.h}"><span class="who">${avatar(['rep:' + r.id], r.navn, r.parti)}${esc(r.navn)}</span><span class="meta">${esc(r.parti)} · ${esc(r.fylke)}</span></a>`).join('') : '') +
    (ss.length ? '<div class="h">Aksjer på Oslo Børs</div>' + ss.map(st => `<a href="#aksje-${st.k}"><span>${esc(st.navn)}</span><span class="meta">${esc(st.tick || '')} · ${st.ins.length} innsidehandler</span></a>`).join('') : '') +
    (is.length ? '<div class="h">Innsidere på Oslo Børs</div>' + is.map(x => `<a href="#person-${x.s}"><span class="who">${avatar(['ins:' + x.s], x.navn)}${esc(x.navn)}</span><span class="meta">${esc([...new Set(x.list.map(i => i.sel))].slice(0, 2).join(', '))}</span></a>`).join('') : '') +
    (cs.length ? '<div class="h">Selskaper koblet til politikere</div>' + cs.map(c => `<a href="#org-${org(c.nr).replace(/ /g, '')}"><span>${esc(c.navn)}</span><span class="meta">${org(c.nr)}</span></a>`).join('') : '') +
    extraSearch(words);
  box.innerHTML = (treff || `<div class="tom"><b>Ingen treff på «${esc($('gq').value.trim())}»</b>Prøv et etternavn eller en del av navnet, eller søk i hele Enhetsregisteret.</div>`) +
    `<div class="h">Hele Enhetsregisteret</div><button type="button" data-live><span>Søk «${esc($('gq').value.trim())}» i Brønnøysund</span></button>`;
  safe(() => searchPynt(box, words, q));
  openSearch();
}
/** Søk i dommere, statens selskaper, svingdøra og aviser. Dommerne lastes første gang søkefeltet brukes. */
function extraSearch(words) {
  const has = t => words.every(w => String(t).toLowerCase().includes(w)), grp = (h, items) => items.length ? `<div class="h">${h}</div>` + items.join('') : '';
  if (!JUD && !judP) loadJudges().then(() => $('gq').value.trim() && !$('gres').hidden && globalSearch());
  const ju = (JUD?.liste || []).filter(j => has(j.navn + ' ' + (j.domstol || ''))).slice(0, 4).map(j => `<a href="#dommer-${j.id}"><span>${esc(j.navn)}</span><span class="meta">${esc([j.tittel, j.domstol].filter(Boolean).join(', '))}</span></a>`);
  const sc = (ST().eierskap?.selskaper || []).filter(x => has(x.navn)).slice(0, 4).map(x => { const st = stockByName(x.navn); return `<a href="#${st ? 'aksje-' + st.k : 'org-' + x.nr}"><span>${esc(x.navn)}</span><span class="meta">Staten eier ${pctx(x.andel)}</span></a>`; });
  const seen = new Set(), dr = (ST().karantene?.vedtak || []).filter(v => !v.merknad && has(v.navn + ' ' + (v.til || '')) && !seen.has(v.navn) && seen.add(v.navn)).slice(0, 4).map(v => `<a href="#svingdora"><span>${esc(v.navn)}</span><span class="meta">${esc(v.til || 'Karantenenemnda')} · ${sdate(v.d)}</span></a>`);
  const av = (D.medier?.aviser || []).filter(a => has(a.navn + ' ' + a.eier.join(' '))).slice(0, 3).map(a => `<a href="#mediene"><span>${esc(a.navn)}</span><span class="meta">${esc(a.eier.join(', ') || 'Avis')}</span></a>`);
  const mk = arAll().filter(x => x.href.startsWith('#makt-') && has(x.navn + ' ' + x.rolle)).slice(0, 4).map(x => `<a href="${x.href}"><span>${esc(x.navn)}</span><span class="meta">${esc(cut(x.rolle || x.gruppe, 50))}</span></a>`);
  const bu = Object.entries(BF().sider).filter(([k, x]) => has(`${x.navn} statsbudsjettet ${BORD[k] || ''}`)).sort(([, x], [, y]) => has(y.navn) - has(x.navn)).slice(0, 4).map(([k, x]) => `<a href="#budsjett-${k}"><span>${esc(x.navn)}</span><span class="meta">${{ ramme: 'Ramme', utgift: 'Utgift', inntekt: 'Inntekt' }[x.type]} i statsbudsjettet</span></a>`);
  if (!PV && !pvP && D.paavInfo) loadPaav().then(() => $('gq').value.trim() && !$('gres').hidden && globalSearch());
  const lo = PV ? lobbyIdx(PV).L.filter(o => o.H.length && has(o.n)).sort((a, b) => b.H.length - a.H.length).slice(0, 4).map(o => `<a href="#lobby-${esc(o.s)}"><span>${esc(o.n)}</span><span class="meta">${pl(o.H.length, 'høring', 'høringer')}</span></a>`) : [];
  if (!BIS && !bisP && D.bistandInfo) loadBis().then(() => $('gq').value.trim() && !$('gres').hidden && globalSearch());
  const bl = BIS ? bisSum(r => r[2], BIS.rader, 'alle').filter(([c]) => erLand(c) && has(landNavn(c) + ' bistand')).slice(0, 4).map(([c, b]) => `<a href="#land-${c}"><span>${esc(landNavn(c))}</span><span class="meta">${tk(b)} i bistand</span></a>`) : [];
  const bm = BIS ? bisSum(r => r[5], BIS.rader, 'alle').filter(([i]) => i >= 0 && !UTENNAVN.test(BIS.part[i][0]) && has(`${BIS.part[i][0]} ${BIS.part[i][3]}`)).slice(0, 4).map(([i, b]) => `<a href="#mottaker-${BIS.slug[i]}"><span>${esc(BIS.part[i][0])}</span><span class="meta">${tk(b)} i bistand</span></a>`) : [];
  return grp('Land som får bistand', bl) + grp('Får bistandspenger', bm) + grp('Gir innspill til Stortinget', lo) + grp('Statsbudsjettet', bu) + grp('Dommere', ju) + grp('Andre med makt', mk) + grp('Statens selskaper', sc) + grp('Svingdøra', dr) + grp('Aviser', av);
}
function goLive() {
  const q = $('gq').value.trim(); $('liveQ').value = q; closeSearch();
  if (location.hash !== '#selskaper') location.hash = 'selskaper';
  liveSearch(q);
}

/* ---------- fargevalg (forsøk) ---------- */
// Standard er avisutseendet med seksjonsfarger. ?farge=laks|bla|seksjon|hvit prøver andre farger; velgeren vises bare da.
const FARGER = [['seksjon', 'Seksjonsfarger'], ['laks', 'Laks'], ['bla', 'Blå'], ['hvit', 'Hvit']];
(() => {
  let t = null; try { t = new URLSearchParams(location.search).get('farge'); if (t) localStorage.setItem('farge', t); else t = localStorage.getItem('farge'); } catch { }
  if (!t || !FARGER.some(x => x[0] === t)) return;
  const set = v => { document.documentElement.dataset.farge = v; try { localStorage.setItem('farge', v); } catch { } box.querySelectorAll('button[data-t]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === v))); };
  const box = document.createElement('div'); box.className = 'temavelger'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Prøv farger');
  box.innerHTML = '<b>Farger:</b>' + FARGER.map(([k, l]) => `<button type="button" data-t="${k}">${l}</button>`).join('') + '<button type="button" data-x aria-label="Skjul velgeren">✕</button>';
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) box.remove(); else set(b.dataset.t); });
  document.body.append(box); set(t);
})();

/* ---------- oppstart ---------- */
(async () => {
  try { prepare(await load()); } catch (e) {
    $('boot').innerHTML = '<h1>Vi får ikke hentet opplysningene</h1><p>Sjekk at du er på nett, og prøv igjen.</p><p><button type="button" class="btn" id="bootOm">Prøv igjen</button></p>';
    $('bootOm').addEventListener('click', () => location.reload()); return;
  }
  $('repsLede').textContent = `${reps.length} representanter. Klikk et sete eller en rad for å se verv, selskaper, aksjehandler og spørsmål. Oppdatert ${date(D.hentet, true)}.`;
  safe(() => { const gp = new Set(govs.map(g => g.parti)), seats = reps.filter(r => gp.has(r.parti)).length, own = holdings.filter(x => x.gruppe === 'Stortinget' && x.eier).length, trd = new Set(D.trades.map(t => t.rep)).size, q = reps.reduce((a, r) => a + num(r.q), 0), np = new Set(reps.map(r => r.parti)).size;
    $('stKort').innerHTML = kort([
      `Stortinget har ${reps.length} representanter fra ${np} partier. Et flertall krever ${Math.floor(reps.length / 2) + 1} stemmer${gp.size ? `, og regjeringspartiene har ${seats}` : ''}.`,
      `${own} representanter har oppgitt aksjer eller eierandeler i selskaper, og ${trd} har meldt aksjehandler denne perioden.${term('interesseregister')}`,
      q ? `De har stilt ${nf(q)} spørsmål til regjeringen denne perioden.` : '',
    ]); });
  $('foot').textContent = `Data fra Stortinget, Stortingets interesseregister (${date(D.regDato, true)}) og Brønnøysundregistrene. Oppdatert ${date(D.hentet, true)}.`;
  { const h = new Date(D.hentet); $('dateline').innerHTML = `<b>Oppdatert ${h.toLocaleDateString('nb-NO', { timeZone: 'Europe/Oslo', day: 'numeric', month: 'short' })} kl. ${h.toLocaleTimeString('nb-NO', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit' })}</b><a href="#om">Kilder og metode</a>`; }
  omView();
  [...new Set(reps.map(r => r.fylke))].sort((a, b) => a.localeCompare(b, 'nb')).forEach(f => $('fy').add(new Option(f, f)));
  Object.entries(D.kom).sort((a, b) => a[1].localeCompare(b[1], 'nb')).forEach(([k, v]) => $('ko').add(new Option(v, k)));
  for (const sel of ['vp', 'np', 'fp']) PORDER().filter(p => D.parti[p]).forEach(p => $(sel).add(new Option(pname(p), p)));
  [...new Set(allNews().map(n => n.kilde))].sort().forEach(s => $('ns').add(new Option(s, s)));
  for (const f of [homeView, questionsView, govView, chamber, repList, tradesView, cosView, partiesView, votesView, agreeView, promisesView, newsView, factsView, dummiesView]) safe(f);
  $('v-dummies').addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]'), go = e.target.closest('[data-go-q]'), a = e.target.closest('[data-a]');
    const top = () => { const el = $('duTabs'); if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().top > innerHeight * .6) el.scrollIntoView({ block: 'start' }); };
    if (tab) DU.tab = tab.dataset.tab;
    if (go) DU.i = Math.max(0, Math.min(D.dummies.tema.length, Number(go.dataset.goQ)));
    if (tab || go) { dummiesView(); top(); return; }
    if (a) {
      const id = a.dataset.a; DU.ans[id] = Number(a.dataset.v); DU.sel.add(id); duAutoSave();
      for (const b of a.parentNode.children) b.setAttribute('aria-pressed', b === a);
      setTimeout(() => { if (D.dummies.tema[DU.i]?.id === id) { DU.i++; duResult(); top(); } }, 260);
    } else if (e.target.id === 'duReset') { DU.sel.clear(); DU.ans = {}; DU.vik = {}; DU.i = 0; dummiesView(); top(); }
  });
  $('v-dummies').addEventListener('change', e => { const w = e.target.dataset.w; if (w) { DU.vik[w] = e.target.checked; DU.sel.add(w); $('duPanel').querySelector('.qside').innerHTML = duMini(); duAutoSave(); } });
  kontoInit();
  document.addEventListener('click', e => { if (e.target.closest('#v-konto, [data-f], [data-login]')) kontoClick(e); });
  $('v-dummies').addEventListener('change', e => { if (e.target.id === 'duConsent' && e.target.checked) setConsent(true); });
  $('v-konto').addEventListener('change', async e => {
    const felt = { koEpost: 'epostvarsler', koUke: 'ukesbrev' }[e.target.id]; if (!felt) return;
    try { await api(`profiles?id=eq.${KO.s.user.id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ [felt]: e.target.checked }) }); KO.profil[felt] = e.target.checked; }
    catch (err) { e.target.checked = !e.target.checked; alertBox(err.message); }
  });
  [...new Set(holdings.map(x => x.gruppe))].forEach(g => $('hg').add(new Option(g, g)));
  PORDER().filter(p => D.parti[p]).forEach(p => $('hp').add(new Option(pname(p), p)));
  holdingsView(); ['hg', 'hp', 'hq', 'hh'].forEach(id => $(id).addEventListener('input', holdingsView));
  insiderView(); ['it', 'iq', 'ip'].forEach(id => $(id).addEventListener('input', insiderView));
  bourseView(); listedView(); moneyView(); shortView(); seaView(); flaggingView(); ['fr', 'fq'].forEach(id => $(id).addEventListener('input', flaggingView));
  ['lq', 'lm', 'ls'].forEach(id => $(id).addEventListener('input', listedView));
  ['vp', 'vf'].forEach(id => $(id).addEventListener('input', votesView));
  ['np', 'ns'].forEach(id => $(id).addEventListener('input', newsView));
  $('fp').addEventListener('input', factsView); $('ft').addEventListener('input', factsView);
  $('promFilter').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { promStatus = b.dataset.st; promisesView(); } });

  safe(peekWire);
  // Aksjonærregisteret i bakgrunnen: når filen er kommet, tegnes siden du står på på nytt (profiler, kartet, oversikten)
  if (D.aksjonaerMeta) setTimeout(() => loadAR().then(a => { if (!a) return; safe(homeMap); const h = location.hash; if (/^#(rep|statsrad|dommer|makt|aksjeposter|aksjonaerer|kart)/.test(h)) { const v = $('v-aksjonaerer'); if (v) delete v.dataset.ok; safe(holdingsView); if (/^#kart/.test(h)) kartView(h.length > 6 ? decodeURIComponent(h.slice(6)) : undefined); else route(); } }), 300);
  // Hurtigtaster: / eller Ctrl/Cmd+K hopper til søket
  addEventListener('keydown', e => {
    const typing = e.target.closest?.('input,textarea,select,[contenteditable]');
    if ((e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); $('gq').focus(); $('gq').select(); }
  });
  document.addEventListener('click', e => {
    const th = e.target.closest('th[data-sort]'); if (th && !e.target.closest('a,button,select,input')) { sortBy(th); return; }
    { const kc = e.target.closest('[data-kortcopy]'); if (kc) { kortCopy(kc); return; } }
    if (e.target.closest('[data-glem]')) { store.set('eye-sist', null); sistVis(); }
    if (e.target.closest('[data-sok]')) { $('gq').focus(); return; }
    { const d = e.target.closest('[data-del]'); if (d) { delSide(); return; } }
    if (e.target.closest('#totop')) { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('main').focus({ preventScroll: true }); }
  });
  // Filtrene tegner tabellen på nytt: da gjelder ikke kolonnesorteringen lenger
  document.addEventListener('input', () => { for (const th of document.querySelectorAll('th[aria-sort]:not([aria-sort=none])')) th.setAttribute('aria-sort', 'none'); setTimeout(() => safe(sortableTables), 60); });
  document.addEventListener('keydown', e => { const th = e.target.closest?.('th[data-sort]'); if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th); } });
  // «Til toppen» når du har bladd langt ned
  { const b = $('totop'); let shown = false; addEventListener('scroll', () => { const s = scrollY > innerHeight * 1.5; if (s !== shown) { shown = s; b.hidden = !s; } }, { passive: true }); }
  $('leg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; off.has(b.dataset.p) ? off.delete(b.dataset.p) : off.add(b.dataset.p); legend(); repList(); });
  ['fy', 'ko', 'so'].forEach(id => $(id).addEventListener('input', repList));
  [...new Set(trades.map(x => x.r.parti))].sort().forEach(p => $('tpp').add(new Option(pname(p), p)));
  $('tt').addEventListener('input', tradesView); $('tpp').addEventListener('input', tradesView); $('tper').addEventListener('input', tradesView);
  ['cf', 'cs'].forEach(id => $(id).addEventListener('input', cosView));
  $('liveForm').addEventListener('submit', e => { e.preventDefault(); liveSearch($('liveQ').value.trim()); });
  document.addEventListener('click', e => {
    if (e.target.closest('.skip')) { e.preventDefault(); $('main').focus(); return; }
    const tb = e.target.closest('.term'); if (tb) { e.preventDefault(); e.stopPropagation(); tipToggle(tb); return; }
    if (!e.target.closest('.tip')) tipToggle(null);
    const j = e.target.closest('[data-jump]');
    if (j) { e.preventDefault(); (j.closest('.view')?.querySelector('#' + CSS.escape(j.dataset.jump)) || document.getElementById(j.dataset.jump))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const tr = e.target.closest('tr[data-go]');
    if (tr && !e.target.closest('a')) location.hash = tr.dataset.go;
    if (e.target.closest('[data-live]')) goLive();
    if (!e.target.closest('.search')) closeSearch();
  });
  $('gq').addEventListener('input', globalSearch);
  $('gq').addEventListener('focus', () => globalSearch());
  $('sokX').addEventListener('click', () => { $('gq').value = ''; closeSearch(); $('gq').blur(); });
  // Kort hjelpetekst når feltet er smalt
  { const m = matchMedia('(max-width:560px)'), lang = $('gq').placeholder, sett = () => { $('gq').placeholder = m.matches ? 'Søk' : lang; }; sett(); m.addEventListener('change', sett); }
  $('gq').addEventListener('keydown', e => {
    const items = [...$('gres').querySelectorAll('a,button')];
    if (e.key === 'Escape') { closeSearch(); return; }
    if (e.key === 'Tab') { closeSearch(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); gi = (gi + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((x, i) => { x.classList.toggle('on', i === gi); x.id = 'gr' + i; }); $('gq').setAttribute('aria-activedescendant', 'gr' + gi); items[gi]?.scrollIntoView({ block: 'nearest' }); return; }
    if (e.key === 'Enter') { e.preventDefault(); const t = items[gi >= 0 ? gi : 0]; if (!t) return; if (t.dataset.live !== undefined) goLive(); else { location.hash = t.getAttribute('href').slice(1); $('gq').blur(); } }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.tip')) { const b = document.querySelector('.term[aria-expanded=true]'); tipToggle(null); b?.focus(); } });
  addEventListener('hashchange', () => { tipToggle(null); route(); });
  try { route(); } finally { document.body.classList.remove('lading'); $('boot').remove(); }
  rulWire();
  if (history.state?.y) scrollTo(0, history.state.y);
})();
