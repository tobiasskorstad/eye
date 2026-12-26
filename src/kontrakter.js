// Hvem får de offentlige kontraktene? Kilde: TED (Tenders Electronic Daily), EUs database for offentlige anskaffelser.
// Norske oppdragsgivere må kunngjøre hvem som vant når kontrakten er over EØS-terskelen. Søke-API-et er åpent uten nøkkel,
// og innholdet kan brukes fritt når kilden oppgis (kommisjonens beslutning 2011/833/EU).
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, allowHosts } from './http.js';
import { erSelskap, pent } from './stotte.js';

allowHosts([config.tedUrl]);
const DAY = 864e5, VERSJON = 1, FRA = '20240101', TYPER = 'can-standard can-social can-desg can-tran';
const FELT = ['publication-number', 'publication-date', 'title-proc', 'buyer-name', 'buyer-identifier', 'winner-name', 'winner-identifier', 'result-value-notice', 'result-value-cur-notice', 'total-value', 'total-value-cur', 'contract-conclusion-date', 'framework-agreement-lot'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** Flerspråklige felt: { nor: [...], eng: [...] }. Norsk først. */
const sprak = x => { if (x == null) return []; if (typeof x === 'string') return [x]; if (Array.isArray(x)) return x.flatMap(sprak); for (const k of ['nor', 'nob', 'nno', 'eng']) if (x[k]?.length) return [].concat(x[k]); return [].concat(Object.values(x)[0] || []); };
const orgnr = s => { const m = String(s || '').replace(/[\s.]/g, '').match(/(?:^|\D)(\d{9})(?:\D|$)/); return m ? m[1] : ''; };
const rydd = s => String(s || '').replace(/\s+/g, ' ').trim();
const navnPent = s => { const t = rydd(s); return t.length > 5 && t === t.toUpperCase() ? pent(t) : t; };
const MAKS = 3e10; // større enn dette er nesten alltid feil tall fra oppdragsgiveren

/** Én kunngjøring, slik nettsiden trenger den. null når ingen vinner er oppgitt. */
export function kompakt(n) {
  const id = String(n['publication-number'] || ''); if (!/^\d+-\d{4}$/.test(id)) return null;
  const vn = sprak(n['winner-name']).map(rydd), vi = [].concat(n['winner-identifier'] || []).map(orgnr), par = vn.length === vi.length, V = new Map(); let skjult = 0;
  vn.forEach((navn, i) => { if (!navn) return; const nr = par ? vi[i] : ''; if (!erSelskap(navn)) { skjult++; return; } const k = navn.toLowerCase().replace(/[^\p{L}\d]/gu, ''); if (!V.has(k)) V.set(k, [nr, navnPent(navn)]); });
  // Samme org.nr. med ulik skrivemåte er samme leverandør
  const L = [...new Map([...V.values()].map(x => [x[0] || x[1].toLowerCase(), x])).values()]; if (!L.length) return null;
  const kn = [...new Set(sprak(n['buyer-name']).map(navnPent).filter(Boolean))], kr = [].concat(n['buyer-identifier'] || []).map(orgnr).filter(Boolean);
  const cur = n['result-value-cur-notice'] || [].concat(n['total-value-cur'] || [])[0] || '', b = Math.round(Number([].concat(n['result-value-notice'] ?? n['total-value'] ?? 0)[0]) || 0);
  const dato = s => (/^(\d{4}-\d{2}-\d{2})/.exec([].concat(s || '')[0]) || [])[1] || '', pub = dato(n['publication-date']);
  return { id, d: pub, t: rydd(sprak(n['title-proc'])[0]).slice(0, 180), k: kn[0] || '', kn: kr[0] || '', fk: kn.length > 1 ? kn.length : undefined, v: L, u: skjult || undefined, b: cur === 'NOK' && b >= 1000 && b <= MAKS ? b : 0, r: [].concat(n['framework-agreement-lot'] || []).some(x => /^fa-/.test(x)) ? 1 : undefined };
}
/** Summerer per leverandør og oppdragsgiver. Verdien regnes bare med når kontrakten har én leverandør; ellers vet vi ikke hvem som fikk hva. */
export function summer(rader) {
  const lev = new Map(), kj = new Map(), LI = [], KI = [];
  const nokkel = (nr, navn) => nr || navn.toLowerCase().replace(/[^\p{L}\d]/gu, '');
  const ta = (m, L, nr, navn) => { const k = nokkel(nr, navn); if (!m.has(k)) { m.set(k, L.length); L.push({ nr, navn: new Map(), n: 0, sum: 0, alene: 0, siste: '' }); } const o = L[m.get(k)]; o.navn.set(navn, (o.navn.get(navn) || 0) + 1); return m.get(k); };
  const R = [...rader].sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id)).map(r => {
    const ki = ta(kj, KI, r.kn, r.k || 'Ikke oppgitt'), vi = r.v.map(([nr, navn]) => ta(lev, LI, nr, navn)), alene = r.v.length === 1 && !r.u;
    KI[ki].n++; KI[ki].sum += r.b; for (const i of vi) { const o = LI[i]; o.n++; if (alene) { o.sum += r.b; o.alene++; } if (r.d > o.siste) o.siste = r.d; }
    return [r.id, r.d, r.t, ki, vi, Math.round(r.b / 1e3), r.r || 0, r.u || 0];
  });
  const ut = o => [o.nr, [...o.navn].sort((a, b) => b[1] - a[1])[0][0], o.n, Math.round(o.sum / 1e3), o.alene, o.siste];
  return { n: R.length, fra: R.at(-1)?.[1] || '', lev: LI.map(ut), kjop: KI.map(ut), rader: R };
}

/** Første gang leses alt siden 2024, siden bare det som er nytt eller endret de siste 45 dagene. */
export async function fetchKontrakter({ log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'kontrakter-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { } if (c?.v !== VERSJON) c = null;
  if (c && Date.now() - c.t < 12 * 36e5) return { hentet: new Date(c.t).toISOString(), ...summer(Object.values(c.r)) };
  const fra = c?.full ? new Date(Date.now() - 45 * DAY).toISOString().slice(0, 10).replace(/-/g, '') : FRA, r = { ...(c?.r || {}) }; let tok = null, lest = 0, tot = 0, ferdig = false;
  try {
    for (let i = 0; i < 120; i++) {
      const d = await getJson(config.tedUrl, { method: 'POST', body: { query: `buyer-country=NOR AND notice-type IN (${TYPER}) AND publication-date>=${fra}`, fields: FELT, limit: 250, scope: 'ALL', paginationMode: 'ITERATION', ...(tok ? { iterationNextToken: tok } : {}) } });
      const L = d?.notices || []; tot = d?.totalNoticeCount ?? tot; lest += L.length;
      for (const n of L) { const k = kompakt(n); if (k) r[k.id] = k; }
      tok = d?.iterationNextToken; if (!tok || !L.length || lest >= tot) { ferdig = true; break; } await sleep(config.delayMs * 5);
    }
    if (!Object.keys(r).length) throw new Error('ingen kunngjøringer lest');
  } catch (e) { if (!Object.keys(r).length) throw e; log('TED stoppet:', e.message); }
  await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), full: c?.full || ferdig, r }));
  const S = summer(Object.values(r)); log('kontrakter', S.n, 'kunngjøringer,', S.lev.length, 'leverandører, leste', lest, 'av', tot); return { hentet: new Date().toISOString(), ...S };
}
