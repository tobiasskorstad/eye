// Bidrag til de politiske partiene fra partifinansiering.no (Kommunal- og distriktsdepartementet / SSB).
// Partiloven krever at bidrag over en viss grense offentliggjøres med navn på giveren.
//
// Personvern: bidrag fra privatpersoner viser politisk tilhørighet (særlig kategori etter GDPR art. 9). Vi viser derfor
// bare navn på juridiske givere (selskaper, fagforeninger, organisasjoner) og på privatpersoner som har gitt minst
// 100 000 kr til sammen i årene vi viser (besluttet av eieren 24.12.2026). Andre privatpersoner telles og summeres.
// Skillet: partifinansiering.no oppgir full adresse med postnummer for organisasjoner og bare kommune for privatpersoner.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, allowHosts } from './http.js';

const BASE = config.partifinUrl;
allowHosts([BASE]);
const DAY = 864e5, VERSJON = 4; // øk når summeringen endres, så gammel cache leses på nytt

// Partiets kode på partifinansiering.no → partikoden Stortinget bruker
export const PARTIES = { A: 'A', FRP: 'FrP', H: 'H', SV: 'SV', SP: 'Sp', 'RØDT': 'R', MDG: 'MDG', KRF: 'KrF', V: 'V' };

/** Er giveren en organisasjon (adresse med postnummer) eller en privatperson (bare kommune)? */
export const isOrg = x => /\b\d{4}\b/.test(String(x?.address || ''));

/** Privatpersoner med minst så mye til sammen vises med navn. */
export const PRIVAT_GRENSE = 100000;
const ORGORD = /\d|\b(as|asa|sa|da|ans|ba|ks|nuf|sf|kf|iks|ab|ltd|llc|lo|ykf|sv|sp|frp|krf|mdg|nho|lag|laget|valg|boet|for|og|av|the|of|and)\b|forbund|forening|organisasjon|union|aksj|gruppe|parti|høyre|venstre|rødt|sosialist|senterungdom|kommun|fylke|fond\b|stiftelse|legat|norsk|norge|norway|nordisk|landsorg|landslag|landsråd|landbruk|bondelag|klubb|ungdom|holding|invest|eiendom|bank|kapital|capital|group|selskap|samvirke|fagforb|fagforen|arbeider|arbeids|studentlag|avdeling/i;
/** Ser navnet ut som en person? Noen private givere er ført med full adresse, så adressen alene er ikke nok. */
export const erPersonnavn = s => { const n = String(s || '').trim(); return /^\p{L}[\p{L}.'’-]*(?:,?\s+\p{L}[\p{L}.'’-]*){1,4}$/u.test(n) && !ORGORD.test(n); };

const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const key = s => clean(s).toLowerCase().replace(/[.,]/g, '').replace(/\b(as|asa|sa)$/, '').trim();

/** Antall tegn som må endres for å få b av a; stopper når det er flere enn maks. */
function avstand(a, b, maks) {
  if (Math.abs(a.length - b.length) > maks) return maks + 1;
  let forrige = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const rad = [i];
    for (let j = 1; j <= b.length; j++) rad[j] = Math.min(forrige[j] + 1, rad[j - 1] + 1, forrige[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...rad) > maks) return maks + 1;
    forrige = rad;
  }
  return forrige[b.length];
}
/** Samme giver kan være skrevet litt ulikt fra år til år («Aksjins for …» og «Aksjon for …»). Bare lange navn med samme tall slås sammen. */
function slaaSammenVarianter(givere, partier) {
  const tall = s => (s.match(/\d+/g) || []).join(), lange = [...givere.entries()].filter(([k]) => k.length >= 22).sort((a, b) => b[1].n - a[1].n || b[1].sum - a[1].sum);
  for (let i = 0; i < lange.length; i++) for (let j = lange.length - 1; j > i; j--) {
    const [k, g] = lange[i], [k2, g2] = lange[j];
    if (tall(k) !== tall(k2) || avstand(k, k2, 2) > 2) continue;
    g.sum += g2.sum; g.n += g2.n; if (g2.siste > g.siste) g.siste = g2.siste;
    for (const f of ['partier', 'aar']) for (const [x, s] of Object.entries(g2[f])) g[f][x] = (g[f][x] || 0) + s;
    for (const p of Object.values(partier)) if (p.givere[k2]) { p.givere[k] = (p.givere[k] || 0) + p.givere[k2]; delete p.givere[k2]; }
    givere.delete(k2); lange.splice(j, 1);
  }
}

/**
 * Slår sammen rader fra partifinansiering.no til én oversikt per parti og år.
 * rows: [{ parti: 'A', aar: 2025, kilde: 'valgår'|'år', ... rå felt }]
 */
export function summarize(rows) {
  const partier = {}, givere = new Map(), private_ = new Map();
  for (const r of rows) {
    const p = partier[r.parti] ||= { aar: {}, givere: {} };
    const y = p.aar[r.aar] ||= { sum: 0, n: 0, org: 0, orgN: 0, priv: 0, privN: 0, sentral: 0 };
    const sum = Math.round(Number(r.sum) || 0); if (!sum) continue;
    y.sum += sum; y.n++;
    if (/sentral/i.test(r.partyUnit || '')) y.sentral += sum;
    if (isOrg(r) && !erPersonnavn(r.donator)) {
      y.org += sum; y.orgN++;
      const k = key(r.donator); if (!k) continue;
      const g = givere.get(k) || { navn: clean(r.donator), sum: 0, n: 0, partier: {}, aar: {}, siste: '' };
      g.sum += sum; g.n++; g.partier[r.parti] = (g.partier[r.parti] || 0) + sum; g.aar[r.aar] = (g.aar[r.aar] || 0) + sum;
      if ((r.received || '') > g.siste) g.siste = r.received;
      givere.set(k, g);
      p.givere[k] = (p.givere[k] || 0) + sum;
    } else {
      y.priv += sum; y.privN++;
      // Navn og sted sammen, så to personer med samme navn ikke blir én
      const navn = clean(r.donator); if (!navn) continue;
      const k = navn.toLowerCase() + '|' + clean(r.address).toLowerCase(), g = private_.get(k) || { navn, privat: 1, sum: 0, n: 0, partier: {}, aar: {}, siste: '' };
      g.sum += sum; g.n++; g.partier[r.parti] = (g.partier[r.parti] || 0) + sum; g.aar[r.aar] = (g.aar[r.aar] || 0) + sum;
      if ((r.received || '') > g.siste) g.siste = r.received;
      private_.set(k, g);
    }
  }
  slaaSammenVarianter(givere, partier);
  // Samme navn, samme parti og over grensen hver for seg: samme giver ført med ulik adresse
  const store = new Map();
  for (const [k, g] of private_) { if (g.sum < PRIVAT_GRENSE) continue; const o = [...store.values()].find(o => o.navn.toLowerCase() === g.navn.toLowerCase() && Object.keys(g.partier).some(p => o.partier[p])); if (!o) { store.set(k, g); continue; } o.sum += g.sum; o.n += g.n; if (g.siste > o.siste) o.siste = g.siste; for (const f of ['partier', 'aar']) for (const [x, s] of Object.entries(g[f])) o[f][x] = (o[f][x] || 0) + s; }
  for (const [k, g] of store) { givere.set('p|' + k, g); for (const [p, s] of Object.entries(g.partier)) partier[p].givere['p|' + k] = s; }
  // Per parti: de største giverne
  for (const p of Object.values(partier)) {
    p.topp = Object.entries(p.givere).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, sum]) => ({ navn: givere.get(k).navn, sum }));
    delete p.givere;
  }
  const alle = [...givere.values()].sort((a, b) => b.sum - a.sum);
  return { partier, givere: alle.slice(0, 400) };
}

/**
 * Henter bidrag for de siste årene. For hvert år brukes årsoversikten hvis den finnes (komplett),
 * ellers «bidrag i valgår» (fortløpende i valgår). Cache i ett døgn.
 */
export async function fetchPartifin({ years, warnings = [] } = {}) {
  const file = path.join(config.dataDir, 'partifin-cache.json');
  let cache = null; try { cache = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  if (cache && cache.v === VERSJON && Date.now() - cache.t < DAY) return cache.d;
  const now = new Date().getFullYear();
  years ||= [now - 4, now - 3, now - 2, now - 1, now];
  const rows = [], brukt = {};
  for (const y of years) {
    for (const [kilde, side] of [['år', 'arlige-bidrag'], ['valgår', 'bidrag-i-valgar']]) {
      let got = 0;
      for (const [kode, parti] of Object.entries(PARTIES)) {
        const u = `${BASE}/nb/${side}/Json?year=${y}&name=&centralPartyListCode=${encodeURIComponent(kode)}&partyLevelId=-1&countyId=-1&municipalityId=-1`;
        const list = await getJson(u).catch(e => { warnings.push('Partifinansiering: ' + e.message); return null; });
        for (const r of Array.isArray(list) ? list : []) { rows.push({ ...r, parti, aar: y }); got++; }
      }
      if (got) { brukt[y] = kilde; break; } // årsoversikten er komplett; valgårslisten brukes bare når den mangler
    }
  }
  if (!rows.length) { if (cache) return cache.d; throw new Error('fant ingen bidrag'); }
  const d = { ...summarize(rows), aar: Object.keys(brukt).map(Number).sort(), kilder: brukt, url: `${BASE}/`, hentet: new Date().toISOString() };
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), d }));
  return d;
}
