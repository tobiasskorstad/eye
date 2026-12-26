// Høringer i Stortingets komiteer: hvilke organisasjoner som møtte for å påvirke en sak.
// Bare organisasjoner vises; navn på personer i høringsprogrammet tas ikke med.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson } from './http.js';
import { parseMsDate, isoDateOslo } from './stortinget.js';

const api = p => `${config.stortingetApi}/${p}${p.includes('?') ? '&' : '?'}format=json`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Ord som viser at noe er en organisasjon og ikke en person
const ORG = /\b(AS|ASA|SA|BA)\b|forbund|forening|organisasjon|\blag\b|lag\b|råd\b|rådet|selskap|kommune|universitet|høgskole|institutt|senter|norge|norsk|norges|nasjonal|industri|sjømat|energi|landsforening|union|akademi|nettverk|aksjon|kirke|parti|ungdom|stiftelse|fond|bank|direktorat|tilsyn|samfunn|komit|sammenslutning|allianse|klynge|bedrift|arbeidsgiver|\bnho\b|\blo\b|\bks\b|\bvirke\b|spekter|unio|akademikerne|ys\b/i;
const caps = s => { const l = s.replace(/[^A-Za-zÆØÅæøåÉé]/g, ''); return l.length >= 2 && l.replace(/[^A-ZÆØÅÉ]/g, '').length / l.length >= 0.7; };
/** «NÆRINGSLIVETS HOVEDORGANISASJON (NHO)» → «Næringslivets hovedorganisasjon (NHO)». Forkortelser beholdes. */
export function orgName(s) {
  const t = String(s).trim().replace(/\s+/g, ' ');
  const out = t.split(/(\([^)]*\))/).map(part => part.startsWith('(') ? part : part.split(' ').map(w => (w.replace(/[^A-ZÆØÅ]/g, '').length <= 3 && w === w.toUpperCase() && /[A-ZÆØÅ]/.test(w) && w.length <= 4 ? w : w.toLowerCase())).join(' ')).join('');
  const fixed = out.replace(/(^|[\s-])(norge|norges|oslo|bergen|stavanger|trondheim|tromsø|nordland|troms|finnmark|vestland|agder|rogaland|trøndelag|innlandet|akershus|østfold|buskerud|vestfold|telemark|møre|romsdal|europa|sápmi|equinor|statkraft|telenor|hydro|yara|mowi|aker|orkla)(?=$|[\s,.-])/g, (m, a, w) => a + w.charAt(0).toUpperCase() + w.slice(1));
  return fixed.charAt(0).toUpperCase() + fixed.slice(1);
}
/** Organisasjonene i et høringsprogram. Elementer som ser ut som personnavn uten organisasjon hoppes over. */
export function programOrgs(d) {
  const orgs = [];
  for (const dag of d?.horingsprogram_liste || []) for (const e of dag.horingsprogram_element_liste || []) {
    const first = String(e.tekst || '').split(';')[0].trim();
    if (!first || !caps(first) || /^\d|høring med|instanser|pause/i.test(first)) continue;
    const words = first.split(/\s+/).length;
    if (!ORG.test(first) && !/\(/.test(first) && words >= 2 && words <= 3) continue; // kan være en privatperson
    const n = orgName(first); if (!orgs.includes(n)) orgs.push(n);
  }
  return orgs;
}
/** Høringene for gitte saker: { sakId: [{ id, dato, komite, orgs }] }. Programmene caches (de endres ikke etter høringen). */
export async function fetchHearings(sessions, sakIds, { max = 40, warnings = [], liste = null } = {}) {
  const want = new Set(sakIds.map(String)), cacheFile = path.join(config.dataDir, 'horinger-cache.json');
  let cache = {}; try { cache = JSON.parse(await fs.readFile(cacheFile, 'utf8')); } catch { }
  const list = [];
  const alle = liste ? [liste] : [];
  if (!liste) for (const s of sessions) { alle.push((await getJson(api(`horinger?sesjonid=${encodeURIComponent(s)}`)).catch(() => null))?.horinger_liste || []); await sleep(config.stortingetDelayMs); }
  for (const h of alle.flat()) for (const x of h.horing_sak_info_liste || []) if (want.has(String(x.sak_id))) list.push({ h, sak: x.sak_id });
  if (!list.length && sessions.length) warnings.push('Høringer: fant ingen høringer for sakene i radaren');
  const out = {}, seen = new Set(); let fetched = 0;
  for (const { h, sak } of list) {
    if (seen.has(`${h.id}:${sak}`)) continue; seen.add(`${h.id}:${sak}`); // samme høring kan komme i flere sesjoner
    if (h.skriftlig) continue; // skriftlige høringer har ikke program (innspillene vurderes senere)
    let orgs = cache[h.id];
    if (!orgs && fetched < max && /avholdt/i.test(h.horing_status || '')) {
      const p = await getJson(api(`horingsprogram?horingid=${h.id}`)).catch(() => null); fetched++;
      if (p) { orgs = programOrgs(p); cache[h.id] = orgs; }
      await sleep(config.stortingetDelayMs);
    }
    if (!orgs?.length) continue;
    (out[sak] ||= []).push({ id: h.id, dato: isoDateOslo(parseMsDate(h.start_dato)), komite: h.komite?.navn, orgs });
  }
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.writeFile(cacheFile, JSON.stringify(cache));
  return out;
}
