// Habilitetsradaren: saker på Stortinget der representanter som behandler saken (komiteen, saksordføreren
// eller de som stemte) eier aksjer i, har handlet eller har verv i selskaper som saken nevner, eller som er
// i bransjen saken gjelder. Bare fakta fra offentlige registre – et treff betyr ikke at noen er inhabile.

/** Bransjer: [nøkkel, navn, når saken gjelder bransjen, når selskapet er i bransjen]. */
// Ordene må gjelde bransjen selv: «finansieringsforskriften» er ikke bank, «kraftig» og «ikrafttredelse» er ikke strøm,
// og «strong financial position» i en børsmelding gjør ikke selskapet til en bank.
export const SEKTORER = [
  ['sjomat', 'Sjømat og havbruk', /havbruk|oppdrett|\blaks|akvakultur|\bfiskeri|fiskeflåte|sjømat|kvotesystem/i, /salmon|seafood|aquacultur|fishing|fishery|havbruk|akvakultur|fiske|sjømat|oppdrett|\blaks/i],
  ['olje', 'Olje og gass', /petroleum|\bolje(?!fond|penge)|\bgass|\bsokkel|kontinentalsokkel|leteaktivitet|feltutbygging|bensin|diesel/i, /\boil (?:and|&) (?:natural )?gas|\boil (?:compan|field|service|product|explor|major)|crude oil|natural gas|petroleum|offshore drilling|drilling (?:rig|contractor|compan)|seismic|subsea|råolje|\bolje(?!r\b|maling)/i],
  ['kraft', 'Kraft og energi', /(?:\b|vind|vann|kjerne|gass|sol|atom|sjø)kraft(?!ig|full|tak|fôr|for\b|anstreng|sentrum)|\bstrøm(?!ning|lin)|norgespris|havvind|nettleie|elektrisitet|\benergi(?!sk)/i, /power (?:plant|generation|production|producer|compan|sector|grid)|renewable|hydropower|electricit|(?:\b|vann|vind)kraft|elektrisitet/i],
  ['finans', 'Bank og finans', /\bbank(?!kort)|sparebank|\bfinans(?:foretak|marked|institusjon|tilsyn|næring|avtale)|kredittinstitusjon|\bforsikring|verdipapir|kapitalmarked|boliglån/i, /\bbank(?:s|ing)?\b|insurance|financial services|asset manage|forsikring|sparebank|kredittforetak/i],
  ['eiendom', 'Bolig og eiendom', /\bbolig|\beiendom|\bhusleie|plan- og bygningsloven|tomtefeste/i, /real estate(?! (?:market|classif|listing|portal|ad))|property (?:develop|manage|invest|compan)|\beiendom|boligbygg/i],
  ['shipping', 'Skipsfart', /skipsfart|\brederi|sjøfart|tonnasjeskatt|\bskip\b|\bskipene\b/i, /shipping|\btankers?\b|dry bulk|\blng carrier|container ship|\brederi|sjøfart/i],
  ['forsvar', 'Forsvar', /\bforsvars(?!lig|dyktig|advokat)|våpen|ammunisjon|militær/i, /defen[cs]e (?:indus|compan|system|contract|tech)|weapon|ammunition|missile|\bforsvars/i],
  ['tele', 'Telekom og teknologi', /\bekom(?!m)|telekom|bredbånd|mobilnett|datasent|kunstig intelligens/i, /telecom|mobile network|broadband|semiconductor|data cent|telekom/i],
  ['helse', 'Legemidler og helse', /legemiddel|legemidler|\bapotek|bioteknologi|medisinsk utstyr/i, /pharma|biotech|medical device|legemiddel|\bapotek/i],
  ['medier', 'Medier', /\bmedie(?!lem)|pressestøtte|kringkasting|\bnrk\b|redaktør/i, /media (?:company|group|house)|newspaper|broadcast|\bmedie(?:hus|selskap|konsern)|\bavis/i],
  ['mat', 'Landbruk og dagligvare', /landbruk|jordbruk|matvare|dagligvare|matkjede/i, /grocery|agricultur|food producer|dagligvare|landbruk/i],
  ['transport', 'Samferdsel og luftfart', /luftfart|\bfly(?:plass|selskap)|jernbane|\bferje|samferdsel/i, /airline|aviation|railway|\bferry|flyselskap/i],
  ['industri', 'Mineraler og industri', /\bmineral|\bgruve|havbunnsmineral|aluminium|prosessindustri/i, /\bmining|\bmineral|alumin|metals\b|fertili[sz]er|gjødsel/i],
];
// Saker som handler om alt på én gang. De gir bare treff når et selskap nevnes med navn.
const BRED = /budsjett|bevilgning|omprioritering|nysaldering|årsmelding|riksrevisjon|skatter og avgifter|skatte- og avgifts|tilfeldige utgifter|utgifter og inntekter|90-poster|rammeområde|rammevedtak|kommuneproposisjon|perspektivmelding/i;
const MAXSEK = 3; // treffer en sak flere bransjer enn dette, er den for bred til at bransjen sier noe
const SUFFIX = /\s+\b(ASA|AS|SA|AB|LTD|PLC|INC|HOLDING|GROUP|GRUPPEN)\b\.?$/i;
export const coBase = s => String(s || '').replace(/[«»"]/g, '').replace(SUFFIX, '').replace(SUFFIX, '').trim();
const pen = s => /[a-zæøå]/.test(s) || String(s).length < 5 ? s : String(s).toLowerCase().replace(/(^|[\s\-/&])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const key = s => coBase(s).toLowerCase().replace(/[^a-z0-9æøå]+/g, ' ').trim();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Regex som finner et selskapsnavn som eget ord (også «Equinors»). Korte og vanlige navn gir ikke treff. */
const PLACE = /^(kongsberg|bergen|oslo|stavanger|trondheim|tromsø|bodø|hafslund|orkla|lerøy|vest|nord|sør|midt|helgeland|sogn|telemark|agder|romerike|ringerike|østfold|hedmark)$/i;
const nameRe = n => { let b = coBase(n); if (PLACE.test(b)) { const full = String(n).replace(/\s+\b(ASA|AS)\b\.?$/i, '').trim(); if (full.toLowerCase() === b.toLowerCase()) return null; b = full; } if (b.length < 4 || /^(norsk|norge|norway|nordic|scandinavian|first|bank|group)$/i.test(b)) return null; return new RegExp(`(^|[^\\wæøå])${esc(b).replace(/\s+/g, '\\s+')}s?(?![\\wæøå])`, 'i'); };
const flat = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Hvem som fremmer et forslag, er ikke det saken handler om: «Representantforslag fra stortingsrepresentantene A, B og C om …». */
export const utenForslagsstillere = t => String(t || '').replace(/\s+(?:fra|av)\s+(?:stortings)?representant(?:en|ene)?\s+.*?\s+om\s+/giu, ' om ');
/** Navnene på folk i salen. Et selskap som heter det samme som en person, må stå med selskapsform for å telle. */
export function personNavn(reps) { const hele = new Set(), etter = new Set(); for (const r of reps) { const w = flat(r.navn).split(' '); hele.add(w.join(' ')); if (w.length > 1) { hele.add(w[0] + ' ' + w.at(-1)); etter.add(w.at(-1)); } } return { hele, etter }; }
/** Nevner teksten selskapet? Navnet må stå med stor forbokstav, og navn som også er personnavn må ha AS, ASA eller lignende bak. */
export function nevner(text, x, folk) {
  if (!x.re) return false;
  const n = flat(x.navn), person = folk.hele.has(n) || folk.etter.has(n);
  for (const m of String(text).matchAll(new RegExp(x.re.source, 'giu'))) {
    const at = m.index + m[1].length, ord = text.slice(at, m.index + m[0].length), rest = text.slice(m.index + m[0].length);
    const form = /^\s+(?:ASA|AS|SA|SF|RHF|AB)(?![\p{L}])/u.test(rest);
    if (form) return true;
    if (person || !/^[\p{Lu}\d]/u.test(ord)) continue;
    // Første ord i tittelen har alltid stor bokstav. Et enkelt ord der er bare et navn når selskapet er på børs
    if (at === 0 && !/\s/.test(ord) && !x.tick) continue;
    return true;
  }
  return false;
}
/** Samme sak behandles ofte som to (S-delen og L-delen). De vises som én, med alle voteringene. */
export function slaaSammen(saker) {
  const m = new Map();
  for (const s of saker) {
    const t = s.korttittel || s.tittel || '', base = t.replace(/\s*\((?:S|L|Lov|Stortings)-?\s?(?:del|vedtak)?(?:en)?\)\s*$/i, '');
    if (base === t) { m.set('id' + s.id, { ...s, ids: [s.id] }); continue; }
    const k = (s.komite?.id || '') + '|' + base, o = m.get(k);
    if (!o) m.set(k, { ...s, korttittel: base, ids: [s.id] });
    else { o.ids.push(s.id); o.saksordfoerer_liste = [...(o.saksordfoerer_liste || []), ...(s.saksordfoerer_liste || [])]; o.emne_liste = [...(o.emne_liste || []), ...(s.emne_liste || [])]; if (s.status !== 1) o.status = s.status; }
  }
  return [...m.values()];
}
const days = (a, b) => Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 864e5);

/** Hva hver representant har av interesser i selskaper: handler, eierskap (§ 9) og verv (Enhetsregisteret). */
export function interests({ reps = [], trades = [], cos = [], aksjer = {} }) {
  const stocks = Object.values(aksjer || {}).filter(a => a?.navn), byKey = new Map(stocks.map(a => [key(a.navn), a]));
  const out = new Map();
  const add = (rep, navn, patch) => {
    if (!rep || !navn) return; const k = key(navn); if (!k) return;
    const m = out.get(rep) || out.set(rep, new Map()).get(rep);
    const x = m.get(k) || { navn: pen(coBase(navn)), handler: [], roller: [] };
    if (patch.handel) x.handler.push(patch.handel);
    if (patch.roller) x.roller.push(...patch.roller.filter(r => !x.roller.includes(r)));
    if (patch.eier) x.eier = true; if (patch.oppgitt) x.oppgitt = true;
    if (patch.nar) x.nar = patch.nar; if (patch.nr) x.nr = patch.nr;
    const st = byKey.get(k); if (st) { x.tick = st.tick; x.st = st; }
    m.set(k, x);
  };
  for (const t of trades) add(t.rep, t.sel, { handel: { d: t.d, k: t.k, ant: t.ant, ver: t.ver } });
  for (const c of cos) {
    for (const [rep, roles] of Object.entries(c.roles || {})) add(rep, c.navn, { roller: roles, nr: c.nr, nar: c.nar });
    for (const rep of c.decl || []) add(rep, c.navn, { oppgitt: true, nr: c.nr, nar: c.nar });
  }
  // Eierskap i fritekst (§ 9): børsselskaper og selskaper representanten har handlet, nevnt med navn
  const names = [...new Map([...stocks.map(a => [key(a.navn), a.navn]), ...trades.map(t => [key(t.sel), t.sel])]).values()].map(n => [n, nameRe(n)]).filter(([, re]) => re);
  for (const r of reps) { const t = r.reg?.['9']; if (!t) continue; for (const [n, re] of names) if (re.test(t)) add(r.id, n, { eier: true }); }
  for (const m of out.values()) for (const x of m.values()) {
    const txt = [x.navn, x.nar, ...(x.st?.bransje || []), x.st?.om, x.st?.wdesc].filter(Boolean).join(' ');
    x.sektorer = SEKTORER.filter(s => s[3].test(txt)).map(s => s[0]);
    x.re = nameRe(x.navn);
    delete x.st;
  }
  return out;
}

/**
 * Bygger radaren.
 * saker: [{ id, korttittel, tittel, status, komite: { id, navn }, emne_liste, saksordfoerer_liste, henvisning, sist_oppdatert_dato }]
 * stemmer: [{ sak, d, tema, vedtatt, res: [[repId, parti, 'for'|'mot'|'borte']] }]
 */
export function buildRadar({ saker = [], stemmer = [], reps = [], trades = [], cos = [], aksjer = {}, kom = {}, today = new Date().toISOString().slice(0, 10) }) {
  const ints = interests({ reps, trades, cos, aksjer }), byRep = new Map(reps.map(r => [r.id, r])), folk = personNavn(reps);
  const votesBySak = new Map(); for (const v of stemmer) { if (!votesBySak.has(v.sak)) votesBySak.set(v.sak, []); votesBySak.get(v.sak).push(v); }
  const out = [];
  for (const s of slaaSammen(saker)) {
    const tittel = s.korttittel || s.tittel || ''; if (!tittel || /^(?:meddelelse|anmodning) fra/i.test(tittel)) continue; // beskjeder om saken, ikke saken selv
    const emner = (s.emne_liste || []).map(e => e?.navn).filter(Boolean);
    const titler = [tittel, s.tittel].filter(Boolean).map(utenForslagsstillere), text = [...titler, ...emner].join(' · ');
    const alle = BRED.test(titler.join(' ')) ? [] : SEKTORER.filter(x => x[2].test(text)).map(x => x[0]), sek = alle.length > MAXSEK ? [] : alle;
    const votes = s.ids.flatMap(id => votesBySak.get(id) || []), vd = votes.map(v => v.d).filter(Boolean).sort();
    const komId = s.komite?.id || null, ord = new Set((s.saksordfoerer_liste || []).map(x => x?.id).filter(Boolean));
    // Hvem behandler saken: komiteen, saksordføreren og alle som stemte
    const who = new Map();
    const touch = (id, rolle) => { const w = who.get(id) || who.set(id, { roller: new Set(), st: { for: 0, mot: 0, borte: 0 } }).get(id); if (rolle) w.roller.add(rolle); return w; };
    if (komId) for (const r of reps) if ((r.kom || []).includes(komId)) touch(r.id, 'kom');
    for (const id of ord) touch(id, 'ord');
    for (const v of votes) for (const [id, , val] of v.res || []) { if (!id) continue; const w = touch(id, 'stemte'); if (val in w.st) w.st[val]++; }
    const pers = [];
    for (const [id, w] of who) {
      const m = ints.get(id); if (!m || !byRep.has(id)) continue;
      const hit = [];
      for (const x of m.values()) {
        const navn = titler.some(t => nevner(t, x, folk)), br = !navn && x.sektorer.filter(k => sek.includes(k));
        if (!navn && !br?.length) continue;
        const handler = x.handler.map(h => ({ ...h, dager: vd.length ? Math.min(...vd.map(d => days(d, h.d))) : null, før: vd.length ? h.d <= vd.at(-1) : null })).sort((a, b) => b.d.localeCompare(a.d));
        hit.push({ sel: x.navn, ...(x.tick ? { tick: x.tick } : {}), ...(x.nr ? { nr: x.nr } : {}), grunn: navn ? 'navn' : 'bransje', sektor: navn ? undefined : br[0], eier: x.eier || undefined, oppgitt: x.oppgitt || undefined, roller: x.roller.length ? x.roller : undefined, handler: handler.slice(0, 8), antHandler: handler.length });
      }
      if (!hit.length) continue;
      hit.sort((a, b) => (a.grunn === 'navn' ? 0 : 1) - (b.grunn === 'navn' ? 0 : 1) || (b.roller ? 1 : 0) - (a.roller ? 1 : 0) || b.antHandler - a.antHandler);
      const naer = Math.min(...hit.flatMap(h => h.handler.map(t => t.dager ?? Infinity)));
      pers.push({ id, roller: [...w.roller], st: w.roller.has('stemte') ? w.st : undefined, int: hit.slice(0, 6), naer: Number.isFinite(naer) ? naer : undefined });
    }
    if (!pers.length) continue;
    const navn = [...new Set(pers.flatMap(p => p.int.filter(i => i.grunn === 'navn').map(i => i.sel)))];
    const nær = pers.filter(p => p.naer != null && p.naer <= 30).length;
    pers.sort((a, b) => (b.roller.includes('ord') - a.roller.includes('ord')) || (b.roller.includes('kom') - a.roller.includes('kom')) || ((a.naer ?? 999) - (b.naer ?? 999)) || b.int.length - a.int.length);
    const d = vd.at(-1) || iso(s.sist_oppdatert_dato) || null;
    const score = navn.length * 10 + nær * 6 + pers.filter(p => p.roller.includes('kom') || p.roller.includes('ord')).length * 3 + pers.length + (s.status !== 1 ? 4 : 0) + (d && days(d, today) < 60 ? 3 : 0);
    out.push({ id: s.id, ider: s.ids.length > 1 ? s.ids : undefined, t: tittel, kom: komId ? (s.komite?.navn || kom[komId] || komId) : null, komId, status: s.status === 1 ? 'behandlet' : 'til behandling', d, henv: s.henvisning || undefined,
      grunn: { navn, sektorer: [...new Set(pers.flatMap(p => p.int.map(i => i.sektor)).filter(Boolean))] }, emner: emner.length ? emner.slice(0, 4) : undefined,
      voteringer: votes.length ? votes.length : undefined, vedtatt: votes.length ? votes.some(v => v.vedtatt) : undefined, nær, score, pers: pers.slice(0, 40) });
  }
  out.sort((a, b) => b.score - a.score || (b.d || '').localeCompare(a.d || ''));
  const saker2 = out.slice(0, 250);
  return {
    hentet: today, kilde: 'Stortingets åpne data (saker, komiteer, voteringer), Stortingets interesseregister, Enhetsregisteret, Oslo Børs',
    sektorer: Object.fromEntries(SEKTORER.map(s => [s[0], s[1]])),
    antall: { saker: saker2.length, personer: new Set(saker2.flatMap(s => s.pers.map(p => p.id))).size, naer: saker2.reduce((a, s) => a + s.nær, 0) },
    saker: saker2,
  };
}
function iso(ms) { const m = /\/Date\((-?\d+)/.exec(String(ms || '')); return m ? new Date(+m[1]).toISOString().slice(0, 10) : null; }
