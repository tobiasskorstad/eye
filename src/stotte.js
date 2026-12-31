// Støtte fra det offentlige til bedrifter. Kilde: Støtteregisteret (Brønnøysundregistrene, NLOD 2.0).
// Hele datasettet er én CSV-fil i UTF-16 med over en halv million linjer. Den leses linje for linje og summeres her.
// Registeret har også privatpersoner (med fødselsdato) og enkeltpersonforetak, som ofte bærer eierens navn. De tas aldri
// med: bare mottakere som helt klart er et selskap eller en organisasjon, lagres.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { fetchRaw, allowHosts } from './http.js';
import { FORNAVN } from './paavirkning.js';

allowHosts([config.stotteUrl]);
const DAY = 864e5, VERSJON = 1;
/** Støtten er av ulikt slag og kan ikke legges sammen: et tilskudd er penger, en garanti er bare et løfte. */
export const GRUPPER = ['tilskudd', 'skatt', 'garanti', 'annet'];
const gruppe = s => (/^(?:tilskudd|rentesubsid)/i.test(s) ? 0 : /skatte|avgift/i.test(s) ? 1 : /garanti/i.test(s) ? 2 : 3);

/** «"a";"b"» → ['a', 'b']. Alle felt i filen har anførselstegn. */
export function felt(l) { const s = l.replace(/\r$/, '').trim(); return s.length < 2 ? [] : s.slice(1, -1).split('";"').map(x => x.replace(/""/g, '"').trim()); }
const tall = s => Math.round(Number(String(s || '').replace(/\s/g, '').replace(',', '.')) || 0);
const iso = s => { const m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const SMA = new Set('og i på for av til fra med ved mot under den det de en et og'.split(' '));
/** STORE BOKSTAVER → vanlig skrift, men selskapsformer og korte forkortelser beholdes. */
export const pent = s => String(s || '').replace(/\s+/g, ' ').trim().split(' ').map((w, i) => (/^\(?(AS|ASA|SA|ANS|DA|KS|SF|IKS|HF|RHF|KF|NUF|AB|BA|STI|SE|IL|IF|BBL|DNB|NRK|TV|NTE|BKK|OBOS|SIVA|ENOVA|SAS|BMW|GE|AF|ISS|ABB|IBM|CGI|IKM|COWI|ASKO|IKEA)\)?$/.test(w) || /\d/.test(w) || (w.length <= 4 && !/[AEIOUYÆØÅ]/.test(w) && w.length > 1) ? (w === 'ENOVA' ? 'Enova' : w === 'SIVA' ? 'Siva' : w)
  : i && SMA.has(w.toLowerCase()) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-/(.&"«'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()))).join(' ');

const FAST = /(?<![\p{L}])(AS|ASA|A\/S|NUF|RHF|IKS|KOMMUNE|FYLKESKOMMUNE|LIMITED|GMBH)(?![\p{L}])/u, SIST = /\s(SA|ANS|DA|KS|SF|HF|KF|AB|BA|STI|SE|LTD|PLC|BV|INC|APS|IL|IF|FK|UL|SK|BBL|BRL)\.?$/u;
// Uten selskapsform godtas bare ord som ikke brukes av enkeltpersonforetak. «Klinikk», «skole», «senter» og «teater» gjør det:
// der står ofte eierens navn i firmanavnet.
const LAG = /forbund|forening|foreining|(?<![\p{L}])lag(?![\p{L}])|\p{L}{3,}lag(et)?(?![\p{L}])|klubb(en)?(?![\p{L}])|menighet|sokn(?![\p{L}])|stiftelse|stiftinga?(?![\p{L}])|korps(et)?(?![\p{L}])|universitet|høgskole|høyskole|direktorat|speider|samfunnshus|grendehus|ungdomshus|bygdehus|(?<![\p{L}])4h(?![\p{L}])|idretts|krets(?![\p{L}])|samskipnad|organisasjon|røde kors|mental helse|frivilligsentral|normisjon|folkeakademi|folkehjelp|sparebank|misjonskirke|folkehøgsk|statens vegvesen/iu;
const EIER = /(?<![\p{L}])v\/|(?<![\p{L}])v\.\s|\p{Lu}{4,}.*\s\p{Lu}\p{Ll}+/u; // «KLINIKKEN V/KARI NORDMANN» og «KLINIKKEN Kari Nordmann»
const YRKE = /klinikk|naprapat|kiroprakt|fysioter|terapeut|tannlege|advokat|frisør|akupunkt/iu;
/** «LANDSLAGET KARI NORDMANN» og «VATSLAG KARI»: et fornavn som siste ord eller foran et etternavn. Stiftelser er ofte oppkalt etter noen. */
const harPerson = s => { if (/stiftelse|minne|borettslag/i.test(s)) return false; const w = s.toLowerCase().split(/[\s,&]+/).filter(Boolean); return w.some((x, i) => i && FORNAVN.has(x.split('-')[0]) && (w[i + 1] ? i + 1 >= w.length - 1 && !LAG.test(w[i + 1]) : w.length === 2 && !/(et|en)$/.test(w[0]))); };
/** Sant når mottakeren helt klart er et selskap eller en organisasjon, ikke et enkeltpersonforetak. */
export const erSelskap = navn => { const t = String(navn || '').trim(), s = t.toUpperCase(); if (!s) return false; return FAST.test(s) || SIST.test(s) || (LAG.test(s) && !EIER.test(t) && !/(?<![\p{L}])V\//u.test(s) && !YRKE.test(s) && !harPerson(s)); };

/** Summerer linje for linje. kjent: Map org.nr. → navn for selskaper nettstedet allerede viser. */
export function samler({ kjent = new Map(), ordninger = new Map() } = {}) {
  const G = [], Gi = new Map(), H = [], Hi = new Map(), M = new Map(), aar = {}; let ix = null, n = 0, privat = 0, utenfor = 0, dobbelt = 0;
  const idx = (L, I, k) => { if (!I.has(k)) { I.set(k, L.length); L.push(k); } return I.get(k); };
  return {
    linje(l) {
      const c = felt(l); if (c.length < 20) return;
      if (!ix) { const i = k => c.findIndex(x => x.replace(/^\uFEFF?"?/, '') === k); ix = { status: i('Status'), nr: i('Organisasjonsnummer støttemottaker'), fodt: i('Fødselsdato støttemottaker'), navn: i('Navn støttemottaker'), giver: i('Navn støttegiver'), d: i('Tildelingsdato'), b: i('Tildelt beløp'), cur: i('Tildelt beløp valuta'), fra: i('Beløpsintervall fra beløp'), til: i('Beløpsintervall til beløp'), formal: i('Formål'), inst: i('Støtteinstrument'), ord: i('Tilknyttet støtteordning') };
        const m = Object.entries(ix).find(([, v]) => v < 0); if (m) throw new Error(`Støtteregisteret mangler kolonnen ${m[0]}`); return; }
      n++;
      const nr = c[ix.nr], navn = c[ix.navn]; if (c[ix.fodt] || !/^\d{9}$/.test(nr)) { privat++; return; }
      if (/annull|slettet|ulovlig/i.test(c[ix.status])) return;
      let m = M.get(nr); if (!m) { m = { navn: kjent.get(nr) || pent(navn), ok: kjent.has(nr) || erSelskap(navn), s: [0, 0, 0, 0], n: 0, iv: 0, r: new Map() }; M.set(nr, m); }
      if (!m.ok) { utenfor++; return; }
      const g = gruppe(c[ix.inst]), d = iso(c[ix.d]), b = !c[ix.cur] || c[ix.cur] === 'NOK' ? tall(c[ix.b]) : 0, fra = b ? 0 : tall(c[ix.fra]), til = b ? 0 : tall(c[ix.til]);
      const gi = idx(G, Gi, pent(c[ix.giver]) || 'Ikke oppgitt'), hi = idx(H, Hi, ordninger.get(c[ix.ord]) || c[ix.formal] || ''), k = `${d}|${gi}|${hi}|${g}|${b}|${fra}`;
      const f = m.r.get(k); if (f) { f[7]++; if (b >= 1e7) { dobbelt++; return; } } else m.r.set(k, [d, gi, hi, g, b, fra, til, 1]); // store, helt like linjer er samme tildeling ført to ganger
      m.n++; m.s[g] += b; if (!b && fra) m.iv++;
      const y = d.slice(0, 4), a = aar[y] ||= [0, 0, 0, 0, 0]; a[g] += b; a[4]++;
    },
    ferdig({ grense = 2e6, maks = 12 } = {}) {
      const sum = m => m.s[0] + m.s[1] + m.s[2] + m.s[3], ok = [...M].filter(([, m]) => m.ok && m.n);
      const gs = G.map(() => [0, 0, 0, 0, 0]), hs = H.map(() => [0, 0, 0, 0, 0]), hg = H.map(() => new Map());
      for (const [, m] of ok) for (const r of m.r.values()) { const b = r[4] >= 1e7 ? r[4] : r[4] * r[7]; gs[r[1]][r[3]] += b; gs[r[1]][4]++; hs[r[2]][r[3]] += b; hs[r[2]][4]++; hg[r[2]].set(r[1], (hg[r[2]].get(r[1]) || 0) + (r[3] ? b / 1e6 : b)); } // den som gir tilskudd, går foran
      const rad = r => { const x = r.slice(0, 5); if (r[5] || r[6] || r[7] > 1) x.push(r[5], r[6]); if (r[7] > 1) x.push(r[7]); return x; };
      const alle = Object.fromEntries(ok.map(([nr, m]) => [nr, [m.s, m.n, m.iv, [...m.r.values()].sort((a, b) => b[4] - a[4] || b[5] - a[5] || b[0].localeCompare(a[0])).slice(0, maks).map(rad)]]));
      const mott = ok.filter(([nr, m]) => sum(m) >= grense || kjent.has(nr)).sort((a, b) => b[1].s[0] - a[1].s[0] || sum(b[1]) - sum(a[1])).map(([nr, m]) => { const g = new Map(); for (const r of m.r.values()) if (!r[3]) g.set(r[1], (g.get(r[1]) || 0) + (r[4] >= 1e7 ? r[4] : r[4] * r[7])); const [gi, gb] = [...g].sort((a, b) => b[1] - a[1])[0] || []; return [nr, m.navn, ...m.s.map(x => Math.round(x / 1e3)), m.n, m.iv, ...(gb ? [gi, Math.round(gb / 1e3)] : [])]; }); // de to siste: hvem som ga mest i tilskudd, og hvor mye
      const giver = G.map((navn, i) => [navn, ...gs[i]]), hva = H.map((navn, i) => [navn, [...hg[i]].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0, ...hs[i]]);
      return { oversikt: { n, privat, utenfor, dobbelt, mottakere: ok.length, grense, aar, giver, hva, mott }, alle };
    },
  };
}

async function linjer(url, paa) {
  const res = await fetchRaw(url, { accept: 'text/csv' }); if (!res) throw new Error('fant ikke filen');
  const dec = new TextDecoder('utf-16le'); let rest = '';
  for await (const bit of res.body) { rest += dec.decode(bit, { stream: true }); const L = rest.split('\n'); rest = L.pop(); for (const l of L) if (l) paa(l); }
  rest += dec.decode(); if (rest.trim()) paa(rest);
}
/** Laster ned registeret hver tredje dag. Returnerer oversikten; radene per selskap ligger i data/stotte-cache.json. */
export async function fetchStotte({ kjent = new Map(), log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'stotte-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  if (c?.v === VERSJON && Date.now() - c.t < 3 * DAY) return c.oversikt;
  try {
    const ordninger = new Map(); let o = null;
    await linjer(`${config.stotteUrl}/nb/oppslag/stoetteordning/totalbestand/csv`, l => { const x = felt(l); if (!o) { o = x.indexOf('Norsk navn støtteordning'); return; } if (o > 0 && /^\d+$/.test(x[0]) && x[o]) ordninger.set(x[0], x[o]); }).catch(() => { });
    const S = samler({ kjent, ordninger }); await linjer(`${config.stotteUrl}/nb/oppslag/stoettetildeling/totalbestand/csv`, l => S.linje(l));
    const r = S.ferdig(); if (!r.oversikt.mottakere) throw new Error('ingen tildelinger lest');
    r.oversikt.hentet = new Date().toISOString();
    await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), ...r }));
    log('støtteregisteret', r.oversikt.n, 'tildelinger,', r.oversikt.mottakere, 'selskaper,', r.oversikt.mott.length, 'i oversikten'); return r.oversikt;
  } catch (e) { if (c?.oversikt) return c.oversikt; throw e; }
}
/** Radene per selskap, delt på de to siste sifrene i org.nr. så nettleseren bare henter det den trenger. */
export async function delt(dir = config.dataDir) {
  let c = null; try { c = JSON.parse(await fs.readFile(path.join(dir, 'stotte-cache.json'), 'utf8')); } catch { return null; }
  const ut = {}; for (const [nr, x] of Object.entries(c.alle || {})) (ut[nr.slice(-2)] ||= {})[nr] = x; return ut;
}
