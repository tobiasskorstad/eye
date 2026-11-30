// Plukker personer med makt ut av uttrekk fra Aksjonærregisteret (Skatteetaten) og lager content/aksjonaerer.json.
//
// Kjøres lokalt, ikke i bygget: rådataene inneholder alle aksjeeiere i Norge (navn, fødselsår, postnummer) og skal
// aldri inn i repoet. Ut kommer bare aksjene til personer med offentlig makt, uten fødselsår eller postnummer.
// Slett rådataene etterpå.
//
//   node tools/aksjonaer.js --personer data.json [--dommere dommere.json] aksjonaerer_2024.csv aksjonaerer_2025.csv
//
// Hvem som tas med (data.json og dommere.json er nettstedets egne, offentlige filer):
// - stortingsrepresentanter, statsråder, representanter fra forrige periode og styreleder/daglig leder i statens
//   selskaper: kobles på navn og fødselsår fra Stortinget og Enhetsregisteret
// - statssekretærer, politiske rådgivere og dommere: fødselsåret er ikke kjent, så de kobles på navn pluss minst ett
//   selskap de selv har oppgitt i sitt register (regjeringens register eller Sidegjøremålsregisteret)
//
// Vern mot feil person: passer flere ulike personer (ulikt fullt navn, eller samme navn og fødselsår med ulikt
// postnummer samme år), tas ingen av dem med. De skrives ut på skjermen så de kan sjekkes for hånd.
// personer.json kan også gis direkte: [{ "id": "MARNIL", "navn": "Marius Arion Nilsen", "aar": 1984 }, ...]
import fs from 'node:fs';
import readline from 'node:readline';
import path from 'node:path';

export const norm = s => String(s || '').normalize('NFC').toUpperCase().replace(/[^A-ZÆØÅÄÖÜÉÈ\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = s => norm(s).split(' ').filter(Boolean);
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
/** Selskapsnavn uten selskapsform, for å kjenne det igjen i fritekst («EQUINOR ASA» → «EQUINOR»). */
export const coBase = s => norm(s).replace(/\s+(ASA|AS|SA|ANS|DA|NUF|AB|LTD|PLC|SE)$/, '').trim();

/** Finn kolonnene ut fra overskriftene, uansett rekkefølge og små skrivevarianter. */
export function columns(head) {
  const h = head.map(x => norm(x).toLowerCase());
  const find = (re, not) => h.findIndex(x => re.test(x) && !(not && not.test(x)));
  const c = {
    orgnr: find(/org/, /aksjon|eier|fødsel|fodsel/),
    selskap: find(/selskap/, /antall|org/),
    klasse: find(/klasse/),
    eier: find(/(aksjon|eier|navn)/, /selskap|org|fødsel|fodsel|post|antall|klasse/),
    id: find(/fødsel|fodsel|født|fodt/),
    post: find(/post/, /selskap/),
    antall: find(/antall/, /selskap|totalt|sum|i alt/),
    total: find(/antall.*(selskap|totalt|i alt|sum)|(selskap|totalt).*antall/),
    aar: find(/^(år|aar|inntekts)/),
  };
  if (c.orgnr < 0 || c.eier < 0 || c.antall < 0) throw new Error('Fant ikke kolonnene i ' + head.join(' | '));
  return c;
}
/** Splitter én CSV-linje (anførselstegn støttes). */
export function split(line, sep) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out.map(x => x.trim());
}
const num = s => { const n = Number(String(s || '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

/** Alle personene som kan passe: fornavn og etternavn må finnes i navnet, og fødselsåret må stemme der det er kjent. */
export function makeIndex(personer) {
  const bySur = new Map();
  for (const p of personer) {
    if (!p.aar && !p.anker) continue;
    const t = tokens(p.navn); if (t.length < 2) continue;
    const q = { ...p, first: t[0], last: t.at(-1) };
    if (!bySur.has(q.last)) bySur.set(q.last, []);
    bySur.get(q.last).push(q);
  }
  return (navn, aar) => {
    const t = tokens(navn); if (t.length < 2) return [];
    const set = new Set(t), out = [];
    for (const w of set) for (const p of bySur.get(w) || []) if ((p.aar ? p.aar === aar : true) && set.has(p.first) && !out.includes(p)) out.push(p);
    return out;
  };
}
/** Første person med kjent fødselsår som passer (brukes i tester og for enkle oppslag). */
export function makeMatcher(personer) {
  const idx = makeIndex(personer.filter(p => p.aar));
  return (navn, aar) => idx(navn, aar)[0] || null;
}
/** Stemmer aksjeposten med noe personen selv har oppgitt (org.nr. eller selskapsnavn i fritekst)? */
export function anchored(h, anker) {
  if (!anker) return false;
  if (h.nr && (anker.nr || []).includes(h.nr)) return true;
  const b = coBase(h.selskap); if (b.length < 3) return false;
  return new RegExp(`(^| )${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(norm(anker.tekst));
}

async function* rows(file) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  let head = null, sep = ';', col = null;
  for await (let line of rl) {
    if (!line.trim()) continue;
    if (!head) { line = line.replace(/^﻿/, ''); sep = (line.match(/;/g) || []).length >= (line.match(/,/g) || []).length ? ';' : ','; head = split(line, sep); col = columns(head); continue; }
    yield { f: split(line, sep), col };
  }
}

/**
 * Leser alle filene to ganger: først personenes egne aksjer, så aksjene i selskapene de eier mer enn halvparten av.
 * `tvil` fylles med personer som ble holdt utenfor fordi flere passet.
 */
export async function extract(files, personer, { log = () => { }, tvil = [] } = {}) {
  const idx = makeIndex(personer), cand = new Map(), years = new Set();
  const yearOf = (file, r) => { const y = r.col.aar >= 0 ? num(r.f[r.col.aar]) : null; return y || num((path.basename(file).match(/20\d\d/) || [])[0]); };
  for (const file of files) {
    let n = 0, hit = 0;
    for await (const r of rows(file)) {
      n++; const { f, col } = r, aar = yearOf(file, r); if (!aar) continue;
      const fid = String(f[col.id] || '').replace(/\D/g, '');
      if (fid.length !== 4) continue; // organisasjoner har org.nr. her, personer fødselsår
      const ps = idx(f[col.eier], Number(fid)); if (!ps.length) continue;
      hit++;
      const h = { nr: f[col.orgnr].replace(/\D/g, ''), selskap: f[col.selskap] || '', klasse: col.klasse >= 0 ? f[col.klasse] || '' : '', aksjer: num(f[col.antall]), totalt: col.total >= 0 ? num(f[col.total]) : null };
      const c = { y: aar, who: norm(f[col.eier]) + '|' + fid, post: col.post >= 0 ? String(f[col.post] || '').replace(/\D/g, '') : '', h };
      for (const p of ps) { if (!cand.has(p.id)) cand.set(p.id, { p, l: [] }); cand.get(p.id).l.push(c); }
    }
    log(`${path.basename(file)}: ${n} rader, ${hit} mulige treff`);
  }

  // Hvem er hvem: én person i registeret = samme fulle navn og fødselsår
  const out = {}, byWho = new Map(), holdingCos = new Map();
  for (const pp of personer) {
    const c0 = cand.get(pp.id); if (!c0) continue;
    const { p, l } = c0;
    const g = new Map(); for (const c of l) { if (!g.has(c.who)) g.set(c.who, []); g.get(c.who).push(c); }
    let keys;
    if (p.aar) {
      // Flere med samme fornavn, etternavn og fødselsår (f.eks. med og uten mellomnavn): vi kan ikke vite hvem som er hvem
      keys = [...g.keys()];
      if (keys.length > 1) { tvil.push({ id: p.id, navn: p.navn, grunn: `${keys.length} ulike personer med navnet og fødselsåret (${keys.map(k => k.split('|')[0]).join(' / ')})` }); continue; }
    } else {
      keys = [...g.entries()].filter(([, cs]) => cs.some(c => anchored(c.h, p.anker))).map(([k]) => k);
      if (keys.length > 1) { tvil.push({ id: p.id, navn: p.navn, grunn: `${keys.length} personer med navnet eier selskaper personen har oppgitt` }); continue; }
      if (!keys.length) continue; // ingen bekreftelse: tas ikke med
    }
    const mine = g.get(keys[0]);
    const posts = new Map(); for (const c of mine) { if (!posts.has(c.y)) posts.set(c.y, new Set()); if (c.post) posts.get(c.y).add(c.post); }
    if ([...posts.values()].some(s => s.size > 1)) { tvil.push({ id: p.id, navn: p.navn, grunn: 'samme navn og fødselsår med ulike postnumre samme år' }); continue; }
    // Samme person i flere roller (f.eks. tidligere representant som nå er statssekretær): første rolle vinner
    const first = byWho.get(keys[0]);
    if (first) { const o = out[first]; if (!(o.andre ||= []).some(x => x.rolle === p.rolle)) o.andre.push({ gruppe: p.gruppe, rolle: p.rolle }); continue; }
    byWho.set(keys[0], p.id);
    const o = out[p.id] = { navn: p.navn, ...(p.gruppe ? { gruppe: p.gruppe } : {}), ...(p.rolle ? { rolle: p.rolle } : {}), aar: {} };
    for (const c of mine) {
      years.add(c.y); (o.aar[c.y] ||= []).push(c.h);
      if (c.h.totalt && c.h.aksjer / c.h.totalt > 0.5) holdingCos.set(`${c.y}|${c.h.nr}`, { id: p.id, navn: c.h.selskap });
    }
  }
  // Indirekte: aksjer eid av selskaper personene kontrollerer (mer enn 50 %)
  if (holdingCos.size) for (const file of files) for await (const r of rows(file)) {
    const { f, col } = r, aar = yearOf(file, r), fid = String(f[col.id] || '').replace(/\D/g, '');
    if (fid.length !== 9) continue;
    const hc = holdingCos.get(`${aar}|${fid}`); if (!hc) continue;
    const via = ((out[hc.id].via ||= {})[fid] ||= { navn: hc.navn, aar: {} });
    (via.aar[aar] ||= []).push({ nr: f[col.orgnr].replace(/\D/g, ''), selskap: f[col.selskap] || '', aksjer: num(f[col.antall]), totalt: col.total >= 0 ? num(f[col.total]) : null });
  }
  // Hvor mange vi lette etter i hver gruppe (vises som «X av Y»)
  const grupper = {}; for (const p of personer) if (p.gruppe && (p.aar || p.anker)) grupper[p.gruppe] = (grupper[p.gruppe] || 0) + 1;
  return { kilde: 'Aksjonærregisteret, Skatteetaten', url: 'https://www.skatteetaten.no/deling/aksjonarregisteret/', hentet: new Date().toISOString().slice(0, 10), aar: [...years].sort(), grupper, personer: out };
}

/** Alle med makt fra nettstedets egne data, i prioritert rekkefølge (samme person i flere roller får den første). */
export function personerFra(data, dommere) {
  const yr = v => { const n = Number(String(v || '').slice(0, 4)); return n > 1900 && n < 2100 ? n : null; };
  const L = new Map();
  const add = p => {
    if (!p.navn) return;
    let id = p.id; const o = L.get(id);
    if (o) {
      // Stortingets id-er er unike for personen; ellers er det samme person bare når navn og fødselsår er like
      if (/^[A-Z]/.test(p.id) || (o.aar === p.aar && norm(o.navn) === norm(p.navn))) { if (p.rolle && !o.rolle.includes(p.rolle)) o.rolle += '; ' + p.rolle; o.aar ||= p.aar; return; }
      let i = 2; while (L.has(`${p.id}-${i}`)) i++; id = `${p.id}-${i}`;
    }
    L.set(id, { ...p, id });
  };
  for (const r of data.reps || []) add({ id: r.id, navn: r.navn, aar: yr(r.fodt), gruppe: 'Stortinget', rolle: r.vara ? 'Vararepresentant på Stortinget' : 'Stortingsrepresentant' });
  for (const g of data.pep?.regjering || []) add({ id: g.id, navn: g.navn, aar: yr(g.fodt), gruppe: 'Regjeringen', rolle: g.tittel || 'Statsråd' });
  for (const r of data.forrige?.reps || []) add({ id: r.id, navn: r.navn, aar: yr(r.fodt), gruppe: 'Tidligere stortingsrepresentanter', rolle: `Stortingsrepresentant ${data.forrige.periode || ''}`.trim() });
  for (const s of data.staten?.eierskap?.selskaper || []) for (const l of s.ledere || []) if (yr(l.fodt)) add({ id: 'leder-' + slug(l.navn), navn: l.navn, aar: yr(l.fodt), gruppe: 'Ledere i statens selskaper', rolle: `${l.rolle}, ${s.navn}` });
  for (const s of data.pep?.statssek || []) { const t = String(s.felt?.aksjer || ''); if (t.replace(/\W/g, '').length > 3 && !/^\s*nei\b/i.test(t)) add({ id: 'ss-' + slug(s.navn), navn: s.navn, gruppe: 'Statssekretærer og politiske rådgivere', rolle: 'Statssekretær eller politisk rådgiver', anker: { tekst: t } }); }
  for (const j of dommere?.liste || []) { const inv = j.inv || []; if (inv.length) add({ id: 'dommer-' + j.id, navn: j.navn, gruppe: 'Dommere', rolle: [j.tittel, j.domstol].filter(Boolean).join(', ') || 'Dommer', anker: { nr: inv.map(x => x.nr).filter(Boolean), tekst: inv.map(x => x.navn).join('; ') } }); }
  return [...L.values()];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); if (i < 0) return null; const v = a[i + 1]; a.splice(i, 2); return v; };
  const pf = opt('--personer'), df = opt('--dommere'), files = a;
  if (!pf || !files.length) { console.error('Bruk: node tools/aksjonaer.js --personer data.json [--dommere dommere.json] fil1.csv [fil2.csv ...]'); process.exit(1); }
  const raw = JSON.parse(fs.readFileSync(pf, 'utf8')), dom = df ? JSON.parse(fs.readFileSync(df, 'utf8')) : raw.dommere;
  const personer = Array.isArray(raw) ? raw : personerFra(raw, dom);
  const per = {}; for (const p of personer) per[p.gruppe || 'Annet'] = (per[p.gruppe || 'Annet'] || 0) + 1;
  console.log('ser etter', personer.length, 'personer:', Object.entries(per).map(([k, v]) => `${k} ${v}`).join(', '));
  const tvil = [], res = await extract(files, personer, { log: console.log, tvil });
  const outFile = new URL('../content/aksjonaerer.json', import.meta.url).pathname;
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  const got = {}; for (const p of Object.values(res.personer)) got[p.gruppe || 'Annet'] = (got[p.gruppe || 'Annet'] || 0) + 1;
  console.log(`skrev ${outFile}: ${Object.keys(res.personer).length} personer (${Object.entries(got).map(([k, v]) => `${k} ${v}`).join(', ')}), år ${res.aar.join(', ')}`);
  if (tvil.length) { console.log(`\n${tvil.length} holdt utenfor fordi flere kan passe (sjekk for hånd):`); for (const t of tvil) console.log(`  ${t.navn}: ${t.grunn}`); }
}
