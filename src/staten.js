// Statens penger utenom oljefondet:
// - statens direkte eierskap (liste fra Nærings- og fiskeridepartementet, kopiert i content/statens-eierskap.json fordi
//   regjeringen.no stenger for automatiske bygg) med styreleder og daglig leder fra Enhetsregisteret
// - Folketrygdfondet (Statens pensjonsfond Norge): alle aksjeposter fra folketrygdfondet.no
// - Karantenenemndas vedtak (svingdøra), kopiert i content/karantene.json
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, allowHosts } from './http.js';
import { getPersonRoles, normName } from './brreg.js';

const FTF = config.ftfUrl;
allowHosts([FTF]);
const DAY = 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return null; } };

/** Styreleder og daglig leder er offentlige roller i statens selskaper. Andre styremedlemmer (bl.a. ansattevalgte)
 *  tas bare med hvis de er stortingsrepresentanter. Av fødselsdatoen beholdes bare året, til kobling mot Aksjonærregisteret. */
export function leaders(roles, repIdx = new Map()) {
  const out = [], seen = new Set();
  for (const r of roles || []) {
    const navn = `${r.fornavn} ${r.etternavn}`.replace(/\s+/g, ' ').trim(), rep = repIdx.get(`${r.fodselsdato}|${normName(r.etternavn)}`) || null;
    if (!/^(Styrets leder|Daglig leder|Administrerende direktør)/i.test(r.rolle) && !rep) continue;
    const k = navn + '|' + r.rolle; if (seen.has(k)) continue; seen.add(k);
    const fodt = Number(String(r.fodselsdato || '').slice(0, 4)) || 0;
    out.push({ navn, rolle: r.rolle, ...(rep ? { rep } : {}), ...(fodt > 1900 ? { fodt } : {}) });
  }
  return out;
}

export function summarizeFtf(list) {
  return (list || []).filter(x => x?.name).map(x => ({
    navn: x.name, land: x.country || '', sektor: x.sector || '', fond: x.fund || 'SPN',
    eier: x.ownershipPercent != null ? +(x.ownershipPercent * 100).toFixed(2) : null,
    stemmer: x.votingPercent != null ? +(x.votingPercent * 100).toFixed(2) : null,
    verdi: x.marketValue != null ? Math.round(x.marketValue) : null, // mill. kroner
    andel: x.percentOfFund != null ? +(x.percentOfFund * 100).toFixed(2) : null,
  })).sort((a, b) => (b.verdi || 0) - (a.verdi || 0));
}

/** Kobler navn i Karantenenemndas liste til kjente personer (representanter, statsråder, statssekretærer). */
export function matchPeople(vedtak, people) {
  const key = s => normName(s).replace(/\s+/g, ' ');
  const idx = new Map(people.filter(p => p.navn).map(p => [key(p.navn), p]));
  return vedtak.map(v => { const p = idx.get(key(v.navn)); return p ? { ...v, ref: p.ref } : v; });
}

export async function fetchStaten({ warnings = [], repIdx = new Map(), people = [] } = {}) {
  const file = path.join(config.dataDir, 'staten-cache.json');
  const cache = (await readJson(file)) || {}; cache.roller ||= {};
  const eier = await readJson(path.join(config.contentDir, 'statens-eierskap.json'));
  const kar = await readJson(path.join(config.contentDir, 'karantene.json'));
  const now = Date.now();

  // Ledere i statens selskaper (ukentlig)
  let n = 0;
  for (const s of eier?.selskaper || []) {
    const c = cache.roller[s.nr];
    if (c && c.v === 2 && now - c.t < 7 * DAY) continue;
    if (n++ >= 80) break;
    try { cache.roller[s.nr] = { v: 2, t: now, l: leaders(await getPersonRoles(s.nr), repIdx) }; }
    catch (e) { warnings.push(`Roller for ${s.navn} feilet: ${e.message}`); }
    if (config.delayMs) await sleep(config.delayMs);
  }
  // Folketrygdfondet (daglig)
  if (!cache.ftf || now - cache.ftf.t > DAY) {
    try {
      const j = await getJson(`${FTF}/backend-api/portfolio/investments?type=equities`);
      const list = summarizeFtf(j?.data?.equities?.companies);
      if (list.length) cache.ftf = { t: now, dato: j.data.date, list };
    } catch (e) {
      // folketrygdfondet.no stenger for noen automatiske bygg; da brukes kopien i content/ftf-snapshot.json
      const snap = await readJson(path.join(config.contentDir, 'ftf-snapshot.json'));
      if (snap?.companies?.length && (!cache.ftf || cache.ftf.dato < snap.dato || cache.ftf.kopi)) cache.ftf = { t: now - DAY + 6 * 36e5, dato: snap.dato, list: summarizeFtf(snap.companies), kopi: true };
      else warnings.push('Folketrygdfondet feilet: ' + e.message);
    }
  }
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.writeFile(file, JSON.stringify(cache));

  return {
    eierskap: eier ? { ...eier, selskaper: eier.selskaper.map(s => ({ ...s, ledere: cache.roller[s.nr]?.l || [] })) } : null,
    ftf: cache.ftf ? { dato: cache.ftf.dato, url: `${FTF}/folketrygdfondet/portefoljeoversikt/selskaper`, aksjer: cache.ftf.list, ...(cache.ftf.kopi ? { kopi: true } : {}) } : null,
    karantene: kar ? { ...kar, vedtak: matchPeople(kar.vedtak || [], people) } : null,
  };
}
