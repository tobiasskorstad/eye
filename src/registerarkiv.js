// Aksjehandler fra tidligere stortingsperioder. Interesseregisteret starter på nytt hver periode, så handler
// fra forrige periode finnes bare i Stortingets arkiverte PDF-er. Det siste registeret i en periode inneholder
// alle handler meldt i den perioden (kravet gjelder fra 1. mars 2024). Hver PDF leses én gang og lagres i
// data/register-arkiv-cache.json, siden arkivet ikke endres.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getBuffer } from './http.js';
import { pdfToText, parseRegisterSections, parseTrades, matchPerson, norm } from './register.js';

const V = 1;
const ROLLE = { rep: 'Tidligere stortingsrepresentant', vara: 'Tidligere vararepresentant', regjering: 'Tidligere regjeringsmedlem' };
const PARTI = { Ap: 'A', Frp: 'FrP', Høyre: 'H' };
const key = t => [t.rep || t.pep || t.tid, t.d, t.k, String(t.sel).toLowerCase(), t.ant].join('|');

/** Personer med handler i ett arkivert register (uten fødselsdato eller annet enn navn, parti og fylke). */
export function personsWithTrades(entries) {
  return entries.map(e => ({ fornavn: e.fornavn, etternavn: e.etternavn, parti: PARTI[e.parti] || e.parti, fylke: e.fylke || '', seksjon: e.seksjon || 'rep', trades: parseTrades(e) }))
    .filter(p => p.trades.length);
}

/** Kobler personene i et gammelt register til dagens representanter og statsråder; resten blir «tidligere». */
export function mapArchive(persons, reg, reps, govs, current = []) {
  const seen = new Set(current.map(key)), trades = [], tidligere = new Map();
  for (const p of persons) {
    const full = norm(`${p.fornavn} ${p.etternavn}`);
    const rep = reps.find(r => matchPerson([p], r));
    const gov = !rep && govs.find(g => norm(g.navn) === full);
    let ref;
    if (rep) ref = { rep: rep.id };
    else if (gov) ref = { pep: gov.id };
    else {
      const id = 'tidl-' + full.replace(/ /g, '-');
      if (!tidligere.has(id)) tidligere.set(id, { id, navn: `${p.fornavn} ${p.etternavn}`, parti: p.parti, fylke: p.fylke, rolle: ROLLE[p.seksjon] || ROLLE.rep, periode: reg.periode });
      ref = { tid: id };
    }
    for (const t of p.trades) {
      const x = { ...ref, ...t, reg: reg.dato, arkiv: 1 };
      if (seen.has(key(x))) continue;
      seen.add(key(x)); trades.push(x);
    }
  }
  return { trades, tidligere: [...tidligere.values()] };
}

/** Leser alle arkiverte registre (fra lagret kopi når den finnes) og returnerer handlene. */
export async function archiveTrades({ reps, govs, current, list = config.registerArkiv, log = () => { } }) {
  const file = path.join(config.dataDir, 'register-arkiv-cache.json');
  let cache = {}; try { cache = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  const warnings = [], trades = [], tidligere = [];
  let changed = false;
  for (const reg of list || []) {
    let persons = cache[reg.url]?.v === V ? cache[reg.url].persons : null;
    if (!persons) {
      try {
        log('leser arkivert register', reg.dato);
        const bytes = await getBuffer(reg.url);
        if (!bytes) throw new Error('fant ikke PDF-en');
        const entries = parseRegisterSections(await pdfToText(bytes));
        if (entries.length < 100) throw new Error(`bare ${entries.length} personer`);
        persons = personsWithTrades(entries);
        cache[reg.url] = { v: V, hentet: new Date().toISOString(), persons };
        changed = true;
      } catch (e) { warnings.push(`Registeret fra ${reg.dato} kunne ikke leses (${e.message}) – handler fra forrige periode mangler`); continue; }
    }
    const r = mapArchive(persons, reg, reps, govs, [...current, ...trades]);
    trades.push(...r.trades);
    for (const p of r.tidligere) if (!tidligere.some(x => x.id === p.id)) tidligere.push(p);
  }
  if (changed) { await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify(cache)); }
  return { trades, tidligere, warnings };
}
