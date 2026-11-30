// Plukker politikerne ut av uttrekk fra Aksjonærregisteret (Skatteetaten) og lager content/aksjonaerer.json.
//
// Kjøres lokalt, ikke i bygget: rådataene inneholder alle aksjeeiere i Norge (navn, fødselsår, postnummer) og skal
// aldri inn i repoet. Ut kommer bare politikernes egne aksjer, uten fødselsår eller postnummer. Slett rådataene etterpå.
//
//   node tools/aksjonaer.js --personer personer.json aksjonaerer_2024.csv aksjonaerer_2025.csv [...]
//
// personer.json: [{ "id": "MARNIL", "navn": "Marius Arion Nilsen", "aar": 1984 }, ...]  (aar = fødselsår, bare til kobling)
// Hver CSV er ett inntektsår (aksjer per 31.12). Året leses fra en kolonne hvis den finnes, ellers fra filnavnet.
import fs from 'node:fs';
import readline from 'node:readline';
import path from 'node:path';

export const norm = s => String(s || '').normalize('NFC').toUpperCase().replace(/[^A-ZÆØÅÄÖÜÉÈ\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = s => norm(s).split(' ').filter(Boolean);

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

/** Samme person? Etternavnet og første fornavn må finnes i navnet, og fødselsåret må være likt. */
export function makeMatcher(personer) {
  const bySur = new Map();
  for (const p of personer) {
    if (!p.aar) continue;
    const t = tokens(p.navn); if (t.length < 2) continue;
    const q = { ...p, first: t[0], last: t.at(-1) };
    if (!bySur.has(q.last)) bySur.set(q.last, []);
    bySur.get(q.last).push(q);
  }
  return (navn, aar) => {
    const t = tokens(navn); if (t.length < 2) return null;
    const set = new Set(t);
    for (const w of set) for (const p of bySur.get(w) || []) if (p.aar === aar && set.has(p.first)) return p;
    return null;
  };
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

/** Leser alle filene to ganger: først politikernes egne aksjer, så aksjene i selskapene de eier mer enn halvparten av. */
export async function extract(files, personer, { log = () => { } } = {}) {
  const match = makeMatcher(personer), out = {}, holdingCos = new Map(), years = new Set();
  const yearOf = (file, r) => { const y = r.col.aar >= 0 ? num(r.f[r.col.aar]) : null; return y || num((path.basename(file).match(/20\d\d/) || [])[0]); };
  for (const file of files) {
    let n = 0, hit = 0;
    for await (const r of rows(file)) {
      n++; const { f, col } = r, aar = yearOf(file, r); if (!aar) continue;
      const fid = String(f[col.id] || '').replace(/\D/g, '');
      if (fid.length !== 4) continue; // organisasjoner har org.nr. her, personer fødselsår
      const p = match(f[col.eier], Number(fid)); if (!p) continue;
      hit++; years.add(aar);
      const h = { nr: f[col.orgnr].replace(/\D/g, ''), selskap: f[col.selskap] || '', klasse: col.klasse >= 0 ? f[col.klasse] || '' : '', aksjer: num(f[col.antall]), totalt: col.total >= 0 ? num(f[col.total]) : null };
      ((out[p.id] ||= { navn: p.navn, aar: {} }).aar[aar] ||= []).push(h);
      if (h.totalt && h.aksjer / h.totalt > 0.5) holdingCos.set(`${aar}|${h.nr}`, { id: p.id, andel: h.aksjer / h.totalt, navn: h.selskap });
    }
    log(`${path.basename(file)}: ${n} rader, ${hit} treff`);
  }
  // Indirekte: aksjer eid av selskaper politikerne kontrollerer (mer enn 50 %)
  if (holdingCos.size) for (const file of files) for await (const r of rows(file)) {
    const { f, col } = r, aar = yearOf(file, r), fid = String(f[col.id] || '').replace(/\D/g, '');
    if (fid.length !== 9) continue;
    const hc = holdingCos.get(`${aar}|${fid}`); if (!hc) continue;
    const via = ((out[hc.id].via ||= {})[fid] ||= { navn: hc.navn, aar: {} });
    (via.aar[aar] ||= []).push({ nr: f[col.orgnr].replace(/\D/g, ''), selskap: f[col.selskap] || '', aksjer: num(f[col.antall]), totalt: col.total >= 0 ? num(f[col.total]) : null });
  }
  return { kilde: 'Aksjonærregisteret, Skatteetaten', url: 'https://www.skatteetaten.no/deling/aksjonarregisteret/', hentet: new Date().toISOString().slice(0, 10), aar: [...years].sort(), personer: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), i = a.indexOf('--personer');
  if (i < 0 || a.length < 3) { console.error('Bruk: node tools/aksjonaer.js --personer personer.json fil1.csv [fil2.csv ...]'); process.exit(1); }
  // --personer kan også være nettstedets data.json: da brukes representantene (navn + fødselsår) og statsrådene som har fødselsår
  const raw = JSON.parse(fs.readFileSync(a[i + 1], 'utf8')), files = a.filter((_, j) => j !== i && j !== i + 1);
  const personer = Array.isArray(raw) ? raw : [...(raw.reps || []).map(r => ({ id: r.id, navn: r.navn, aar: Number(String(r.fodt || '').slice(0, 4)) || null })), ...(raw.pep?.regjering || []).filter(g => g.fodt).map(g => ({ id: g.id, navn: g.navn, aar: Number(String(g.fodt).slice(0, 4)) }))];
  const res = await extract(files, personer, { log: console.log });
  const outFile = new URL('../content/aksjonaerer.json', import.meta.url).pathname;
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  console.log(`skrev ${outFile}: ${Object.keys(res.personer).length} politikere, år ${res.aar.join(', ')}`);
}
