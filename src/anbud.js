// Åpne anbud og kontrakter som snart går ut. Kilde: TED, samme søke-API som src/kontrakter.js.
// Kunngjøringen av konkurransen sier som regel hvor lenge kontrakten skal vare, mens kunngjøringen av vinneren ofte ikke gjør det.
// De to kobles på prosedyrenummeret, som er likt i begge.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson } from './http.js';
import { sprak, orgnr, rydd, kjoperNavn, tidFelt, datoen, TID, norskeNavn } from './kontrakter.js';
import { lagKalender } from './paavirkning.js';

const DAY = 864e5, VERSJON = 1, FRA = '20231001', TYPER = 'cn-standard cn-social cn-desg';
const FELT = ['publication-number', 'publication-date', 'title-proc', 'buyer-name', 'buyer-identifier', 'deadline-receipt-tender-date-lot', 'framework-agreement-lot', 'estimated-value-proc', 'estimated-value-cur-proc'];
const EKSTRA = ['document-url-lot', 'framework-maximum-value-lot', 'framework-maximum-value-cur-lot', 'estimated-value-lot', 'estimated-value-cur-lot', 'deadline-receipt-request'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tall = v => [].concat(v ?? []).map(Number).filter(x => x >= 1000);

/** Én konkurranse. Bare det siden trenger; kontaktpersoner leses aldri. */
export function konkurranse(n) {
  const id = String(n['publication-number'] || ''); if (!/^\d+-\d{4}$/.test(id)) return null;
  const frister = [].concat(n['deadline-receipt-tender-date-lot'] || [], n['deadline-receipt-request'] || []).map(datoen).filter(Boolean).sort();
  const k = [...new Set(sprak(n['buyer-name']).map(kjoperNavn).filter(Boolean))], kn = [].concat(n['buyer-identifier'] || []).map(orgnr).filter(Boolean);
  // Beløpet tas bare med når alle tallene er i kroner. Anslaget for hele konkurransen går foran summen av delene og rammens tak.
  const nok = k => { const c = [].concat(n[k] || []); return c.length && c.every(x => x === 'NOK'); }, sum = k => tall(n[k]).reduce((a, x) => a + x, 0);
  const v = (nok('estimated-value-cur-proc') && Math.max(0, ...tall(n['estimated-value-proc']))) || (nok('estimated-value-cur-lot') && sum('estimated-value-lot')) || (nok('framework-maximum-value-cur-lot') && sum('framework-maximum-value-lot')) || 0;
  const u = [].concat(n['document-url-lot'] || []).find(x => /^https:\/\/[^\s"'<>]{4,400}$/.test(x));
  const b = Math.round(v); // tall over 30 milliarder er nesten alltid skrivefeil
  return { id, d: datoen(n['publication-date']), t: rydd(sprak(n['title-proc'])[0]).slice(0, 180), k: k[0] || '', kn: kn[0] || '', f: frister.at(-1) || '', b: b >= 1e5 && b <= 3e10 ? b : 0, r: [].concat(n['framework-agreement-lot'] || []).some(y => /^fa-/.test(y)) ? 1 : 0, ...(u ? { u } : {}), ...tidFelt(n) };
}
/** Når kontrakten går ut: { d, b: 1 når datoen er regnet ut, f: antall ganger den kan forlenges }. null når vi ikke vet. */
export function sluttdato(v, c) {
  const e = v.e || (c && !v.m ? c.e : '') || '', m = v.m || c?.m || 0, f = v.fo || c?.fo || 0;
  if (e) return e > v.d ? { d: e, b: 0, f } : null;
  if (!m) return null;
  const s = [v.s, c?.s, v.kd].find(x => x && Math.abs(Date.parse(x) - Date.parse(v.d)) < 400 * DAY) || v.d, x = new Date(s + 'T00:00:00Z');
  x.setUTCMonth(x.getUTCMonth() + m); return { d: x.toISOString().slice(0, 10), b: 1, f };
}
/** Setter sammen det Pro trenger: åpne konkurranser, og sluttdato og varekode for hver kontrakt. */
export function samleAnbud(C, tid, idag = new Date().toISOString().slice(0, 10)) {
  const nyest = new Map(), utenP = [];
  for (const c of C) { if (!c.p) { utenP.push(c); continue; } const o = nyest.get(c.p); if (!o || c.d > o.d || (c.d === o.d && c.id > o.id)) nyest.set(c.p, { ...c, m: c.m || o?.m, e: c.e || o?.e, s: c.s || o?.s, fo: c.fo || o?.fo, c: c.c || o?.c }); }
  const vunnet = new Set(Object.values(tid).map(v => v.p).filter(Boolean)), slutt = {}, cpv = {}, bud = {}; let uten = 0;
  for (const [id, v] of Object.entries(tid)) { const c = v.p ? nyest.get(v.p) : null, s = sluttdato(v, c), k = v.c || c?.c; if (k) cpv[id] = k; if (v.nt) bud[id] = v.nt; if (s) slutt[id] = [s.d, s.b, s.f]; else uten++; }
  const aapne = [...nyest.values(), ...utenP].filter(c => c.f >= idag && !(c.p && vunnet.has(c.p)) && c.t).sort((a, b) => a.f.localeCompare(b.f) || a.id.localeCompare(b.id))
    .map(c => ({ id: c.id, d: c.d, f: c.f, t: c.t, k: c.k, kn: c.kn, c: c.c || '', b: c.b ? Math.round(c.b / 1e3) : 0, m: c.m || 0, fo: c.fo || 0, r: c.r || 0, ...(c.u ? { u: c.u } : {}) }));
  return { aapne, slutt, cpv, bud, uten };
}
/** Fylkene, og EUs kartkoder (NUTS) for dem. Eldre koder kan dekke flere av dagens fylker. */
export const FYLKER = ['Oslo', 'Østfold', 'Akershus', 'Buskerud', 'Innlandet', 'Vestfold', 'Telemark', 'Agder', 'Rogaland', 'Vestland', 'Møre og Romsdal', 'Trøndelag', 'Nordland', 'Troms', 'Finnmark'];
const NUTS = { NO081: [0], NO083: [1], NO084: [2], NO085: [3], NO082: [1, 2, 3], NO020: [4], NO093: [5], NO094: [6], NO091: [5, 6], NO092: [7], NO0A1: [8], NO0A2: [9], NO0A3: [10], NO060: [11], NO071: [12], NO072: [13], NO073: [14], NO074: [13, 14],
  NO011: [0], NO012: [2], NO021: [4], NO022: [4], NO031: [1], NO032: [3], NO033: [5], NO034: [6], NO041: [7], NO042: [7], NO043: [8], NO051: [9], NO052: [9], NO053: [10], NO061: [11], NO062: [11],
  NO02: [4], NO06: [11], NO07: [12, 13, 14], NO08: [0, 1, 2, 3], NO09: [5, 6, 7], NO0A: [8, 9, 10] };
/** Hvor oppdraget skal utføres, som plass i FYLKER. Tomt når det gjelder hele landet eller ikke er oppgitt. Kommuner uten sted får sitt eget fylke. */
export function fylkene(n) {
  const les = (...F) => { const K = F.flatMap(f => [].concat(n[f] || [])).map(String), L = K.filter(k => /^NO.{3}$/.test(k) && NUTS[k]), U = L.length ? L : K.filter(k => NUTS[k]); return [...new Set(U.flatMap(k => NUTS[k]))].sort((a, b) => a - b); };
  const y = les('place-of-performance-subdiv-lot', 'place-of-performance'); if (y.length) return y.length > 9 ? [] : y;
  return sprak(n['buyer-name']).some(k => /kommun|municipal/i.test(k)) ? les('buyer-country-sub') : [];
}
/** Hvor mange prosent prisen teller når tilbudene vurderes. null når kunngjøringen ikke oppgir prosenter som går opp i 100 for hver del. */
export function prisvekt(n) {
  const T = [].concat(n['award-criterion-type-lot'] || []), N = [].concat(n['award-criterion-number-lot'] || []).map(Number); if (!T.length || T.length !== N.length || N.some(x => !(x > 0 && x <= 100))) return null;
  let sum = 0, pris = 0; const P = []; for (let i = 0; i < T.length; i++) { sum += N[i]; if (/^(price|cost)$/.test(T[i])) pris += N[i]; if (sum > 100.01) return null; if (Math.abs(sum - 100) < 0.01) { P.push(pris); sum = pris = 0; } }
  return sum || !P.length || new Set(P).size > 1 ? null : Math.round(P[0]);
}
const MER = ['publication-number', 'buyer-name', 'place-of-performance', 'place-of-performance-subdiv-lot', 'buyer-country-sub', 'award-criterion-type-lot', 'award-criterion-number-lot'];
/** Sted og prisvekt for de kunngjøringene Pro viser. Egen runde med egen cache, så resten står seg om TED ikke vil gi oss disse feltene. */
export async function merOm(ids, { log = () => {}, maks = 6000 } = {}) {
  const file = path.join(config.dataDir, 'anbud-sted-cache.json'); let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { } const r = c?.v === 1 ? c.r : {};
  const L = ids.filter(id => !(id in r)).slice(0, maks); let lest = 0, felt = MER;
  try {
    for (let i = 0; i < L.length; i += 100) {
      const del = L.slice(i, i + 100), hent = () => getJson(config.tedUrl, { method: 'POST', body: { query: `publication-number IN (${del.join(' ')})`, fields: felt, limit: 250, scope: 'ALL', page: 1 } });
      let d; try { d = await hent(); } catch (e) { if (i || felt.length < 4) throw e; log('TED tok ikke imot alle feltene for sted:', e.message); felt = MER.slice(0, 3); d = await hent(); }
      const N = d?.notices || []; if (!i && N[0]) log('sted, eksempel på felt fra TED:', JSON.stringify(Object.fromEntries(MER.slice(2).map(k => [k, N[0][k]]))).slice(0, 500));
      for (const n of N) { const v = prisvekt(n); r[n['publication-number']] = { y: fylkene(n), ...(v == null ? {} : { v }) }; lest++; } if (N.length) for (const id of del) r[id] ||= { y: [] };
      await sleep(config.delayMs * 5);
    }
  } catch (e) { log('ADVARSEL sted og prisvekt fra TED stoppet:', e.message); }
  if (lest) { await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: 1, r })); }
  const ut = { sted: {}, vekt: {} }; for (const id of ids) { if (r[id]?.y.length) ut.sted[id] = r[id].y; if (r[id]?.v != null) ut.vekt[id] = r[id].v; }
  log('sted for', Object.keys(ut.sted).length, 'av', ids.length, 'kunngjøringer, prisvekt for', Object.keys(ut.vekt).length, '– leste', lest, 'nye'); return ut;
}
export async function fetchAnbud({ tid, log = () => {} }) {
  const file = path.join(config.dataDir, 'anbud-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { } if (c?.v !== VERSJON) c = null;
  const r = { ...(c?.r || {}) }; let lest = 0, tot = 0, ferdig = !!c?.full;
  if (!c || Date.now() - c.t > 5 * 36e5) {
    const fra = c?.full ? new Date(Date.now() - 45 * DAY).toISOString().slice(0, 10).replace(/-/g, '') : FRA; let tok = null, felt = [...FELT, ...EKSTRA, ...TID]; ferdig = false;
    try {
      for (let i = 0; i < 120; i++) {
        const hent = () => getJson(config.tedUrl, { method: 'POST', body: { query: `buyer-country=NOR AND notice-type IN (${TYPER}) AND publication-date>=${fra}`, fields: felt, limit: 250, scope: 'ALL', paginationMode: 'ITERATION', ...(tok ? { iterationNextToken: tok } : {}) } });
        let d; try { d = await hent(); } catch (e) { if (i || felt.length <= FELT.length + TID.length) throw e; log('TED tok ikke imot alle feltene for anbud:', e.message); felt = [...FELT.filter(x => !x.startsWith('estimated')), ...TID]; d = await hent(); }
        const L = d?.notices || []; tot = d?.totalNoticeCount ?? tot; lest += L.length;
        if (!i && L[0]) log('anbud, eksempel på felt fra TED:', JSON.stringify(Object.fromEntries([...TID, 'deadline-receipt-tender-date-lot'].map(k => [k, L[0][k]]))).slice(0, 600));
        for (const n of L) { const k = konkurranse(n); if (k) r[k.id] = k; }
        tok = d?.iterationNextToken; if (!tok || !L.length || lest >= tot) { ferdig = true; break; } await sleep(config.delayMs * 5);
      }
      if (!Object.keys(r).length) throw new Error('ingen konkurranser lest');
    } catch (e) { if (!Object.keys(r).length) throw e; log('TED (anbud) stoppet:', e.message); }
    await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), full: c?.full || ferdig, r }));
  }
  const S = samleAnbud(Object.values(r), tid); await norskeNavn(S.aapne, { log }); const n = Object.keys(tid).length, ar = new Date(Date.now() + 365 * DAY).toISOString().slice(0, 10), nu = new Date().toISOString().slice(0, 10);
  log('anbud', Object.keys(r).length, 'konkurranser, leste', lest, 'av', tot + ',', S.aapne.length, 'åpne,', n - S.uten, 'av', n, 'kontrakter har sluttdato,', Object.values(S.slutt).filter(x => x[0] >= nu && x[0] <= ar).length, 'går ut innen ett år,', Object.keys(S.cpv).length, 'har varekode,', Object.keys(S.bud).length, 'har antall tilbud');
  const om2 = new Date(Date.now() + 730 * DAY).toISOString().slice(0, 10), mer = await merOm([...S.aapne.map(a => a.id), ...Object.entries(S.slutt).filter(([, s]) => s[0] >= nu && s[0] <= om2).map(([id]) => id)], { log });
  const { bransjer, grupper, engelsk } = JSON.parse(await fs.readFile(path.join(config.contentDir, 'bransjer.json'), 'utf8'));
  return { hentet: new Date().toISOString(), ...S, ...mer, fylker: FYLKER, bransjer, grupper, engelsk };
}

const slug = s => String(s).toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Hører konkurransen til bransjen? Varekoden avgjør, ellers ordene i tittelen. Samme regel som i app.js. */
export const iBransje = (b, tittel, cpv) => b.cpv.some(k => String(cpv || '').startsWith(k)) || new RegExp(b.ord.split(',').map(o => o.trim()).filter(Boolean).map(o => (o.length > 4 ? '' : '(?<![\\p{L}\\d])') + o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (o.length > 4 ? '' : '(?![\\p{L}\\d])')).join('|'), 'iu').test(tittel);
/** Norsk overskrift, siden titlene i TED er på engelsk: «Vaskeri for Moss kommune». Samme regel som anbTit i app.js. */
export const overskrift = (G, c, k, t) => { const g = c && [5, 4, 3, 2].map(i => G?.[String(c).slice(0, i)]).find(Boolean); return g && k ? `${g} for ${k}` : t; };
/** Én kalender per bransje. Abonnerer du, dukker nye anbud opp i telefonen med fristen som avtale. */
export function anbudKalendere(A) {
  return A.bransjer.map(b => { const L = A.aapne.filter(x => iBransje(b, x.t, x.c)); return { navn: b.navn, fil: `kalender/anbud-${slug(b.navn)}.ics`, n: L.length, ics: lagKalender(L.map(x => ({ uid: `anbud-${x.id}`, d: x.f, tittel: `Tilbudsfrist: ${overskrift(A.grupper, x.c, x.k, x.t)}`, tekst: `${x.t}. ${x.k}. Sjekk klokkeslettet i kunngjøringen.\nhttps://ted.europa.eu/en/notice/-/detail/${x.id}`, url: `https://ted.europa.eu/en/notice/-/detail/${x.id}` })), { navn: `Anbud: ${b.navn}`, hentet: A.hentet }) }; });
}
