// Hvem eier oljen og gassen på norsk sokkel? Kilde: Sokkeldirektoratet (NLOD), tabelltjenesten bak faktasidene.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson, allowHosts } from './http.js';

allowHosts([config.sokkelUrl]);
const DAY = 864e5, VERSJON = 1, TAB = { eiere: 7108, reserver: 7114, selskap: 1200, felt: 7100, invest: 7107 };
async function tabell(id, where = '1=1', felt = '*') {
  const ut = [];
  for (let o = 0; o < 20000; o += 2000) {
    const d = await getJson(`${config.sokkelUrl}/${id}/query?where=${encodeURIComponent(where)}&outFields=${felt}&returnGeometry=false&f=json&orderByFields=OBJECTID&resultRecordCount=2000&resultOffset=${o}`);
    if (!d || d.error || !Array.isArray(d.features)) throw new Error(`tabell ${id}: ${d?.error?.message || 'uventet svar'}`);
    ut.push(...d.features.map(f => f.attributes)); if (d.features.length < 2000) break;
  }
  return ut;
}
const pent = s => String(s || '').toLowerCase().replace(/(^|[\s\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const OMR = { 'north sea': 'Nordsjøen', 'norwegian sea': 'Norskehavet', 'barents sea': 'Barentshavet' }, STATUS = { producing: 'I drift', 'approved for production': 'Under utbygging', 'shut down': 'Stengt' };
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;

/** Setter tabellene sammen: felt med eiere og gjenværende ressurser (mill. Sm³ oljeekvivalenter), og selskapene samlet. */
export function settSammen({ eiere, reserver, selskap, felt, invest = [] }) {
  const nr = new Map(selskap.map(c => [c.cmpNpdidCompany, /^\d{9}$/.test(String(c.cmpOrgNumberBrReg || '').trim()) ? String(c.cmpOrgNumberBrReg).trim() : ''])), F = new Map(), C = new Map();
  for (const f of felt) F.set(f.fldNpdidField, { id: f.fldNpdidField, navn: pent(f.fldName), omr: OMR[String(f.fldMainArea || '').toLowerCase()] || '', st: STATUS[String(f.fldCurrentActivitySatus || '').toLowerCase()] || f.fldCurrentActivitySatus || '', funn: f.fldDiscoveryYear || null, op: f.cmpNpdidCompany, rest: 0, inv: 0, e: [] });
  for (const i of invest) { const f = F.get(i.fldNpdidField); if (f) f.inv = Math.round(i.fldInvestmentExpected || 0); }
  const co = (id, navn) => { if (!C.has(id)) C.set(id, { id, navn, nr: nr.get(id) || '', rest: 0, felt: 0, op: 0 }); return C.get(id); };
  const R = new Map(reserver.map(r => [`${r.fldNpdidField}|${r.cmpNpdidCompany}`, r.cmpRemainingOE || 0]));
  for (const e of eiere) { const f = F.get(e.fldNpdidField); if (!f || !(e.fldCompanyShare > 0)) continue; const c = co(e.cmpNpdidCompany, e.cmpLongName), v = R.get(`${e.fldNpdidField}|${e.cmpNpdidCompany}`) || 0; f.e.push([c, r2(e.fldCompanyShare)]); f.rest += v; c.rest += v; c.felt++; if (f.op === c.id) c.op++; }
  const selskaper = [...C.values()].sort((a, b) => b.rest - a.rest || b.felt - a.felt), ix = new Map(selskaper.map((c, i) => [c.id, i]));
  const alle = [...F.values()].filter(f => f.e.length).map(f => ({ ...f, op: ix.get(f.op) ?? null, rest: r2(f.rest), inv: f.inv || undefined, e: f.e.sort((a, b) => b[1] - a[1]).map(([c, s]) => [ix.get(c.id), s]) })).sort((a, b) => b.rest - a.rest || a.navn.localeCompare(b.navn, 'nb'));
  const dato = Math.max(0, ...reserver.map(r => r.cmpDateOffResEstDisplay || 0));
  return { sum: r2(selskaper.reduce((a, c) => a + c.rest, 0)), per: dato ? new Date(dato).toISOString().slice(0, 10) : '', selskaper: selskaper.map(({ id, ...c }) => ({ ...c, rest: r2(c.rest) })), felt: alle };
}
/** Hentes én gang i uken. */
export async function fetchSokkel({ log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'sokkel-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  if (c?.v === VERSJON && Date.now() - c.t < 7 * DAY) return c.d;
  try {
    const [eiere, reserver, selskap, felt, invest] = [await tabell(TAB.eiere, 'fldLicenseeTo IS NULL'), await tabell(TAB.reserver), await tabell(TAB.selskap, '1=1', 'OBJECTID,cmpNpdidCompany,cmpLongName,cmpOrgNumberBrReg'), await tabell(TAB.felt, '1=1', 'OBJECTID,fldNpdidField,fldName,fldMainArea,fldCurrentActivitySatus,fldDiscoveryYear,cmpNpdidCompany'), await tabell(TAB.invest).catch(() => [])];
    const d = settSammen({ eiere, reserver, selskap, felt, invest }); if (!d.felt.length) throw new Error('ingen felt lest');
    d.hentet = new Date().toISOString(); await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), d }));
    log('sokkelen', d.felt.length, 'felt,', d.selskaper.length, 'selskaper'); return d;
  } catch (e) { if (c?.d) return c.d; throw e; }
}
