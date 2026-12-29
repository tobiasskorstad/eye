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
  const { bransjer, grupper, engelsk } = JSON.parse(await fs.readFile(path.join(config.contentDir, 'bransjer.json'), 'utf8'));
  return { hentet: new Date().toISOString(), ...S, bransjer, grupper, engelsk };
}

const slug = s => String(s).toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Hører konkurransen til bransjen? Varekoden avgjør, ellers ordene i tittelen. Samme regel som i app.js. */
export const iBransje = (b, tittel, cpv) => b.cpv.some(k => String(cpv || '').startsWith(k)) || new RegExp(b.ord.split(',').map(o => o.trim()).filter(Boolean).map(o => (o.length > 4 ? '' : '(?<![\\p{L}\\d])') + o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (o.length > 4 ? '' : '(?![\\p{L}\\d])')).join('|'), 'iu').test(tittel);
/** Én kalender per bransje. Abonnerer du, dukker nye anbud opp i telefonen med fristen som avtale. */
export function anbudKalendere(A) {
  return A.bransjer.map(b => { const L = A.aapne.filter(x => iBransje(b, x.t, x.c)); return { navn: b.navn, fil: `kalender/anbud-${slug(b.navn)}.ics`, n: L.length, ics: lagKalender(L.map(x => ({ uid: `anbud-${x.id}`, d: x.f, tittel: `Tilbudsfrist: ${x.t}`, tekst: `${x.k}. Sjekk klokkeslettet i kunngjøringen.\nhttps://ted.europa.eu/en/notice/-/detail/${x.id}`, url: `https://ted.europa.eu/en/notice/-/detail/${x.id}` })), { navn: `Anbud: ${b.navn}`, hentet: A.hentet }) }; });
}
