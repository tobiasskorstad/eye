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
// - daglig leder, styreleder, nestleder og styremedlemmer i børsselskapene (ikke ansattvalgte eller varamedlemmer):
//   navn og fødselsår fra Enhetsregisteret
// - store private eiere, funnet i registeret selv: minst 5 % av et børsselskap, eller kontroll (mer enn halvparten)
//   over et selskap med minst 250 ansatte, direkte eller gjennom selskaper de kontrollerer. Ikke personer under 18 år.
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
const nf = n => Number(n || 0).toLocaleString('nb-NO');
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
 * Leser alle filene to ganger: først personenes egne aksjer (og hvem som kontrollerer hvilke selskaper), så aksjene til de
 * store private eierne og aksjene i selskapene personene eier mer enn halvparten av.
 * `tvil` fylles med personer som ble holdt utenfor fordi flere passet.
 */
export async function extract(files, personer, { log = () => { }, tvil = [], listed = null, large = null } = {}) {
  const idx = makeIndex(personer), cand = new Map(), years = new Set();
  const yearOf = (file, r) => { const y = r.col.aar >= 0 ? num(r.f[r.col.aar]) : null; return y || num((path.basename(file).match(/20\d\d/) || [])[0]); };
  // Til å finne store private eiere: hvem som eier mer enn halvparten av hvert selskap, og store poster i børsselskaper
  const discover = !!(listed?.size || large?.size), ctrl = new Map(), stakes = [];
  for (const file of files) {
    let n = 0, hit = 0;
    for await (const r of rows(file)) {
      n++; const { f, col } = r, aar = yearOf(file, r); if (!aar) continue;
      const fid = String(f[col.id] || '').replace(/\D/g, '');
      if (discover && (fid.length === 4 || fid.length === 9)) {
        const tot = col.total >= 0 ? num(f[col.total]) : null, share = tot ? num(f[col.antall]) / tot : 0, nr = f[col.orgnr].replace(/\D/g, '');
        if (share > 0.5 || (share >= 0.05 && listed?.has(nr))) {
          const holder = fid.length === 4 ? 'p:' + norm(f[col.eier]) + '|' + fid + '|' + (col.post >= 0 ? String(f[col.post] || '').replace(/\D/g, '') : '') : 'o:' + fid;
          if (share > 0.5) { if (!ctrl.has(aar)) ctrl.set(aar, new Map()); if (!ctrl.get(aar).has(nr)) ctrl.get(aar).set(nr, [holder, f[col.selskap] || '']); }
          if (share >= 0.05 && listed?.has(nr)) stakes.push({ y: aar, nr, selskap: f[col.selskap] || '', holder, share });
        }
      }
      if (fid.length !== 4) continue; // organisasjoner har org.nr. her, personer fødselsår
      const ps = idx(f[col.eier], Number(fid)); if (!ps.length) continue;
      hit++;
      const h = { nr: f[col.orgnr].replace(/\D/g, ''), selskap: f[col.selskap] || '', ...(col.klasse >= 0 && f[col.klasse] && !/^ordinære( aksjer)?$/i.test(f[col.klasse]) ? { klasse: f[col.klasse] } : {}), aksjer: num(f[col.antall]), totalt: col.total >= 0 ? num(f[col.total]) : null };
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
      if (keys.length > 1) {
        // To sikre unntak: hele navnet (minst tre navn) stemmer med bare én av dem, eller bare én av dem eier
        // aksjer i selskapet personen leder (navn med to ledd kan mangle mellomnavn, så de avgjøres ikke på navnet)
        const set = k => k.split('|')[0].split(' ').sort().join(' '), me = tokens(p.navn).sort().join(' ');
        const exact = tokens(p.navn).length >= 3 ? keys.filter(k => set(k) === me) : [];
        const an = p.anker ? keys.filter(k => g.get(k).some(c => anchored(c.h, p.anker))) : [];
        const pick = exact.length === 1 ? exact[0] : an.length === 1 ? an[0] : null;
        if (!pick) { tvil.push({ id: p.id, navn: p.navn, grunn: `${keys.length} ulike personer med navnet og fødselsåret (${keys.map(k => k.split('|')[0]).join(' / ')})` }); continue; }
        keys = [pick];
      }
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
  // Store private eiere: minst 5 % av et børsselskap, eller kontroll over et selskap med minst 250 ansatte,
  // direkte eller gjennom selskaper personen eier mer enn halvparten av (opptil fire ledd)
  const found = new Map(), Y = Math.max(0, ...ctrl.keys(), ...stakes.map(x => x.y));
  if (discover && Y) {
    const C = ctrl.get(Y) || new Map();
    const up = (nr, depth) => { const via = []; let k = nr; for (let d = 0; d < depth; d++) { const h = C.get(k); if (!h) return null; if (h[0].startsWith('p:')) return { who: h[0].slice(2), via }; k = h[0].slice(2); via.push(C.get(k)?.[1] || ''); } return null; };
    const add = (who, basis) => { const [navn, fy] = who.split('|'); if (Number(fy) > Y - 18) return; if (!found.has(who)) found.set(who, { who, navn, fy, basis: [] }); found.get(who).basis.push(basis); };
    for (const st of stakes) if (st.y === Y) {
      if (st.holder.startsWith('p:')) add(st.holder.slice(2), { t: 'eier', nr: st.nr, selskap: st.selskap, share: st.share, via: [] });
      else { const r = up(st.holder.slice(2), 3); if (r) add(r.who, { t: 'eier', nr: st.nr, selskap: st.selskap, share: st.share, via: [C.get(st.holder.slice(2))?.[1] || '', ...r.via].filter(Boolean).slice(0, 3) }); }
    }
    for (const [nr, L] of large || []) { const h = C.get(nr); if (!h) continue; const r = h[0].startsWith('p:') ? { who: h[0].slice(2), via: [] } : up(h[0].slice(2), 3); if (r) add(r.who, { t: 'kontroll', nr, selskap: h[1] || L.navn, ans: L.ans, via: h[0].startsWith('o:') ? [C.get(h[0].slice(2))?.[1] || '', ...r.via].filter(Boolean).slice(0, 3) : [] }); }
  }
  // Navnet står som «ETTERNAVN FORNAVN» i registeret? Sjekk mot personene vi kjenner navnet på.
  let surnameFirst = 0; for (const [who, id] of byWho) { const t = who.split('|')[0].split(' '), k = tokens(out[id].navn); surnameFirst += t[0] === k.at(-1) ? 1 : t.at(-1) === k.at(-1) ? -1 : 0; }
  const nice = navn => { const t = navn.split(' '); return (surnameFirst >= 0 ? [...t.slice(1), t[0]] : t).map(w => w.toLowerCase().replace(/(^|-)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())).join(' '); };
  // «KISTEFOS AS» → «Kistefos AS», «AS HOLDING» → «AS Holding», «IHB INVEST AS» → «IHB Invest AS»
  const SMALL = new Set(['og', 'i', 'på', 'av', 'for', 'til', 'de', 'du', 'en', 'et']);
  const coNice = n => /[a-zæøå]/.test(n) ? n : n.toLowerCase().split(' ').map((w, i, a) => /^(as|asa|sa|ab|se|ans|da|nuf|asa)$/.test(w) && (i === 0 || i === a.length - 1) ? w.toUpperCase() : (w.length <= 2 && !SMALL.has(w)) || (w.length === 3 && !/[aeiouyæøå]/.test(w)) ? w.toUpperCase() : SMALL.has(w) && i ? w : w.replace(/(^|-)(\p{L})/gu, (m, a2, b) => a2 + b.toUpperCase())).join(' ');
  const andJoin = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' og ' + l.at(-1) : l[0] || '';
  const pctTxt = x => (x * 100 >= 10 ? (x * 100).toFixed(0) : (x * 100).toFixed(1)).replace('.', ',') + ' %';
  const basisTxt = b => b.t === 'eier' ? `Eier ${pctTxt(b.share)} av ${coNice(b.selskap)}${b.via.length ? ' gjennom ' + andJoin(b.via.map(coNice)) : ''}` : `Kontrollerer ${coNice(b.selskap)} (${nf(b.ans)} ansatte)${b.via.length ? ' gjennom ' + andJoin(b.via.map(coNice)) : ''}`;
  const used = new Set(Object.keys(out)), disc = new Map(); // navn|fødselsår → [{ id, post }]
  const ctrlBy = new Map(); if (found.size) for (const [y, m] of ctrl) for (const [nr, [h, navn]] of m) if (h.startsWith('p:') && found.has(h.slice(2))) { if (!ctrlBy.has(h)) ctrlBy.set(h, []); ctrlBy.get(h).push([y, nr, navn]); }
  for (const o of found.values()) {
    const base = o.who.split('|').slice(0, 2).join('|'), post = o.who.split('|')[2], basis = o.basis.sort((a, b) => (b.share || 1) - (a.share || 1)), rolle = basis.slice(0, 2).map(basisTxt).join('; ');
    // Kjenner vi personen fra før (f.eks. en stortingsrepresentant)? Da blir det en rolle til.
    const known = byWho.get(base);
    if (known) { const k = out[known]; if (!(k.andre ||= []).some(x => x.gruppe === 'Store private eiere')) k.andre.push({ gruppe: 'Store private eiere', rolle }); continue; }
    let id = 'eier-' + slug(nice(o.navn)), i = 2; while (used.has(id)) id = 'eier-' + slug(nice(o.navn)) + '-' + i++;
    used.add(id); out[id] = { navn: nice(o.navn), gruppe: 'Store private eiere', rolle, aar: {} };
    if (!disc.has(base)) disc.set(base, []); disc.get(base).push({ id, post });
    // Selskapene personen kontrollerer, til aksjene gjennom dem
    for (const [y, nr, navn] of ctrlBy.get('p:' + o.who) || []) holdingCos.set(`${y}|${nr}`, { id, navn });
  }
  // Andre gjennomgang: aksjene til de store private eierne, og aksjer eid gjennom selskaper personene kontrollerer
  if (holdingCos.size || disc.size) for (const file of files) {
    const byYear = new Map();
    for await (const r of rows(file)) {
      const { f, col } = r, aar = yearOf(file, r), fid = String(f[col.id] || '').replace(/\D/g, '');
      const h = () => ({ nr: f[col.orgnr].replace(/\D/g, ''), selskap: f[col.selskap] || '', ...(col.klasse >= 0 && f[col.klasse] && !/^ordinære( aksjer)?$/i.test(f[col.klasse]) ? { klasse: f[col.klasse] } : {}), aksjer: num(f[col.antall]), totalt: col.total >= 0 ? num(f[col.total]) : null });
      if (fid.length === 9) {
        const hc = holdingCos.get(`${aar}|${fid}`); if (!hc) continue;
        const via = ((out[hc.id].via ||= {})[fid] ||= { navn: hc.navn, aar: {} });
        const { klasse, ...x } = h(); (via.aar[aar] ||= []).push(x);
      } else if (fid.length === 4 && disc.size) {
        const ds = disc.get(norm(f[col.eier]) + '|' + fid); if (!ds) continue;
        const post = col.post >= 0 ? String(f[col.post] || '').replace(/\D/g, '') : '';
        // Samme navn og fødselsår: postnummeret avgjør hvem det er; ellers tas ikke posten med
        const d = ds.length === 1 && (aar !== Y || !post || ds[0].post === post) ? ds[0] : ds.find(x => x.post === post);
        if (!d) continue;
        if (!byYear.has(d.id + '|' + aar)) byYear.set(d.id + '|' + aar, { d, aar, posts: new Set(), l: [] });
        const b = byYear.get(d.id + '|' + aar); if (post) b.posts.add(post); b.l.push(h());
      }
    }
    for (const b of byYear.values()) { if (b.posts.size > 1 && b.aar !== Y) continue; years.add(b.aar); (out[b.d.id].aar[b.aar] ||= []).push(...b.l); }
  }
  // Hvor mange vi lette etter i hver gruppe (vises som «X av Y»)
  const grupper = {}; for (const p of personer) if (p.gruppe && (p.aar || p.anker)) grupper[p.gruppe] = (grupper[p.gruppe] || 0) + 1;
  if (disc.size) grupper['Store private eiere'] = [...disc.values()].flat().length;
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
      if (/^[A-Z]/.test(p.id) || (o.aar === p.aar && norm(o.navn) === norm(p.navn))) { if (p.rolle && !o.rolle.includes(p.rolle)) o.rolle += '; ' + p.rolle; o.aar ||= p.aar; if (p.anker) { o.anker ||= { nr: [], tekst: '' }; o.anker.nr = [...(o.anker.nr || []), ...(p.anker.nr || [])]; o.anker.tekst = [o.anker.tekst, p.anker.tekst].filter(Boolean).join('; '); } return; }
      let i = 2; while (L.has(`${p.id}-${i}`)) i++; id = `${p.id}-${i}`;
    }
    L.set(id, { ...p, id });
  };
  for (const r of data.reps || []) add({ id: r.id, navn: r.navn, aar: yr(r.fodt), gruppe: 'Stortinget', rolle: r.vara ? 'Vararepresentant på Stortinget' : 'Stortingsrepresentant' });
  for (const g of data.pep?.regjering || []) add({ id: g.id, navn: g.navn, aar: yr(g.fodt), gruppe: 'Regjeringen', rolle: g.tittel || 'Statsråd' });
  for (const r of data.forrige?.reps || []) add({ id: r.id, navn: r.navn, aar: yr(r.fodt), gruppe: 'Tidligere stortingsrepresentanter', rolle: `Stortingsrepresentant ${data.forrige.periode || ''}`.trim() });
  for (const s of data.staten?.eierskap?.selskaper || []) for (const l of s.ledere || []) if (yr(l.fodt)) add({ id: 'leder-' + slug(l.navn), navn: l.navn, aar: yr(l.fodt), gruppe: 'Ledere i statens selskaper', rolle: `${l.rolle}, ${s.navn}` });
  const aksjeNavn = new Map(Object.values(data.aksjer || {}).filter(a => a.nr).map(a => [a.nr, a.navn]));
  for (const [nr, L] of Object.entries(data.borsledelse?.liste || {})) for (const l of L) if (yr(l.fodt)) add({ id: 'leder-' + slug(l.navn), navn: l.navn, aar: yr(l.fodt), gruppe: 'Ledere og styre i børsselskaper', rolle: `${l.rolle}, ${aksjeNavn.get(nr) || nr}`, anker: { nr: [nr], tekst: aksjeNavn.get(nr) || '' } });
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
  const listed = new Set(Array.isArray(raw) ? [] : Object.values(raw.aksjer || {}).filter(a => a.notert !== false && /^\d{9}$/.test(a.nr || '')).map(a => a.nr));
  const large = new Map(Array.isArray(raw) ? [] : (raw.storeSelskaper?.liste || []).map(x => [x.nr, x]));
  console.log('store private eiere: ser etter minst 5 % av', listed.size, 'børsselskaper og kontroll over', large.size, 'selskaper med minst 250 ansatte');
  const tvil = [], res = await extract(files, personer, { log: console.log, tvil, listed, large });
  const outFile = new URL('../content/aksjonaerer.json', import.meta.url).pathname;
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
  const got = {}; for (const p of Object.values(res.personer)) got[p.gruppe || 'Annet'] = (got[p.gruppe || 'Annet'] || 0) + 1;
  console.log(`skrev ${outFile}: ${Object.keys(res.personer).length} personer (${Object.entries(got).map(([k, v]) => `${k} ${v}`).join(', ')}), år ${res.aar.join(', ')}`);
  if (tvil.length) { console.log(`\n${tvil.length} holdt utenfor fordi flere kan passe (sjekk for hånd):`); for (const t of tvil) console.log(`  ${t.navn}: ${t.grunn}`); }
}
