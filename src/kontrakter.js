// Hvem får de offentlige kontraktene? Kilde: TED (Tenders Electronic Daily), EUs database for offentlige anskaffelser.
// Norske oppdragsgivere må kunngjøre hvem som vant når kontrakten er over EØS-terskelen. Søke-API-et er åpent uten nøkkel,
// og innholdet kan brukes fritt når kilden oppgis (kommisjonens beslutning 2011/833/EU).
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, allowHosts } from './http.js';
import { erSelskap, pent } from './stotte.js';
import { decode } from './news.js';
import { FORNAVN } from './paavirkning.js';
import { getEnhet } from './brreg.js';

allowHosts([config.tedUrl]);
const DAY = 864e5, VERSJON = 3, FRA = '20240101', TYPER = 'can-standard can-social can-desg can-tran';
const FELT = ['publication-number', 'publication-date', 'title-proc', 'buyer-name', 'buyer-identifier', 'winner-name', 'winner-identifier', 'result-value-notice', 'result-value-cur-notice', 'total-value', 'total-value-cur', 'contract-conclusion-date', 'framework-agreement-lot'];
/** Andre beløp i samme kunngjøring: rammens tak, anslaget og tilbudene. De brukes til å avsløre tall med for mange nuller. */
const KONTROLL = ['BT-271-Procedure', 'BT-271-Lot', 'estimated-value-proc', 'estimated-value-lot', 'tender-value'];
/** Hva som kjøpes, hvor lenge avtalen varer, og nummeret som kobler vinneren til konkurransen (se src/anbud.js). */
export const TID = ['classification-cpv', 'procedure-identifier', 'contract-duration-start-date-lot', 'contract-duration-end-date-lot', 'duration-period-value-lot', 'duration-period-unit-lot', 'renewal-maximum-lot'];
/** Hvor mange tilbud oppdragsgiveren fikk. */
const TILBUD = ['received-submissions-type-code', 'received-submissions-type-val'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** Flerspråklige felt: { nor: [...], eng: [...] }. Norsk først. */
export const sprak = x => { if (x == null) return []; if (typeof x === 'string') return [x]; if (Array.isArray(x)) return x.flatMap(sprak); for (const k of ['nor', 'nob', 'nno', 'eng']) if (x[k]?.length) return [].concat(x[k]); return [].concat(Object.values(x)[0] || []); };
/** Norsk organisasjonsnummer med riktig kontrollsiffer, ellers ''. Utenlandske registernumre kan også ha ni siffer. */
export const orgnr = s => {
  const nr = (String(s || '').replace(/[\s.]/g, '').match(/(?:^|\D)([89]\d{8})(?:\D|$)/) || [])[1]; if (!nr) return '';
  const r = 11 - [3, 2, 7, 6, 5, 4, 3, 2].reduce((a, v, i) => a + v * +nr[i], 0) % 11; return (r === 11 ? 0 : r) === +nr[8] ? nr : '';
};
export const rydd = s => decode(decode(String(s || ''))).replace(/\s+/g, ' ').trim();
const FORM = 'AS|ASA|A\\/S|SA|SF|HF|RHF|KF|IKS|NUF|DA|ANS';
/** «Atea AS (Hovedenhet)», «NCC Norge AS (Building)» og «X AS avd. Oslo» er samme selskap som «Atea AS», «NCC Norge AS» og «X AS». Kontaktpersoner etter «v/» fjernes. */
export const levNavn = s => {
  const t = rydd(s).replace(/\s*[([]?\s*hovedenhet(en)?\s*[)\]]?\s*$/i, '');
  const m = new RegExp(`^(.+?\\s(?:${FORM}))(?:\\s*\\(.*\\)|[\\s,–-]+(?:avd|avdeling|filial|hovedkontor|region|distrikt|att|att:)(?![\\p{L}]).*|[\\s,–-]+v\\s?[/.].*)$`, 'iu').exec(t);
  return (m ? m[1] : t).replace(/\s(as|asa)$/i, x => x.toUpperCase());
};
/** «Oslo kommune v/ Velferdsetaten» beholdes, men en kontaktperson etter «v/» fjernes. */
export const kjoperNavn = s => { const t = rydd(s), m = /^(.*?)[\s,]+(?:v\s?\/|att\.?:?)\s*(\p{L}+)/iu.exec(t); return m && FORNAVN.has(m[2].toLowerCase()) ? m[1] : t; };
/** Samme navn med ulik skrivemåte får samme nøkkel. Selskaper i Norge kan ikke ha helt like navn. */
const nokkel = s => s.toLowerCase().replace(/[éèê]/g, 'e').replace(/ü/g, 'u').replace(/[^\p{L}\d]/gu, '');
const pentNavn = t => t.length > 5 && t === t.toUpperCase() ? pent(t) : t;
/** Navnet på en oppdragsgiver: ikke bare store bokstaver, og «og», «for» og «i» med liten bokstav inni navnet. */
export const kjopVis = t => pentNavn(rydd(t)).replace(/([\s-])(Og|For|Av|I|Med|Til)(?=\s)/g, (m, a, o) => a + o.toLowerCase()).replace(/ (Fylkeskommune|Kommune)(?![\p{L}])/gu, m => m.toLowerCase());
const MAKS = 3e10; // større enn dette er nesten alltid feil tall fra oppdragsgiveren
const tall = v => [].concat(v ?? []).map(Number).filter(x => x >= 1000), sum = L => L.reduce((a, x) => a + x, 0);
/** Er beløpet troverdig? Et tall som er fem ganger høyere enn alle andre beløp i samme kunngjøring, er nesten alltid en skrivefeil.
 *  Milliardbeløp uten noe annet tall å sammenligne med, regnes også som usikre. */
export function usikkert(b, n) {
  if (!b) return false;
  const R = [Math.max(0, ...tall(n['BT-271-Procedure'])), sum(tall(n['BT-271-Lot'])), Math.max(0, ...tall(n['estimated-value-proc'])), sum(tall(n['estimated-value-lot'])), sum(tall(n['tender-value']))].filter(x => x > 0);
  return R.length ? b > 5 * Math.max(...R) || b * 200 < Math.min(...R) : b >= 1e9;
}

export const datoen = s => (/^(\d{4}-\d{2}-\d{2})/.exec([].concat(s || '')[0]) || [])[1] || '';
/** Varigheten i måneder. Har kontrakten flere deler, gjelder den lengste. Mer enn 40 år er en skrivefeil. */
export function varighet(v, u) {
  const V = [].concat(v ?? []), U = [].concat(u ?? []), PER = { DAY: 1 / 30.44, WEEK: 7 / 30.44, MONTH: 1, YEAR: 12 };
  const M = V.map((x, i) => { const o = x && typeof x === 'object' ? x : { value: x, unit: U[i] ?? U[0] }; return Number(o.value) * (PER[String(o.unit || 'MONTH').toUpperCase()] || 0); }).filter(x => x > 0.5 && x <= 480);
  return M.length ? Math.max(1, Math.round(Math.max(...M))) : 0;
}
/** Varekoden som går igjen oftest, med åtte sifre. */
export const cpvKode = v => { const m = new Map(); for (const x of [].concat(v ?? [])) { const k = String(x).match(/^\d{8}/)?.[0]; if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
/** Antall tilbud, i snitt per del av kontrakten. Koden «tenders» er alle tilbud; de andre kodene teller bare noen av dem. 0 når vi ikke vet. */
export function antallTilbud(kode, verdi) {
  const K = [].concat(kode ?? []), V = [].concat(verdi ?? []).map(Number); if (!K.length || K.length !== V.length) return 0;
  const T = V.filter((v, i) => K[i] === 'tenders' && v > 0 && v < 500); return T.length ? Math.round(10 * T.reduce((a, x) => a + x, 0) / T.length) / 10 : 0;
}
/** Feltene i TID på kort form: c varekode, p prosedyre, s start, e slutt, m måneder, fo mulige forlengelser. Tomme felt utelates. */
export function tidFelt(n) {
  const ok = d => d >= '2015' && d < '2066', D = k => [].concat(n[k] || []).map(datoen).filter(ok).sort(), fo = Math.max(0, ...[].concat(n['renewal-maximum-lot'] ?? []).map(Number).filter(x => x > 0 && x < 20));
  const x = { c: cpvKode(n['classification-cpv']), p: String([].concat(n['procedure-identifier'] || '')[0] || ''), s: D('contract-duration-start-date-lot')[0], e: D('contract-duration-end-date-lot').at(-1), m: varighet(n['duration-period-value-lot'], n['duration-period-unit-lot']), fo };
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v));
}

/** Én kunngjøring, slik nettsiden trenger den. null når ingen vinner er oppgitt. */
export function kompakt(n) {
  const id = String(n['publication-number'] || ''); if (!/^\d+-\d{4}$/.test(id)) return null;
  const vn = sprak(n['winner-name']).map(levNavn), vi = [].concat(n['winner-identifier'] || []).map(orgnr), par = vn.length === vi.length, V = new Map(); let skjult = 0;
  vn.forEach((navn, i) => { if (!navn) return; const nr = par ? vi[i] : ''; if (!erSelskap(navn)) { skjult++; return; } const k = nokkel(navn), x = V.get(k); if (!x) V.set(k, [nr, navn]); else if (!x[0]) x[0] = nr; });
  const L = [...V.values()]; if (!L.length) return null;
  const kn = [...new Set(sprak(n['buyer-name']).map(kjoperNavn).filter(Boolean))], kr = [].concat(n['buyer-identifier'] || []).map(orgnr).filter(Boolean);
  const cur = n['result-value-cur-notice'] || [].concat(n['total-value-cur'] || [])[0] || '', b = Math.round(Number([].concat(n['result-value-notice'] ?? n['total-value'] ?? 0)[0]) || 0);
  const pub = datoen(n['publication-date']), B = cur === 'NOK' && b >= 1000 ? b : 0, x = B > MAKS || usikkert(B, n);
  return { id, d: pub, t: rydd(sprak(n['title-proc'])[0]).slice(0, 180), k: kn[0] || '', kn: kr[0] || '', v: L, u: skjult || undefined, b: x ? 0 : B, x: x ? 1 : undefined, r: [].concat(n['framework-agreement-lot'] || []).some(y => /^fa-/.test(y)) ? 1 : undefined, ...tidFelt(n), nt: antallTilbud(n['received-submissions-type-code'], n['received-submissions-type-val']) || undefined, kd: datoen([].concat(n['contract-conclusion-date'] || []).sort().at(-1)) || undefined };
}
/** Samler skrivemåter til én virksomhet. Navnet avgjør; org.nr. slår bare sammen navn som begynner likt, siden numre ofte er ført feil. */
export function samle(par, kjent = new Map()) {
  const N = new Map();
  for (const [nr, navn] of par) { const k = nokkel(navn); if (!N.has(k)) N.set(k, { k, n: 0, nr: new Map(), navn: new Map(), start: nokkel(navn.split(' ')[0]) }); const o = N.get(k); o.n++; o.navn.set(navn, (o.navn.get(navn) || 0) + 1); if (nr) o.nr.set(nr, (o.nr.get(nr) || 0) + 1); }
  const eier = new Map();
  for (const o of N.values()) { const vekt = ([nr, n]) => n * (kjent.has(nr) ? 3 : 1); o.valgt = [...o.nr].sort((a, b) => vekt(b) - vekt(a) || a[0].localeCompare(b[0]))[0]?.[0] || ''; if (o.valgt) { if (!eier.has(o.valgt)) eier.set(o.valgt, []); eier.get(o.valgt).push(o); } }
  const til = new Map([...N.keys()].map(k => [k, k]));
  for (const L of eier.values()) { L.sort((a, b) => b.nr.get(b.valgt) - a.nr.get(a.valgt) || a.k.localeCompare(b.k)); for (const o of L.slice(1)) if (o.start === L[0].start) til.set(o.k, L[0].k); else o.valgt = ''; }
  const visning = o => { const L = [...o.navn].map(([t, n]) => [pentNavn(rydd(t)), n, t === t.toUpperCase() && t.length > 5]).sort((a, b) => a[2] - b[2] || b[1] - a[1]); return L[0][0]; };
  return navn => { const o = N.get(til.get(nokkel(navn))); return { k: o.k, nr: o.valgt, navn: (o.vis ||= visning(o)) }; };
}
/** Summerer per leverandør og oppdragsgiver. Verdien regnes bare med når kontrakten har én leverandør; ellers vet vi ikke hvem som fikk hva. */
export function summer(rader, kjent = new Map()) {
  const lev = new Map(), kj = new Map(), LI = [], KI = [], hvemL = samle(rader.flatMap(r => r.v), kjent), hvemK = samle(rader.map(r => [r.kn, r.k || 'Ikke oppgitt']), kjent);
  const ta = (m, L, o) => { if (!m.has(o.k)) { m.set(o.k, L.length); L.push({ nr: o.nr, navn: o.navn, n: 0, sum: 0, alene: 0, siste: '' }); } return m.get(o.k); };
  const R = [...rader].sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id)).map(r => {
    const ki = ta(kj, KI, hvemK(r.k || 'Ikke oppgitt')), vi = [...new Set(r.v.map(([, navn]) => ta(lev, LI, hvemL(navn))))], alene = vi.length === 1 && !r.u;
    KI[ki].n++; KI[ki].sum += r.b; for (const i of vi) { const o = LI[i]; o.n++; if (alene) { o.sum += r.b; o.alene++; } if (r.d > o.siste) o.siste = r.d; }
    return [r.id, r.d, r.t, ki, vi, Math.round(r.b / 1e3), r.r || 0, r.u || 0, ...(r.x ? [1] : [])];
  });
  const ut = o => [o.nr, o.navn, o.n, Math.round(o.sum / 1e3), o.alene, o.siste];
  return { n: R.length, fra: R.at(-1)?.[1] || '', lev: LI.map(ut), kjop: KI.map(ut), rader: R };
}

const ENGELSK = /\b(the|norwegian|norway|municipality|county|university|college|hospital|authority|agency|services?|directorate|administration|police|trust|health|railway|council|department|office|institute|national|museum of)\b/i;
/** TED viser mange norske oppdragsgivere med engelsk navn. Navnet hentes fra Enhetsregisteret på organisasjonsnummeret, og huskes. Endrer radene (k = navn, kn = org.nr.). */
export async function norskeNavn(R, { log = () => {}, maks = 400 } = {}) {
  const file = path.join(config.dataDir, 'kjopernavn-cache.json'); let c = {}; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  const mangler = [...new Set(R.filter(r => r.kn && ENGELSK.test(r.k) && !(r.kn in c)).map(r => r.kn))].slice(0, maks); let nye = 0;
  for (const nr of mangler) { try { const e = await getEnhet(nr); c[nr] = e?.navn ? pentNavn(rydd(e.navn)) : ''; nye++; } catch { } }
  if (nye) { await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify(c)); }
  let n = 0; for (const r of R) { if (r.kn && c[r.kn] && ENGELSK.test(r.k)) { r.k = c[r.kn]; n++; } if (r.k) r.k = kjopVis(r.k); }
  if (R.length) log('norske navn på oppdragsgivere:', n, 'rader,', nye, 'nye oppslag'); return R;
}
/** Det src/anbud.js trenger for hver kontrakt. */
const tidAv = R => Object.fromEntries(R.map(r => [r.id, { d: r.d, c: r.c, p: r.p, s: r.s, e: r.e, m: r.m, fo: r.fo, kd: r.kd, nt: r.nt }]));
/** Første gang leses alt siden 2024, siden bare det som er nytt eller endret de siste 45 dagene. */
export async function fetchKontrakter({ kjent = new Map(), log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'kontrakter-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { } if (c?.v !== VERSJON) c = null;
  if (c && Date.now() - c.t < 12 * 36e5) return { hentet: new Date(c.t).toISOString(), ...summer(await norskeNavn(Object.values(c.r), { log }), kjent), tid: tidAv(Object.values(c.r)) };
  const fra = c?.full ? new Date(Date.now() - 45 * DAY).toISOString().slice(0, 10).replace(/-/g, '') : FRA, r = { ...(c?.r || {}) }; let tok = null, lest = 0, tot = 0, ferdig = false, felt = [...FELT, ...KONTROLL, ...TID, ...TILBUD];
  try {
    for (let i = 0; i < 120; i++) {
      const hent = () => getJson(config.tedUrl, { method: 'POST', body: { query: `buyer-country=NOR AND notice-type IN (${TYPER}) AND publication-date>=${fra}`, fields: felt, limit: 250, scope: 'ALL', paginationMode: 'ITERATION', ...(tok ? { iterationNextToken: tok } : {}) } });
      let d; for (;;) { try { d = await hent(); break; } catch (e) { if (i || felt.length === FELT.length) throw e; log('TED tok ikke imot alle feltene:', e.message); felt = felt.length > FELT.length + KONTROLL.length ? [...FELT, ...KONTROLL] : FELT; } }
      const L = d?.notices || []; tot = d?.totalNoticeCount ?? tot; lest += L.length;
      for (const n of L) { const k = kompakt(n); if (k) r[k.id] = k; }
      tok = d?.iterationNextToken; if (!tok || !L.length || lest >= tot) { ferdig = true; break; } await sleep(config.delayMs * 5);
    }
    if (!Object.keys(r).length) throw new Error('ingen kunngjøringer lest');
  } catch (e) { if (!Object.keys(r).length) throw e; log('TED stoppet:', e.message); }
  await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), full: c?.full || ferdig, r }));
  const S = summer(await norskeNavn(Object.values(r), { log }), kjent); log('kontrakter', S.n, 'kunngjøringer,', S.lev.length, 'leverandører, leste', lest, 'av', tot + ',', S.rader.filter(x => x[8]).length, 'usikre beløp'); return { hentet: new Date().toISOString(), ...S, tid: tidAv(Object.values(r)) };
}
