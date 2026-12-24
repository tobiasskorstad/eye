// Voteringer i Stortinget: hva partiene faktisk stemmer, og oppmøte per representant.
// Stortingets API har kvote på antall kall, så vi henter sakte og cacher resultater på disk (voteringer endres ikke).
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson } from './http.js';
import { parseMsDate, isoDateOslo } from './stortinget.js';

const api = p => `${config.stortingetApi}/${p}${p.includes('?') ? '&' : '?'}format=json`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VOTE = { 1: 'borte', 2: 'for', 3: 'mot' }; // koder i voteringsresultat (verifisert mot antall_for/mot på 100 voteringer)

let failures = 0; // mange feil på rad: gi opp for denne natten og bruk cache
async function slowGet(url) {
  if (failures >= 5) return null;
  for (let i = 0; i < 4; i++) {
    const d = await getJson(url).catch(() => null);
    if (!d || (d.feilmelding && /grensen/i.test(d.feilmelding))) { await sleep(20000 * (i + 1)); continue; } // kvote nådd eller feil: vent og prøv igjen
    await sleep(config.stortingetDelayMs);
    failures = 0;
    return d;
  }
  failures++;
  return null;
}

/** Henter personlige voteringer i periodens sesjoner. `max` begrenser hvor mange nye resultater som hentes per kjøring. */
export async function fetchVotes(sessions, max = 150) {
  const cacheFile = path.join(config.dataDir, 'votes-cache.json');
  let cache = {};
  try { cache = JSON.parse(await fs.readFile(cacheFile, 'utf8')); } catch { }

  const diag = {};
  let saker = [], alle = [];
  for (const s of sessions) {
    const d = await slowGet(api(`saker?sesjonid=${encodeURIComponent(s)}`));
    for (const x of d?.saker_liste || []) { alle.push(compactSak(x)); if (x.status === 1) saker.push(x); } // 1 = behandlet
  }
  // Alle saker (også de som er til behandling) til habilitetsradaren; cachen brukes hvis API-et svikter
  alle = alle.length ? [...new Map(alle.map(x => [x.id, x])).values()] : Object.values(cache.sakerAlle || {});
  cache.sakerAlle = Object.fromEntries(alle.map(x => [x.id, x]));
  // Fikk vi ingen saker (kvote/feil), bruk sakene vi allerede har i cachen.
  if (!saker.length) saker = Object.values(cache.saker || {});
  saker = [...new Map(saker.map(x => [x.id, x])).values()]; // samme sak kan komme i flere sesjoner
  cache.saker = Object.fromEntries([...Object.values(cache.saker || {}), ...saker].map(x => [x.id, { id: x.id, status: 1, korttittel: x.korttittel, tittel: x.tittel, sist_oppdatert_dato: x.sist_oppdatert_dato }]));
  diag.saker = saker.length;
  const newest = saker.sort((a, b) => (parseMsDate(b.sist_oppdatert_dato) || 0) - (parseMsDate(a.sist_oppdatert_dato) || 0)).slice(0, 250);
  const votes = [];
  for (const s of newest) {
    // Cachen holder ferdig forenklede voteringer (nøkkel sak2:). Feilede kall caches ikke, så de prøves igjen neste natt.
    let list = cache[`sak2:${s.id}`];
    if (!list) {
      const d = await slowGet(api(`voteringer?sakid=${s.id}`));
      if (!d) continue;
      list = (d.sak_votering_liste || []).filter(x => x.personlig_votering).map(x => ({ id: x.votering_id, tid: x.votering_tid, tema: x.votering_tema, vedtatt: x.vedtatt, for: x.antall_for, mot: x.antall_mot, borte: x.antall_ikke_tilstede }));
      cache[`sak2:${s.id}`] = list;
    }
    for (const x of list) votes.push({ ...x, sak: s.id, tittel: s.korttittel || s.tittel });
  }
  for (const k of Object.keys(cache)) if (k.startsWith('sak:')) delete cache[k]; // gammelt, ødelagt format
  diag.voteringer = votes.length;
  votes.sort((a, b) => (parseMsDate(b.tid) || 0) - (parseMsDate(a.tid) || 0));
  let fetched = 0;
  for (const v of votes) {
    if (cache[`v:${v.id}`] || fetched >= max) continue;
    const r = await slowGet(api(`voteringsresultat?voteringid=${v.id}`));
    if (r?.voteringsresultat_liste) {
      cache[`v:${v.id}`] = r.voteringsresultat_liste.map(x => [x.representant?.id, x.representant?.parti?.id, VOTE[x.votering] || '?']);
      fetched++;
    }
  }
  diag.nye = fetched;
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.writeFile(cacheFile, JSON.stringify(cache));
  const med = votes.filter(v => cache[`v:${v.id}`]).map(v => ({ ...v, res: cache[`v:${v.id}`] }));
  return { ...summarize(med), diag, radar: { saker: alle, stemmer: med.map(v => ({ id: v.id, sak: v.sak, d: isoDateOslo(parseMsDate(v.tid)), tema: v.tema, vedtatt: !!v.vedtatt, res: v.res })) } };
}
/** Det radaren trenger fra en sak: tittel, komité, emner, saksordførere og status. */
export function compactSak(x) {
  return { id: x.id, status: x.status, korttittel: x.korttittel, tittel: x.tittel !== x.korttittel ? x.tittel : undefined, henvisning: x.henvisning, sist_oppdatert_dato: x.sist_oppdatert_dato,
    komite: x.komite?.id ? { id: x.komite.id, navn: x.komite.navn } : undefined,
    emne_liste: (x.emne_liste || []).map(e => ({ navn: e.navn })).filter(e => e.navn),
    saksordfoerer_liste: (x.saksordfoerer_liste || []).map(r => ({ id: r.id })).filter(r => r.id) };
}

/** Stortinget stemmer ofte over flere saker på én gang. Da kommer samme votering (samme id) én gang per sak.
 *  Den skal telle én gang: saken med kortest tittel står først, resten ligger i `flere`. */
export function slaaSammenVoteringer(votes) {
  const m = new Map();
  for (const v of votes) {
    const k = v.id ?? Symbol(), x = m.get(k);
    if (!x) m.set(k, { ...v, saker: [{ sak: v.sak, tittel: v.tittel }] });
    else if (!x.saker.some(s => s.sak === v.sak)) x.saker.push({ sak: v.sak, tittel: v.tittel });
  }
  return [...m.values()].map(({ saker, ...v }) => {
    if (saker.length < 2) return v;
    const [forst, ...flere] = saker.sort((a, b) => a.tittel.length - b.tittel.length || a.tittel.localeCompare(b.tittel, 'nb'));
    return { ...v, ...forst, flere };
  });
}

const standpunkt = by => Object.fromEntries(Object.entries(by).map(([p, c]) => [p, c.for && !c.mot ? 'F' : c.mot && !c.for ? 'M' : c.for || c.mot ? 'D' : '-']));

/** Representanter som stemte mot flertallet i eget parti. Partiet må ha minst tre stemmer og være klart samlet. */
export function avvikere(stemmer) {
  const ut = [], sett = new Set();
  for (const v of stemmer) {
    if (v.id != null) { if (sett.has(v.id)) continue; sett.add(v.id); }
    const by = {}; for (const [rep, p, val] of v.res) if (rep && p && (val === 'for' || val === 'mot')) (by[p] ||= { for: [], mot: [] })[val].push(rep);
    for (const c of Object.values(by)) { const n = c.for.length + c.mot.length, mind = c.for.length < c.mot.length ? 'for' : 'mot'; if (n >= 3 && c[mind].length && c[mind].length <= n * 0.25) for (const rep of c[mind]) ut.push([rep, v.sak, v.d, v.tema || '', mind === 'for' ? 'F' : 'M']); }
  }
  return ut;
}

/** Alle sakene med komité, saksordførere og hva partiene stemte, og alle spørsmålene. Brukes av «Hvem avgjør saken?» (Pro). */
export function sakarkiv({ saker = [], stemmer = [] } = {}, questions = [], kom = {}) {
  const per = new Map();
  for (const v of stemmer) {
    const by = {}; let f = 0, m = 0;
    for (const [, p, val] of v.res) { if (!p) continue; (by[p] ||= { for: 0, mot: 0, borte: 0 })[val in { for: 1, mot: 1 } ? val : 'borte']++; if (val === 'for') f++; if (val === 'mot') m++; }
    if (!per.has(v.sak)) per.set(v.sak, []);
    per.get(v.sak).push([v.d, v.tema || '', v.vedtatt ? 1 : 0, f, m, standpunkt(by)]);
  }
  const til = [], ti = new Map(), min = s => { if (!ti.has(s)) { ti.set(s, til.length); til.push(s); } return ti.get(s); };
  return {
    saker: saker.map(s => ({ id: s.id, t: String(s.korttittel || s.tittel || '').trim(), l: s.tittel || undefined, k: s.komite?.navn || kom[s.komite?.id] || undefined, ki: s.komite?.id, s: s.status === 1 ? 1 : 0, d: isoDateOslo(parseMsDate(s.sist_oppdatert_dato)) || '',
      o: s.saksordfoerer_liste?.length ? s.saksordfoerer_liste.map(r => r.id) : undefined, e: s.emne_liste?.length ? s.emne_liste.map(e => e.navn) : undefined, v: per.get(s.id) })).filter(s => s.t),
    avv: avvikere(stemmer), til, sp: questions.filter(q => q.fra && q.tit).map(q => [q.fra, q.d, min(q.til), q.t, q.id, q.tit]),
  };
}

/** Partienes standpunkt per votering, enighet mellom partier og oppmøte per representant. */
export function summarize(votes) {
  const parties = new Set(), att = {};
  const list = slaaSammenVoteringer(votes).map(v => {
    const by = {};
    for (const [rep, p, val] of v.res) {
      if (!rep) continue;
      parties.add(p);
      (by[p] ||= { for: 0, mot: 0, borte: 0 })[val in { for: 1, mot: 1, borte: 1 } ? val : 'borte']++;
      const a = (att[rep] ||= { n: 0, borte: 0 }); a.n++; if (val === 'borte') a.borte++;
    }
    const pos = standpunkt(by);
    return { d: isoDateOslo(parseMsDate(v.tid)), sak: v.sak, tittel: v.tittel, tema: v.tema, vedtatt: !!v.vedtatt, for: v.for, mot: v.mot, borte: v.borte, pos, ...(v.flere ? { flere: v.flere } : {}) };
  });
  const P = [...parties].filter(Boolean);
  const enighet = {};
  for (const a of P) for (const b of P) {
    let same = 0, n = 0;
    for (const v of list) { const x = v.pos[a], y = v.pos[b]; if ((x === 'F' || x === 'M') && (y === 'F' || y === 'M')) { n++; if (x === y) same++; } }
    (enighet[a] ||= {})[b] = n ? Math.round(100 * same / n) : null;
  }
  return { antall: list.length, fra: list.at(-1)?.d || '', til: list[0]?.d || '', voteringer: list, enighet, oppmote: att };
}
