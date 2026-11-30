// Makt i næringslivet: ledelse og styre i børsselskapene (Enhetsregisteret), og Norges største aksjeselskaper
// (minst 250 ansatte, EUs grense for store foretak). Brukes i kartet og til å koble Aksjonærregisteret.
//
// Ansattvalgte styremedlemmer og varamedlemmer tas ikke med: de er ansatte, ikke ledelse eller eiere.
// Av fødselsdatoen beholdes bare året, så Aksjonærregisteret kan kobles til riktig person.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson } from './http.js';
import { getPersonRoles } from './brreg.js';

const DAY = 864e5;
const ROLLER = { DAGL: 'Daglig leder', LEDE: 'Styrets leder', NEST: 'Nestleder', MEDL: 'Styremedlem' };
const ORDER = Object.keys(ROLLER);
const readJson = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return null; } };

/** Ledelsen og styret, uten ansattvalgte og varamedlemmer. Én linje per person og rolle. */
export function ledelse(roles) {
  const out = [], seen = new Set();
  for (const r of roles || []) {
    if (!ROLLER[r.kode] || r.valgtAv === 'AREP') continue;
    const navn = `${r.fornavn || ''} ${r.etternavn || ''}`.replace(/\s+/g, ' ').trim(), fodt = Number(String(r.fodselsdato || '').slice(0, 4)) || 0;
    if (!navn || seen.has(navn + '|' + r.kode)) continue;
    seen.add(navn + '|' + r.kode);
    out.push({ navn, rolle: ROLLER[r.kode], k: r.kode, ...(fodt > 1900 ? { fodt } : {}) });
  }
  return out.sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k)).map(({ k, ...x }) => x);
}

/**
 * Ledelse og styre i børsselskaper med norsk org.nr. Hvert selskap slås opp på nytt etter en uke, høyst `max` per bygg.
 * list: [{ nr, navn }]. Gir { [orgnr]: [{ navn, rolle, fodt }] }.
 */
export async function fetchListedLeaders(list, { max = 80, log = () => { }, warnings = [] } = {}) {
  const file = path.join(config.dataDir, 'naering-cache.json');
  const cache = (await readJson(file)) || {}; cache.roller ||= {};
  const now = Date.now(); let n = 0, feil = 0;
  for (const s of list) {
    const c = cache.roller[s.nr];
    if (c && c.v === 1 && now - c.t < 7 * DAY) continue;
    if (n++ >= max) break;
    try { cache.roller[s.nr] = { v: 1, t: now, l: ledelse(await getPersonRoles(s.nr)) }; } catch { feil++; }
  }
  if (feil) warnings.push(`Ledelse i ${feil} børsselskaper kunne ikke hentes`);
  await fs.writeFile(file, JSON.stringify(cache));
  const out = {}; for (const s of list) if (cache.roller[s.nr]?.l?.length) out[s.nr] = cache.roller[s.nr].l;
  log('ledelse i børsselskaper', Object.keys(out).length, 'selskaper,', Object.values(out).reduce((a, l) => a + l.length, 0), 'personer');
  return out;
}

/** Aksjeselskaper med minst 250 ansatte (Enhetsregisteret), hentet på nytt hver uke. */
export async function fetchLargeCompanies({ log = () => { }, warnings = [] } = {}) {
  const file = path.join(config.dataDir, 'naering-cache.json');
  const cache = (await readJson(file)) || {}; const now = Date.now();
  if (cache.store?.l?.length && now - cache.store.t < 7 * DAY) return cache.store.l;
  const l = [];
  try {
    for (let p = 0; p < 20; p++) {
      const d = await getJson(`${config.brregApi}/enheter?fraAntallAnsatte=250&organisasjonsform=AS,ASA&size=500&page=${p}`);
      for (const e of d?._embedded?.enheter || []) if (/^\d{9}$/.test(e.organisasjonsnummer || '')) l.push({ nr: e.organisasjonsnummer, navn: e.navn, ans: e.antallAnsatte || 0 });
      if (p + 1 >= (d?.page?.totalPages || 0)) break;
    }
  } catch (e) { warnings.push('Store selskaper feilet: ' + e.message); }
  if (l.length) { cache.store = { t: now, l }; await fs.writeFile(file, JSON.stringify(cache)); }
  log('selskaper med minst 250 ansatte', (l.length ? l : cache.store?.l || []).length);
  return l.length ? l : cache.store?.l || [];
}
