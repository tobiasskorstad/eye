// Hvem eier mediene: de store mediekonsernene (content/medier.json, med kilder), avisene og eierne deres fra
// Wikidata (CC0), og den statlige pressestøtten (produksjonstilskudd fra Medietilsynet, kopiert i content/medier.json).
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, allowHosts } from './http.js';

const WIKIDATA = config.wikidataUrl;
allowHosts([WIKIDATA]);
const WEEK = 7 * 864e5;
const readJson = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return null; } };

/** Wikidata-svar → [{ navn, eier, url }] for norske aviser som ikke er nedlagt. Eier = P127, ellers utgiver P123. */
export function parseNewspapers(j) {
  const by = new Map();
  for (const b of j?.results?.bindings || []) {
    const id = b.m?.value; const navn = b.mLabel?.value; if (!id || !navn || /^Q\d+$/.test(navn)) continue;
    const x = by.get(id) || { navn, eier: [], url: null, wd: id.split('/').pop() };
    for (const k of ['ownerLabel', 'pubLabel']) { const v = b[k]?.value; if (v && !/^Q\d+$/.test(v) && !x.eier.includes(v)) x.eier.push(v); }
    if (b.web?.value && /^https?:\/\//.test(b.web.value)) x.url ||= b.web.value;
    by.set(id, x);
  }
  return [...by.values()].sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
}

export async function fetchMedier({ warnings = [] } = {}) {
  const base = await readJson(path.join(config.contentDir, 'medier.json'));
  const file = path.join(config.dataDir, 'medier-cache.json');
  const cache = (await readJson(file)) || {};
  if (!cache.t || Date.now() - cache.t > WEEK) {
    const q = `SELECT ?m ?mLabel ?ownerLabel ?pubLabel ?web WHERE {
      ?m wdt:P31 wd:Q11032 ; wdt:P17 wd:Q20 . FILTER NOT EXISTS { ?m wdt:P576 [] }
      OPTIONAL { ?m wdt:P127 ?owner } OPTIONAL { ?m wdt:P123 ?pub } OPTIONAL { ?m wdt:P856 ?web }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "nb,nn,en". } }`;
    try {
      const list = parseNewspapers(await getJson(`${WIKIDATA}?format=json&query=${encodeURIComponent(q)}`, { accept: 'application/sparql-results+json' }));
      if (list.length) Object.assign(cache, { t: Date.now(), aviser: list });
      await fs.mkdir(config.dataDir, { recursive: true });
      await fs.writeFile(file, JSON.stringify(cache));
    } catch (e) { warnings.push('Aviser fra Wikidata feilet: ' + e.message); }
  }
  if (!base && !cache.aviser) return null;
  return { ...(base || {}), aviser: cache.aviser || [] };
}
