// Noen kilder stenger for automatiske bygg, eller finnes bare som PDF. Da ligger en kopi i content/, og den må
// oppdateres for hånd. Her sjekker vi hvor gammel hver kopi er, så det synes på «Kilder» og i byggeloggen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

const DAY = 864e5;
export const KOPIER = [
  { fil: 'statens-eierskap.json', navn: 'Statens selskaper (regjeringen.no)', dato: d => d.hentet, maks: 180, hvordan: 'Kopier tabellen på «Hva staten eier» på regjeringen.no.' },
  { fil: 'karantene.json', navn: 'Karantenenemndas vedtak (regjeringen.no)', dato: d => d.hentet, maks: 60, hvordan: 'Kopier nye rader fra «Avgjørelser fra Karantenenemnda».' },
  { fil: 'ftf-snapshot.json', navn: 'Folketrygdfondets aksjer (reserve)', dato: d => d.dato, maks: 240, hvordan: 'Ny porteføljeoversikt kommer i februar og august.' },
  { fil: 'medier.json', navn: 'Pressestøtte (Medietilsynet)', dato: d => d.pressestotte?.dato, maks: 380, hvordan: 'Ny fordeling kommer i oktober.' },
  { fil: 'oljefondet.json', navn: 'Bruk av oljepenger (statsbudsjettet)', dato: d => d.dato, maks: 240, hvordan: 'Oppdateres ved revidert budsjett (mai) og nytt budsjett (oktober).' },
  { fil: 'statsbudsjett.json', navn: 'Statsbudsjettet (Stortinget)', dato: d => d.hentet, maks: 330, hvordan: 'Nytt forslag kommer i oktober og nye rammer i desember. Rammene står i finansinnstillingen (Innst. 2 S), kapittel 3.2.' },
  { fil: 'godtgjoring.json', navn: 'Godtgjøring til politikerne', dato: d => d.fra, maks: 400, hvordan: 'Ny sats gjelder fra 1. mai hvert år.' },
  { fil: 'aksjonaerer.json', navn: 'Aksjonærregisteret (Skatteetaten)', dato: d => d.hentet, maks: 400, hvordan: 'Bestill nytt uttrekk for «Alle aksjeselskap» i mai og kjør tools/aksjonaer.js lokalt.' },
  { fil: 'statsraad-kalender.json', navn: 'Statsrådenes møter (reserve)', dato: d => d.hentet, maks: 3650, hvordan: 'Brukes bare når strømmen fra regjeringen.no ikke svarer.' },
  { fil: 'statssek-snapshot.json', navn: 'Statssekretærer (regjeringen.no)', dato: d => d.dato, maks: 90, hvordan: 'Kopier listen over statssekretærer fra regjeringen.no.' },
];

/** Status for hver kopi: { navn, fil, dato, dager, gammel, hvordan }. Legger til en merknad for gamle kopier. */
export async function checkCopies({ warnings = [], now = Date.now(), dir = config.contentDir } = {}) {
  const out = [];
  for (const k of KOPIER) {
    let d = null; try { d = JSON.parse(await fs.readFile(path.join(dir, k.fil), 'utf8')); } catch { continue; }
    const dato = k.dato(d); if (!dato) continue;
    const dager = Math.floor((now - Date.parse(dato)) / DAY), gammel = dager > k.maks;
    if (gammel) warnings.push(`Kopien av ${k.navn} er ${dager} dager gammel (content/${k.fil}). ${k.hvordan}`);
    out.push({ navn: k.navn, fil: k.fil, dato: String(dato).slice(0, 10), dager, gammel, hvordan: k.hvordan });
  }
  return out;
}
