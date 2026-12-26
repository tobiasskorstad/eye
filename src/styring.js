// Hvem leder departementene, direktoratene og de andre statlige etatene, og hvem sitter i partienes styrer?
// Kilde: Enhetsregisteret (Brønnøysundregistrene, NLOD). Bare ledere, styreledere og partienes valgte styremedlemmer tas med.
// Varamedlemmer og ansattes representanter er ikke med. Fødselsdatoen brukes bare til å kjenne igjen politikere, og lagres aldri.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, mapLimit } from './http.js';
import { getPersonRoles, normName, repIndex, finnRep } from './brreg.js';

const DAY = 864e5, VERSJON = 2, api = p => `${config.brregApi}/${p}`;
export const PARTIORG = { A: '971526939', FrP: '970374825', H: '870168012', SV: '971526971', Sp: '971278404', R: '971491450', MDG: '971377461', KrF: '939909494', V: '971278390' };

async function alleEnheter(q) {
  const ut = [];
  for (let p = 0; p < 10; p++) { const d = await getJson(api(`enheter?${q}&size=100&page=${p}`)); ut.push(...(d?._embedded?.enheter || [])); if (p + 1 >= (d?.page?.totalPages || 1)) break; }
  return ut;
}
const EGEN = new Set('norge norges noregs norsk oslo bergen svalbard svalbards agder innlandet molde nordland rogaland stavanger tromsø troms finnmark trøndelag vestfold telemark vestland vestlandet volda østfold buskerud akershus møre romsdal nidaros brønnøysund karasjok kautokeino sørøst-norge nord oslomet nav romerike'.split(' '));
const FORK = new Set('dsb nsm nve dio dss dfd norad norec hko kns nokut nmbu ntnu koro sdøe nibio nrk'.split(' '));
/** «BARNE-, UNGDOMS- OG FAMILIEDIREKTORATET» → «Barne-, ungdoms- og familiedirektoratet». Stedsnavn og forkortelser beholdes. */
export function etatNavn(s) {
  const t = String(s || '').replace(/\s+/g, ' ').trim().toLowerCase().split(' ').map((w, i, L) => {
    const kj = w.replace(/^[("]+|[)",.]+$/g, ''); if (FORK.has(kj)) return w.toUpperCase();
    if (kj === 'nord' && L[i + 1] !== 'universitet') return w; if (kj.startsWith('sámi') || kj.startsWith('åarjel')) return w;
    return EGEN.has(kj) && !(kj === 'norsk' || kj === 'norges' || kj === 'noregs') ? w.replace(/(^|[("-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : w === 'norge' ? 'Norge' : w;
  }).join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const navnAv = p => [p.fornavn, p.etternavn].filter(Boolean).join(' ').replace(/\s+/g, ' ');
/** Kjenner igjen politikere: representanter på fødselsdato og etternavn, tidligere på navn og fødselsår. */
export function gjenkjenn({ reps = [], forrige = [], gov = [] }) {
  const R = repIndex(reps), aar = new Map();
  for (const [liste, felt] of [[forrige, 'tid'], [gov, 'pep']]) for (const x of liste) if (x.fodt) { const w = normName(x.navn).split(' '); aar.set(`${w[0]}|${w.at(-1)}|${x.fodt}`, [felt, x.id]); }
  return p => { const rep = finnRep(R, p); if (rep) return { rep }; const g = aar.get(`${normName(p.fornavn).split(' ')[0]}|${normName(p.etternavn).split(' ').at(-1)}|${String(p.fodselsdato).slice(0, 4)}`); return g ? { [g[0]]: g[1] } : {}; };
}

/** Lederen (daglig leder i registeret) og styrelederen i hver etat under departementene. */
export function etatRad(e, dep, personer, kjenn) {
  const ta = kode => personer.filter(p => p.kode === kode), en = p => ({ navn: navnAv(p), ...kjenn(p) });
  return { nr: e.organisasjonsnummer, navn: etatNavn(e.navn), dep, ans: e.antallAnsatte || undefined, leder: ta('DAGL').map(en), endret: ta('DAGL')[0]?.endret || undefined, styre: ta('LEDE').map(en) };
}
/** Partiets sentrale styre. */
export function styreRad(nr, personer, kjenn) {
  const ok = personer.filter(p => p.valgtAv !== 'AREP'), ROLLE = { LEDE: 'Leder', NEST: 'Nestleder', MEDL: 'Styremedlem' }, S = ok.filter(p => ROLLE[p.kode]);
  return { nr, endret: S[0]?.endret || undefined, daglig: ok.filter(p => p.kode === 'DAGL').map(p => ({ navn: navnAv(p), ...kjenn(p) })), styre: S.map(p => ({ navn: navnAv(p), rolle: ROLLE[p.kode], ...kjenn(p) })).sort((a, b) => (a.rolle === 'Styremedlem') - (b.rolle === 'Styremedlem')) };
}

/** Hentes hver tredje dag. */
export async function fetchStyring({ reps = [], forrige = [], gov = [], log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'styring-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  if (c?.v === VERSJON && Date.now() - c.t < 3 * DAY) return c.d;
  try {
    const kjenn = gjenkjenn({ reps, forrige, gov });
    const dep = (await alleEnheter('organisasjonsform=STAT')).filter(e => /departement|statsministerens kontor/i.test(e.navn));
    const under = [];
    for (const d of dep) { const navn = etatNavn(d.navn).replace(/\s*\([^)]*\)$/, ''); under.push([d, navn]); for (const e of await alleEnheter(`overordnetEnhet=${d.organisasjonsnummer}`)) if (!under.some(([x]) => x.organisasjonsnummer === e.organisasjonsnummer)) under.push([e, navn]); }
    const etater = (await mapLimit(under, async ([e, d]) => etatRad(e, d, await getPersonRoles(e.organisasjonsnummer).catch(() => []), kjenn))).filter(x => x.leder.length || x.styre.length)
      .filter((x, i, L) => L.findIndex(y => y.navn === x.navn && y.dep === x.dep) === i); // noen etater er ført med to enheter
    const partier = {}; for (const [p, nr] of Object.entries(PARTIORG)) { const x = styreRad(nr, await getPersonRoles(nr).catch(() => []), kjenn); if (x.styre.length) partier[p] = x; }
    if (!etater.length && !Object.keys(partier).length) throw new Error('ingen roller lest');
    const d = { hentet: new Date().toISOString(), etater, partier };
    await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), d }));
    log('styring', etater.length, 'etater,', Object.keys(partier).length, 'partistyrer'); return d;
  } catch (e) { if (c?.d) return c.d; throw e; }
}
