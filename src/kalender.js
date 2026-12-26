// Hvem møter statsrådene? Kilde: departementenes kalender på regjeringen.no, som nettstedet deler som RSS.
// Strømmen har bare de 50 nyeste hendelsene, så hver hendelse tas vare på. Svarer ikke nettstedet, brukes det vi har fra før
// og kopien i content/statsraad-kalender.json. Privatpersoner som møter en statsråd, vises aldri med navn: bare hendelser der
// motparten helt klart er en organisasjon, et selskap eller et offentlig organ, tas med. Resten telles.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getText, allowHosts } from './http.js';
import { decode } from './news.js';
import { isoDateOslo } from './stortinget.js';
import { erOrg } from './paavirkning.js';
import { erSelskap } from './stotte.js';

allowHosts([config.kalenderUrl]);
const MOTE = /^(.*?ministe?ren(?:\s+og\s+.*?ministe?ren)?|statsråden)\s+(?:har\s+(?:eit\s+|et\s+)?(?:digitalt\s+)?møte\s+med|i\s+(?:digitalt\s+)?møte\s+med|møter|møtte|besøker|besøkjer|vitjar|får\s+besøk\s+av|tar\s+imot|tek\s+imot)\s+(.+)$/i;
const NEI = /minister|president|ambassadør|stortinget|elever|studenter|skoleklasse|pårørende|slalåm|toppmøte|premie|pris(en)?$|studien|rapport|utred|utval|nou\b/i;
const OFF = /kommune|fylkes|direktorat|politi|sjukehus|sykehus|helseforetak|universitet|høgskole|skole|museum|teater|sameting|domstol|forsvaret|kirke|\bNav\b|forskingsråd|forskningsråd|festival|\bIL\b|\bNIF\b|\bNRK\b|nettverk|råd\b/i;
/** «Energiministeren møter KS og Fornybar Norge om nettleie» → { hvem, mot: ['KS', 'Fornybar Norge'] }. null når det ikke er et møte vi kan vise. */
export function tolk(tittel) {
  const t = String(tittel || '').replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').trim(), m = MOTE.exec(t); if (!m) return null;
  const rest = m[2].replace(/\s+(om|for å|i forbindelse med|i samband med|på Zoom)\s.*$/i, '').replace(/\s+(i|på)\s+\p{Lu}[\p{Ll}]+$/u, '').replace(/\s+(sitt|sin|sine)\s.*$/i, '');
  if (NEI.test(rest)) return null;
  const hele = [rest], delt = rest.split(/\s*,\s*|\s+og\s+/).filter(Boolean), ok = s => s.length > 1 && s.length < 90 && /^[\p{Lu}\d]/u.test(s) && (erOrg(s) || erSelskap(s) || OFF.test(s));
  const mot = delt.length > 1 && delt.every(ok) ? delt : ok(rest) ? hele : delt.filter(ok); const v = /\s(besøker|besøkjer|vitjar)\s/i.test(t.slice(0, t.length - m[2].length)) ? 1 : 0; // 1 = statsråden var på besøk
  return mot.length ? { hvem: m[1].trim(), mot, ...(v ? { v } : {}) } : null;
}
const nokkel = u => (/id(\d+)/.exec(u || '') || [])[1] || u;
const rad = x => { const k = tolk(x.t); return k ? { d: x.d, u: x.u, ...k } : null; }; // tittelen kan ha navn på privatpersoner og publiseres ikke
/** Hendelsene i strømmen, med norsk dato. */
export function lesStrom(xml) {
  return [...String(xml || '').matchAll(/<item\b[\s\S]*?<\/item>/g)].map(([it]) => {
    const tag = t => decode((it.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || ''), d = new Date(tag('pubDate'));
    return { d: isNaN(d) ? '' : isoDateOslo(d), t: tag('title'), u: tag('link').replace(/\?utm.*$/, '') };
  }).filter(x => x.d && x.t && /^https:\/\/(www\.)?regjeringen\.no\//.test(x.u));
}
export async function fetchKalender({ warnings = [], log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'kalender-cache.json'), les = f => fs.readFile(f, 'utf8').then(JSON.parse).catch(() => null);
  const c = (await les(file)) || { h: {} }, kopi = await les(path.join(config.contentDir, 'statsraad-kalender.json')); let direkte = 0;
  for (const x of kopi?.hendelser || []) c.h[nokkel(x.u)] ||= x;
  try { const xml = await getText(config.kalenderUrl, { retries: 1, accept: 'application/rss+xml,application/xml' }); for (const i of lesStrom(xml)) { c.h[nokkel(i.u)] = i; direkte++; } if (direkte) c.t = Date.now(); }
  catch (e) { warnings.push(`Statsrådenes kalender svarte ikke (${e.message.replace(/ https?:.*/, '')}). Viser det som er lest før.`); }
  await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify(c));
  const alle = Object.values(c.h).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d || '') && /^https:\/\/(www\.)?regjeringen\.no\//.test(x.u || '')).sort((a, b) => b.d.localeCompare(a.d)), vis = alle.map(rad).filter(Boolean);
  log('kalender', direkte, 'fra strømmen,', alle.length, 'hendelser i alt,', vis.length, 'møter med organisasjoner');
  return { hentet: c.t ? new Date(c.t).toISOString() : kopi?.hentet || '', direkte: !!direkte, fra: alle.at(-1)?.d || '', antall: alle.length, moter: vis };
}
