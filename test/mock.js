// Mock av Stortinget, interesseregisteret og Brreg, med samme JSON-formater som de ekte API-ene.
// Bygget fra et ekte øyeblikksbilde (test/fixtures) slik at testene ligner virkeligheten.
import http from 'node:http';
import fs from 'node:fs';
import PDFDocument from 'pdfkit';

const load = f => fs.readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');
const F = new Function(load('data.js') + load('reg.js') + load('co.js') + '; return {REPS,FIX,PARTI,KOM,REG,TRADES,COS}')();

const msDate = (y, m = 6, d = 15) => `/Date(${Date.UTC(y, m - 1, d, 11)}+0100)/`;
const split = navn => { const p = navn.split(' '); return { fornavn: p.slice(0, -1).join(' '), etternavn: p.at(-1) }; };

export const reps = F.REPS.map(r => {
  const f = F.FIX[r[0]];
  return { id: r[0], navn: r[1], ...split(r[1]), parti: r[2], fylke: r[3], kom: r[4] ? r[4].split('|') : [], fodt: r[5], vara: !!r[7],
    per: f ? f[0] : r[8], forst: f ? f[1] : r[9], utd: (f && f[2]) || r[10], yrke: (f && f[3]) || r[11], q: r[12], top: r[13] };
});
export const birth = id => { const r = reps.find(x => x.id === id); return `${r.fodt}-06-15`; };

/* ---------- Stortinget ---------- */
function dagens() {
  return { dagensrepresentanter_liste: reps.map(r => ({
    id: r.id, fornavn: r.fornavn, etternavn: r.etternavn, foedselsdato: msDate(r.fodt), kjoenn: 1, vara_representant: r.vara,
    parti: { id: r.parti, navn: F.PARTI[r.parti] }, fylke: { id: 'X', navn: r.fylke },
    komiteer_liste: r.kom.map(k => ({ id: k, navn: F.KOM[k] })),
  })) };
}
function questions(ses, type) {
  if (ses !== '2026-2027' || type !== 'skriftligesporsmal') return { sporsmal_liste: [] };
  const list = []; let id = 130000;
  for (const r of reps) {
    const tops = (r.top || '').split('|').filter(Boolean).map(x => x.split(':'));
    for (const [dep, n] of tops) for (let i = 0; i < Number(n); i++) {
      list.push({ id: id++, sporsmal_fra: { id: r.id }, sporsmal_til_minister_tittel: dep + 'ministeren',
        datert_dato: msDate(2026, 1 + (i % 11), 1 + (i % 27)), tittel: `Spørsmål ${i + 1} fra ${r.navn} om ${dep}sektoren?` });
    }
  }
  return { sesjon_id: ses, sporsmal_liste: list };
}
function bio(id) {
  const r = reps.find(x => x.id === id);
  if (!r || id === 'TIM') return null; // én manglende biografi tester advarsler
  const per = Array.from({ length: r.per }, (_, i) => ({ stortingsperiode_id: `${(r.forst || 2025) + 4 * i}-${(r.forst || 2025) + 4 * i + 4}` }));
  const uy = [];
  if (r.utd) uy.push({ type: '10', navn: r.utd.replace(/\s*\(.*$/, ''), fra_aar: 2000, til_aar: 2004 });
  if (r.yrke) uy.push({ type: '20', navn: r.yrke.replace(/\s*\(.*$/, ''), fra_aar: 2005, til_aar: -1 });
  return { person_id: id, stortingsperiode_kodet_liste: per, utdanning_yrke_kodet_liste: uy };
}

/* ---------- Interesseregister (PDF) ---------- */
const PDF_PATH = '/globalassets/pdf/verv-og-okonomiske-interesser/arkiv_2026-2027/pr-13-november-2026.pdf';
const LAB = { 2: 'Styreverv mv.', 3: 'Selvstendig næring', 4: 'Lønnet stilling m.v.', 7: 'Økonomisk støtte', 8: 'Eiendom i næring', 9: 'Selskapsinteresser', '9a': 'Gjeld i næringsvirksomhet', 11: 'Gaver' };
const wrap = (s, n = 95) => { const out = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; } if (line) out.push(line); return out; };

export function registerLines() {
  const lines = ['Register', 'For stortingsrepresentantenes verv og økonomiske interesser', '§ 2. Verv i private eller offentlige selskapers styrende organer.', 'Representanter'];
  let page = 5;
  const sorted = [...reps].sort((a, b) => a.etternavn.localeCompare(b.etternavn, 'nb'));
  for (const r of sorted) {
    lines.push(`${r.etternavn}, ${r.fornavn} (${r.parti}, ${r.fylke})`);
    const e = { ...(F.REG[r.id] || {}) };
    if (r.id === 'ALFAND') e['3'] = '50% eier av Egeland & Andersen Holding AS sammen med kona Nina Bø Egeland';
    if (r.id === 'DHO') e['8'] = 'En eiendom i Lødingen kommune (Gnr. 28/Brn. 23) Solvegen 6, 8410 Lødingen benyttes til utleie.';
    if (e.ingen) lines.push('Har ingen registreringspliktige interesser');
    for (const k of ['2', '3', '4', '7', '8', '9', '9a', '11']) {
      if (!e[k]) continue;
      const w = wrap(`§${k} ${LAB[k]} ${e[k].replace(/ …$/, '')}`);
      lines.push(...w);
      if (k === '9') {
        const tr = F.TRADES.filter(t => t[0] === r.id);
        if (tr.length) {
          lines.push('Enkelttransaksjoner', 'Dato Kjøp/Salg Selskapsnavn Ansvarsform Eierandel (%) Antall Verdi (NOK)');
          for (const t of tr) lines.push(`${t[1].split('-').reverse().join('.')} ${t[2] === 'K' ? 'Kjøp' : t[2] === 'S' ? 'Salg' : 'Uspesifisert'} ${t[3]} ASA ${t[4]} ${t[5]},5`);
        }
      }
    }
    if (e.r) lines.push(`§10 Utenlandsreiser - 1.-3. mars 2024, Belgia, Organisasjon`);
    if (r.id === 'JUNGRU') lines.push('§15 Andre forhold Familiebedrift eies av onkelen min Thom Erik Gruer.');
    if (lines.length % 40 === 0) lines.push(`${page++} Ajourført pr. 13. november 2026`);
  }
  return lines;
}
let pdfCache;
function registerPdf() {
  if (pdfCache) return Promise.resolve(pdfCache);
  return new Promise(resolve => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(pdfCache = Buffer.concat(chunks)));
    doc.fontSize(8);
    for (const l of registerLines()) doc.text(l, { lineBreak: false, width: 520 }).moveDown(0.15);
    doc.end();
  });
}

/* ---------- Brreg ---------- */
const norm = s => s.toUpperCase().replace(/[^A-Z0-9ÆØÅ&]/g, ' ').replace(/\s+/g, ' ').trim();
const enhet = c => ({
  organisasjonsnummer: c[0], navn: c[1].toUpperCase(), organisasjonsform: { kode: c[2], beskrivelse: c[2] },
  forretningsadresse: { kommune: c[3].toUpperCase() }, naeringskode1: { beskrivelse: c[4] },
  harRegistrertAntallAnsatte: c[5] > 0, antallAnsatte: c[5] > 0 ? c[5] : undefined,
  stiftelsesdato: `${c[6]}-01-01`, konkurs: c[7].includes('K'), underAvvikling: c[7].includes('V'),
});
function roller(c) {
  const persons = [];
  if (c[10]) for (const x of c[10].split(';')) {
    const [id, roles] = x.split(':'); const r = reps.find(y => y.id === id);
    for (const ro of roles.split('/')) persons.push({ person: { fodselsdato: birth(id), navn: { fornavn: r.fornavn, etternavn: r.etternavn } }, type: { beskrivelse: ro }, avregistrert: false });
  }
  persons.push({ person: { fodselsdato: '1970-01-01', navn: { fornavn: 'Privat', etternavn: 'Person' } }, type: { beskrivelse: 'Styremedlem' }, avregistrert: false });
  return { rollegrupper: [{ type: { beskrivelse: 'Styre' }, roller: persons }] };
}

/* ---------- bilder og Wikipedia ---------- */
export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(900, 7), Buffer.from([0xff, 0xd9])]);
export const WIKI_TEXT = 'Jonas Gahr Støre (født 25. august 1960 i Oslo) er en norsk politiker fra Arbeiderpartiet og statsminister.';
function wiki(lang, titles) {
  const base = `http://${'127.0.0.1'}`; // erstattes ikke: bildeadressen settes av testen via WIKI_UPLOAD
  const pages = titles.map(t => t === 'Jonas Gahr Støre' && lang === 'no' ? { title: t, extract: WIKI_TEXT, description: 'norsk politiker', thumbnail: { source: (process.env.WIKI_UPLOAD || base) + 'x.jpg' }, pageimage: 'Støre.jpg' }
    : t === 'Anders Opedal' && lang === 'no' ? { title: t, extract: 'Anders Opedal (født 1968) er en norsk ingeniør og næringslivsleder.', description: 'norsk næringslivsleder', thumbnail: { source: (process.env.WIKI_UPLOAD || base) + 'x.jpg' }, pageimage: 'Opedal.jpg' }
    : t === 'Haagen Poppe' ? { title: t, extract: 'Haagen Poppe kan vise til flere personer.', pageprops: { disambiguation: '' } }
    : { title: t, missing: true });
  return { query: { pages } };
}

/* ---------- Støtteregisteret (CSV i UTF-16) og Sokkeldirektoratet ---------- */
/* ---------- Norads fil over bistandsavtaler (IATI) ---------- */
// Formatet er sjekket mot ekte avtaler 28.12.2026. Beløpene og personnavnet er oppdiktet.
const iati = ({ id, t, om, land, reg = '998', sek, ct = 1, hjelp = 'C01', giver = ['NO-BRC-971277882', 'Norad - Norwegian Agency for Development Cooperation'], p, aar }) => `<iati-activity default-currency="NOK" last-updated-datetime="2026-06-10T00:00:00" xml:lang="en">
<iati-identifier>NO-BRC-971277882-${id}</iati-identifier><reporting-org ref="NO-BRC-971277882" type="10"><narrative>Norad - Norwegian Agency for Development Cooperation</narrative></reporting-org>
<title><narrative>${t}</narrative></title><description type="1"><narrative>${om || t}</narrative></description><participating-org role="1" type="10"><narrative>Norwegian Government</narrative></participating-org><participating-org ref="${giver[0]}" role="3" type="10"><narrative>${giver[1]}</narrative></participating-org>
${p.map(([n, k, ty]) => `<participating-org role="4" type="${ty}" crs-channel-code="${k}"><narrative>${n}</narrative></participating-org>`).join('')}<activity-status code="2" />${land ? `<recipient-country code="${land}" percentage="100" />` : `<recipient-region code="${reg}" percentage="100" />`}
<sector vocabulary="1" code="${sek}" percentage="100" /><collaboration-type code="${ct}" /><default-aid-type vocabulary="1" code="${hjelp}" />${Object.entries(aar).map(([y, b]) => `<budget type="1" status="1"><period-start iso-date="${y}-01-01" /><period-end iso-date="${y}-12-31" /><value currency="NOK" value-date="${y}-01-01">${b}</value></budget>`).join('')}</iati-activity>`;
export const noradXml = () => `<?xml version="1.0" encoding="UTF-8"?>\n<iati-activities version="2.03" generated-datetime="2026-06-10T00:00:00">${[
  { id: 'UKR-22/0012', t: 'Ukraine Relief &amp; Recovery Trust Fund', om: 'Keeps basic services running.', land: 'UA', sek: 43010, hjelp: 'B032', p: [['IBRD - International Bank for Reconstruction and Development', 44001, 40], ['IBRD - International Bank for Reconstruction and Development', 44001, 40]], aar: { 2022: 1e9, 2023: 2e9, 2024: 2e9, 2025: 2.4e9, 2026: 1e9 } },
  { id: 'MWI-23/0001', t: 'Health personnel', om: 'Training of nurses.', land: 'MW', sek: 12281, giver: ['NO-BRC-972417920-1', 'Norwegian Ministry of Foreign Affairs - Embassies'], p: [['Kirkens Nødhjelp', 22000, 22], ['Malawi Ministry of Health', 12000, 10]], aar: { 2023: 40e6, 2024: 50e6, 2025: 60e6, 2027: 20e6 } },
  { id: 'JD2025-3', t: 'Refugees in Norway', sek: 93010, hjelp: 'H02', giver: ['NO-BRC-972417831', 'Norwegian Ministry of Justice and Public Security'], p: [['JD', 11000, 15], ['UDI', 11000, 15]], aar: { 2025: 5e8 } },
  { id: 'QZA-22/0100', t: 'UNDP core', sek: 99810, ct: 2, hjelp: 'B021', giver: ['NO-BRC-972417920', 'Norwegian Ministry of Foreign Affairs'], p: [['UNDP - UN Development Programme', 41114, 40]], aar: { 2023: 9e8, 2024: 9e8, 2025: 7e8 } },
  { id: 'QZA-24/0009', t: 'Scholarship', om: 'Scholarship', land: 'MW', sek: 11420, hjelp: 'E01', p: [['Tuva Testmannsen', 60000, 70]], aar: { 2025: 250000 } },
  { id: 'MWI-05/0038', t: 'Old programme', land: 'MW', sek: 15113, p: [['Anti Corruption Bureau (MWI)', 12000, 15]], aar: { 2007: 1775000 } },
].map(iati).join('\n')}</iati-activities>`;

export const stotteCsv = rader => Buffer.from('\uFEFF' + rader.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n') + '\n', 'utf16le');
const SH = ['Støttetiltaksnummer', 'Mottatt dato', 'Endret dato', 'Status', 'Støttetiltakstype', 'Organisasjonsnummer støttemottaker', 'Fødselsdato støttemottaker', 'Navn støttemottaker', 'Organisasjonsnummer spesifisert støttemottaker', 'Navn spesifisert støttemottaker', 'Organisasjonsnummer støttegiver', 'Navn støttegiver', 'Tildelingsdato', 'Tildelt beløp', 'Tildelt beløp valuta', 'Beløpsintervall fra beløp', 'Beløpsintervall til beløp', 'Beløpsintervall valuta', 'Statsstøttekategori', 'Primærrettslig grunnlag', 'Artikkel', 'Retningslinje ESA', 'Formål', 'Støtteinstrument', 'Næring', 'Region', 'Størrelse støttemottaker', 'Spesifisert støtte', 'Tilknyttet støtteordning'];
const st = (id, nr, navn, giver, d, b, inst, ordning, x = {}) => [id, '01.12.2026', '01.12.2026', x.status || 'Registrert', 'Støttetildeling med statsstøtte', nr, x.fodt || '', navn, '', '', '983609155', giver, d, b, b ? 'NOK' : '', x.fra || '', x.til || '', x.fra ? 'EUR' : '', '', '', '', '', x.formal || 'Miljøbeskyttelse', inst, '', '', '', '', ordning];
export const STOTTE = [SH,
  st('1', '923609016', 'EQUINOR ASA', 'ENOVA SF', '20.08.2019', '2329800000,00', 'Tilskudd', '1000000011'),
  st('2', '923609016', 'EQUINOR ASA', 'ENOVA SF', '20.08.2019', '2329800000,00', 'Tilskudd', '1000000011'), // ført to ganger
  st('3', '923609016', 'EQUINOR ASA', 'SKATTEETATEN', '31.12.2025', '1005486709,00', 'Skatte- eller avgiftsfordel', '9', { formal: 'Støtte i form av skattereduksjoner' }),
  st('4', '913054210', 'SMITE AS', 'INNOVASJON NORGE', '12.03.2026', '3000000,00', 'Tilskudd', '9'),
  st('5', '913054210', 'SMITE AS', 'SKATTEETATEN', '31.12.2021', '', 'Skatte- eller avgiftsfritak', '9', { fra: '500000,00', til: '1000000,00' }),
  st('6', '', 'HEMMELIG BONDE', 'INNOVASJON NORGE', '12.03.2026', '9000000,00', 'Tilskudd', '9', { fodt: '01.01.1970' }),
  st('7', '982786940', 'HANS OLE HEMMELIGSEN', 'ENOVA SF', '12.03.2026', '8000000,00', 'Tilskudd', '9'),
  st('8', '911111111', 'OSLO "NYE" TEATER AS', 'KULTURDIREKTORATET', '02.02.2026', '5000000,00', 'Garanti', '9')];
const SOKKEL = {
  7108: [{ OBJECTID: 1, fldNpdidField: 1, cmpNpdidCompany: 10, fldName: 'TROLL', cmpLongName: 'Equinor Energy AS', fldCompanyShare: 30.58 }, { OBJECTID: 2, fldNpdidField: 1, cmpNpdidCompany: 11, fldName: 'TROLL', cmpLongName: 'Petoro AS', fldCompanyShare: 69.42 }],
  7114: [{ OBJECTID: 1, fldNpdidField: 1, cmpNpdidCompany: 10, cmpRemainingOE: 176, cmpDateOffResEstDisplay: Date.UTC(2025, 11, 31) }, { OBJECTID: 2, fldNpdidField: 1, cmpNpdidCompany: 11, cmpRemainingOE: 400, cmpDateOffResEstDisplay: Date.UTC(2025, 11, 31) }],
  1200: [{ cmpNpdidCompany: 10, cmpLongName: 'Equinor Energy AS', cmpOrgNumberBrReg: '990888213' }, { cmpNpdidCompany: 11, cmpLongName: 'Petoro AS', cmpOrgNumberBrReg: '983382355' }],
  7100: [{ fldNpdidField: 1, fldName: 'TROLL', fldMainArea: 'North sea', fldCurrentActivitySatus: 'Producing', fldDiscoveryYear: 1979, cmpNpdidCompany: 10 }, { fldNpdidField: 2, fldName: 'FRIGG', fldMainArea: 'North sea', fldCurrentActivitySatus: 'Shut down', cmpNpdidCompany: 10 }],
  7107: [{ fldNpdidField: 1, fldInvestmentExpected: 1200 }] };

/* ---------- ledere, partistyrer, kontrakter og statsrådenes kalender ---------- */
const pers = (kode, fornavn, etternavn, x = {}) => ({ type: { kode, beskrivelse: kode }, person: { fodselsdato: x.f || '1961-02-03', navn: { fornavn, etternavn } }, fratraadt: !!x.ut, ...(x.av ? { valgtAv: { kode: x.av } } : {}) });
const STYRING = {
  972417807: [{ sistEndret: '2024-01-02', roller: [pers('DAGL', 'Ellen', 'Testråd')] }],
  974761076: [{ sistEndret: '2026-11-26', roller: [pers('DAGL', 'Nina', 'Testdirektør'), pers('DAGL', 'Gammel', 'Direktør', { ut: 1 })] }, { sistEndret: '2026-01-02', roller: [pers('KONT', 'Kontakt', 'Person')] }],
  971526920: [{ sistEndret: '2025-05-05', roller: [pers('LEDE', 'Styre', 'Leder'), pers('MEDL', 'Vanlig', 'Medlem')] }],
  971526939: [{ sistEndret: '2026-11-16', roller: [pers('MEDL', 'Kari', 'Partistyre'), pers('LEDE', 'Jonas Gahr', 'Støre', { f: '1960-06-15' }), pers('VARA', 'Vara', 'Medlem'), pers('MEDL', 'Ansatt', 'Valgt', { av: 'AREP' })] }] };
const TED = [
  { 'publication-number': '900692-2026', 'publication-date': '2026-12-24+01:00', 'title-proc': { eng: ['Service of smoke hatches'], nor: ['Service på røykluker'] }, 'buyer-name': { eng: ['Statsbygg'] }, 'buyer-identifier': ['971278374'], 'winner-name': { eng: ['Smite AS'] }, 'winner-identifier': ['913054210'], 'result-value-notice': '2500000', 'result-value-cur-notice': 'NOK' },
  { 'publication-number': '900001-2026', 'publication-date': '2026-11-02+01:00', 'title-proc': { nor: ['Rammeavtale tolketjenester'] }, 'buyer-name': { nor: ['OSLO KOMMUNE'] }, 'buyer-identifier': ['NO 958 935 420 MVA'], 'winner-name': { nor: ['Smite AS', 'SMITE AS', 'Ola Hemmelig Tolk', 'Tolk Norge AS'] }, 'winner-identifier': ['913054210', '913054210', '999888777', '988877766'], 'result-value-notice': '90000000', 'result-value-cur-notice': 'NOK', 'framework-agreement-lot': ['fa-mix'] },
  { 'publication-number': '900003-2026', 'publication-date': '2026-10-05+01:00', 'title-proc': { eng: ['Car &amp; sharing'] }, 'buyer-name': { eng: ['Statsbygg'] }, 'winner-name': { eng: ['Smite AS (hovedenhet)'] }, 'winner-identifier': ['913054210'], 'result-value-notice': '9800000000', 'result-value-cur-notice': 'NOK', 'BT-271-Procedure': '9800000' },
  { 'publication-number': '900002-2026', 'publication-date': '2026-10-02+01:00', 'title-proc': { nor: ['Uten vinner'] }, 'buyer-name': { nor: ['Statsbygg'] } }];
TED[0] = { ...TED[0], 'classification-cpv': ['50700000', '50700000', '45343000'], 'procedure-identifier': 'proc-1', 'contract-conclusion-date': ['2026-12-20+01:00'], 'received-submissions-type-code': ['tenders', 't-sme'], 'received-submissions-type-val': [1, 1] };
const TEDK = [
  { 'publication-number': '800001-2026', 'publication-date': '2026-10-01+02:00', 'title-proc': { nor: ['Service på røykluker'] }, 'buyer-name': { nor: ['Statsbygg'] }, 'buyer-identifier': ['971278374'], 'deadline-receipt-tender-date-lot': ['2026-11-01+01:00'], 'procedure-identifier': 'proc-1', 'duration-period-value-lot': ['24'], 'duration-period-unit-lot': ['MONTH'], 'renewal-maximum-lot': [2] },
  { 'publication-number': '800002-2026', 'publication-date': '2026-12-01+01:00', 'title-proc': { nor: ['Renhold av skoler'] }, 'buyer-name': { nor: ['Oslo kommune v/ Kari Hemmeligsen'] }, 'buyer-identifier': ['958935420'], 'deadline-receipt-tender-date-lot': ['2099-01-15+01:00'], 'procedure-identifier': 'proc-2', 'classification-cpv': ['90911200'], 'estimated-value-proc': 12000000, 'estimated-value-cur-proc': 'NOK', 'document-url-lot': ['https://eks.example/anbud/2'] }];
const KALENDER = [['Statsministeren møter Tverga og NHO', 'Mon, 21 Dec 2026 00:00:00 +0100'], ['Statsministeren møter Kari Hemmeligsen', 'Fri, 18 Dec 2026 09:00:00 +0100'], ['Statsministeren er i Stortinget', 'Fri, 18 Dec 2026 09:00:00 +0100']];

/* ---------- server ---------- */
export function startMock(port = 0) {
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'); const p = u.pathname;
    const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    let m;
    if (p === '/st/dagensrepresentanter') return send(200, dagens());
    if (p === '/st/sesjoner') return send(200, { innevaerende_sesjon: { id: '2026-2027' }, sesjoner_liste: [{ id: '2024-2025' }, { id: '2025-2026' }, { id: '2026-2027' }] });
    if (p === '/st/stortingsperioder') return send(200, { innevaerende_stortingsperiode: { id: '2025-2029' } });
    if (['/st/skriftligesporsmal', '/st/sporretimesporsmal', '/st/interpellasjoner'].includes(p)) return send(200, questions(u.searchParams.get('sesjonid'), p.slice(4)));
    if (p === '/st/regjering') return send(200, { regjeringsmedlemmer_liste: [{ id: 'JGS', fornavn: 'Jonas Gahr', etternavn: 'Støre', tittel: 'Statsminister', departement: 'Statsministerens kontor', parti: { id: 'A' } }] });
    if (p === '/st/saker') return send(200, { saker_liste: [{ id: 501, status: 1, korttittel: 'Testsak om skatt', sist_oppdatert_dato: msDate(2026, 11, 20) }, { id: 502, status: 2, korttittel: 'Ubehandlet' }, { id: 503, status: 1, korttittel: 'Endringer i petroleumsskatten for Equinor og andre rettighetshavere', komite: { id: 'FINANS', navn: 'Finanskomiteen' }, emne_liste: [{ navn: 'Petroleum' }], saksordfoerer_liste: [{ id: 'MARNIL' }], henvisning: 'Prop. 12 L (2026-2027)', sist_oppdatert_dato: msDate(2026, 11, 18) }, { id: 504, status: 7, korttittel: 'Representantforslag om strengere regler for oppdrett av laks', komite: { id: 'NÆRING', navn: 'Næringskomiteen' }, emne_liste: [{ navn: 'Fiskeri' }], henvisning: 'Dokument 8:40 S (2026-2027)', sist_oppdatert_dato: msDate(2026, 11, 25) }] });
    if (p === '/st/horinger') return send(200, { horinger_liste: [{ id: 7001, skriftlig: false, horing_status: 'Avholdt', start_dato: msDate(2026, 11, 2), komite: { id: 'FINANS', navn: 'Finanskomiteen' }, horing_sak_info_liste: [{ sak_id: 503, sak_korttittel: 'Endringer i petroleumsskatten' }] },
      { id: 7002, skriftlig: true, horing_status: 'Aktiv', start_dato: msDate(2027, 1, 20), innspillsfrist: msDate(2027, 1, 20), anmodningsfrist_dato_tid: '/Date(-62135596800000)/', komite: { id: 'FINANS', navn: 'Finanskomiteen' }, horing_sak_info_liste: [{ sak_id: 504, sak_korttittel: 'Strengere regler' }] }] });
    if (p === '/st/horingsinnspill') return u.searchParams.get('horingid') === '7001' ? send(200, { horingsinnspill_liste: [{ organisasjon: 'NHO', tittel: 'Innspill', tekst: '<p>x</p>' }, { organisasjon: 'Naturvernforbundet v/leder Kari Testesen' }, { organisasjon: 'Per Privatesen' }] }) : send(500, { feilkode: 0 });
    if (p === '/st/skriftligInnspill') return send(200, { skriftlige_innspill_liste: [{ organisasjon: 'Bærum Nei til EU' }, { organisasjon: 'Kari Hemmeligsen' }] });
    if (p === '/st/moter') return send(200, { moter_liste: [{ id: 11, mote_ting: 1, mote_dato_tid: msDate(2099, 1, 5), merknad: '-Votering kl. 15.00<BR>-Møte' }, { id: -1, mote_ting: 0, mote_dato_tid: msDate(2099, 1, 6) }] });
    if (p === '/st/dagsorden') return send(200, { dagsordensak_liste: [{ sak_id: 503, dagsordensak_tekst: 'Innstilling om petroleumsskatten' }, { sak_id: -1, dagsordensak_tekst: 'Referat' }] });
    if (p === '/st/ventedesaker') return send(200, { saker_liste: [{ departement: 'Finansdepartementet', id: 1, 'måned': 'Juni', tittel: 'Revidert budsjett', type: 'Melding fra Regjeringen' }] });
    if (p === '/st/horingsprogram') return send(200, { horing_id: 7001, horingsprogram_liste: [{ horingsprogram_element_liste: [{ tekst: 'mandag 2. november' }, { tekst: 'Felles høring med 3 instanser' }, { tekst: 'NÆRINGSLIVETS HOVEDORGANISASJON (NHO);Kari Testesen, direktør' }, { tekst: 'OFFSHORE NORGE;Ola Test, rådgiver' }, { tekst: 'OLA PRIVATPERSON' }, { tekst: 'BELLONA' }] }] });
    if (p === '/st/voteringer') return send(200, { sak_votering_liste: [{ votering_id: 9000 + Number(u.searchParams.get('sakid')), personlig_votering: true, votering_tid: msDate(2026, 11, 20), votering_tema: 'Forslag nr. 1', vedtatt: true, antall_for: 2, antall_mot: 1, antall_ikke_tilstede: 0 }, { votering_id: 1, personlig_votering: false }] });
    if (p === '/st/voteringsresultat') return send(200, { voteringsresultat_liste: reps.slice(0, 4).map((r, i) => ({ representant: { id: r.id, parti: { id: r.parti } }, votering: [2, 3, 2, 1][i] })) });
    if (p === '/faktisk') return send(200, '<html><article class="x"><a href="/faktasjekk/stemmer-pastand-om-skatt/123"><h3>Faktasjekk Stemmer påstanden om skatt fra Frp?</h3></a><time datetime="2026-11-20T10:00:00Z"></time></article></html>', 'text/html');
    if (p === '/faktisk-forside') return send(200, '<html><article data-section="artikkel"><a href="https://www.faktisk.no/artikkel/falsk-profil-spredte-desinformasjon/129273"><h2>Falsk profil spredte desinformasjon i Norge</h2></a><time datetime="2026-11-25T09:00:00+01:00"></time></article><article><a href="/kommentar/noe/1"><h2>Kommentar tas ikke med her</h2></a></article></html>', 'text/html');
    if (p === '/ob/list') { const cat = u.searchParams.get('category'); return send(200, { data: { messages: cat === '1102'
      ? [{ messageId: 7001, title: 'Mandatory notification of trade', issuerName: 'Equinor ASA', issuerSign: 'EQNR', markets: ['XOSL'], publishedTime: '2026-11-25T08:00:00Z' },
        { messageId: 7003, title: 'Mandatory notification of trade', issuerName: 'Equinor ASA', issuerSign: 'EQNR', markets: ['XOSL'], publishedTime: '2026-11-23T08:00:00Z' }]
      : cat === '1002' ? [{ messageId: 7004, title: 'Half-year report', issuerName: 'Yara International ASA', issuerSign: 'YAR', markets: ['XOSL'], publishedTime: '2026-07-20T06:00:00Z' },
        { messageId: 7005, title: 'Half-year report', issuerName: 'Testvekst AS', issuerSign: 'TVEKST', markets: ['MERK'], publishedTime: '2026-08-20T06:00:00Z' },
        { messageId: 7006, title: 'Half-year report', issuerName: 'Obligasjon Finans AS', issuerSign: 'OBFIN', markets: ['XOAM'], publishedTime: '2026-08-21T06:00:00Z' }]
      : cat === '1006' ? [{ messageId: 7002, title: 'Disclosure of large shareholding', issuerName: 'Equinor ASA', issuerSign: 'EQNR', markets: ['XOSL'], publishedTime: '2026-11-24T08:00:00Z' },
        { messageId: 7007, title: 'Disclosure of large shareholding', issuerName: 'Yara International ASA', issuerSign: 'YAR', markets: ['XOSL'], publishedTime: '2026-03-24T08:00:00Z' }]
      : [] } }); }
    if (p === '/ob/message' && u.searchParams.get('messageId') === '7005') return send(200, { data: { message: { publishedTime: '2026-08-20T06:00:00Z', body: 'Testvekst reports growth.\n\nAbout Testvekst\n\nTestvekst AS develops software for Norwegian schools and municipalities, with offices in Bergen.\n\nContacts\n\nIR' } } });
    if (p === '/aqua/api/v1/licenses-overview') return send(200, u.searchParams.get('range') !== '0-99' ? [] : [
      { licenseNr: 'H-1', openLegalEntityNr: '913054210', legalEntityName: 'SMITE AS', capacity: { current: 780, unit: 'TN', type: 'MTK' }, type: { tag: 'KOMM-MATF' }, placement: { countyName: 'NORDLAND', prodAreaCode: '9' }, version: { status: 'APPROVED' } },
      { licenseNr: 'H-2', openLegalEntityNr: '913054210', legalEntityName: 'SMITE AS', capacity: { current: 780, unit: 'TN', type: 'MTK' }, type: { tag: 'KOMM-MATF' }, placement: { countyName: 'TROMS', prodAreaCode: '10' }, version: { status: 'APPROVED' } },
      { licenseNr: 'H-3', openLegalEntityNr: '999999999', legalEntityName: 'SETTEFISK AS', capacity: { current: 2, unit: 'MILL', type: 'STK' }, type: { tag: 'KOMM-SETT' }, placement: { countyName: 'NORDLAND' }, version: { status: 'APPROVED' } }]);
    if (p === '/norad/en/for-partners/aid-transparency/') return send(200, '<a href="/norad/contentassets/a/norway_organisation_file_june_2026.xml">IATI organisation file</a> <a href="/norad/contentassets/a/norway_activity_file_june_2026.xml">IATI activity report</a>', 'text/html');
    if (p === '/norad/contentassets/a/norway_activity_file_june_2026.xml') return send(200, noradXml(), 'application/xml');
    if (p === '/stotte/nb/oppslag/stoettetildeling/totalbestand/csv') return send(200, stotteCsv(STOTTE), 'text/csv');
    if (p === '/stotte/nb/oppslag/stoetteordning/totalbestand/csv') return send(200, stotteCsv([['Støttetiltaksnummer', 'Støttegivers organisasjonsnummer og navn', 'Norsk navn støtteordning'], ['1000000011', '983609155 ENOVA SF', 'Fullskala innovativ energi- og klimateknologi']]), 'text/csv');
    if ((m = p.match(/^\/sokkel\/(\d+)\/query$/))) return send(200, { features: Number(u.searchParams.get('resultOffset')) ? [] : (SOKKEL[m[1]] || []).map(attributes => ({ attributes })) });
    if (p === '/vessel/api/v1/vessels') return send(200, u.searchParams.get('page') !== '1' ? [] : [
      { name: 'HAVTRÅL', length: 64.2, buildYear: 2019, registrationMark: 'M 0001A', owners: [{ id: '913054210', entityType: 'COMPANY', name: 'SMITE AS' }] },
      { name: 'PRIVAT', length: 30, owners: [{ id: 'x', entityType: 'PERSON', name: 'Ola Fisker' }] }]);
    if (p === '/wikidata' && /Q11032/.test(u.searchParams.get('query') || '')) return send(200, { results: { bindings: [
      { m: { value: 'http://www.wikidata.org/entity/Q1' }, mLabel: { value: 'Romerikes Blad' }, ownerLabel: { value: 'Amedia' }, web: { value: 'https://www.rb.no' } },
      { m: { value: 'http://www.wikidata.org/entity/Q2' }, mLabel: { value: 'Klassekampen' } },
      { m: { value: 'http://www.wikidata.org/entity/Q3' }, mLabel: { value: 'Q3' } }] } });
    if (p === '/ftf/backend-api/portfolio/investments') return send(200, { data: { date: '2026-06-30', equities: { companies: [
      { name: 'Equinor', country: 'Norge', sector: 'Energi', fund: 'SPN', ownershipPercent: 0.035599, votingPercent: 0.0356, marketValue: 28535.06, percentOfFund: 0.1103 },
      { name: 'Jyske Bank', country: 'Danmark', sector: 'Finans', fund: 'SFT', ownershipPercent: 0.006, marketValue: 500.8, percentOfFund: 0.034 }] } } });
    if (p === '/nbim/api/investments/v2/init.json') return send(200, { data: { details: [{ date: '2025-12-31T00:00:00+01:00', fileName: '2025-12-31.json' }, { date: '2026-06-30T00:00:00+02:00', fileName: '2026-06-30.json' }] } });
    if (p === '/nbim/api/investments/v2/2026-06-30.json') return send(200, { data: [
      { n: 'Apple Inc', cc: 'US', a: { n: 900e9 }, at: 0, o: 1.2, eq: { s: 'Technology' } },
      { n: 'Nestle SA', cc: 'CH', a: { n: 100e9 }, at: 0, o: 2.4, eq: { s: 'Consumer Staples' } },
      { n: 'United States of America', cc: 'US', a: { n: 2000e9 }, at: 1, fi: { s: 'Government Related Bonds/Treasuries' } },
      { n: 'Prologis', cc: 'US', a: { n: 50e9 }, at: 2, re: [{ s: 'Logistics' }, { s: 'Logistics' }] }] });
    if (p === '/nbim/no/investeringene/fondets-verdi/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html><script>{"nok":{"id":"c1","series":[{"name":"Total markedsverdi","data":[[915062400000,172],[1767139200000,21000]]},{"name":"Aksjer","data":[[915062400000,70],[1767139200000,15000]]}]}}</script></html>'); }
    if (p === '/nbim/no/investeringene/avkastning/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html><script>{"nok":{"id":"c2","series":[{"name":"Årlig avkastning","data":[[915062400000,9.26],[1767139200000,15.1]]}]}}</script></html>'); }
    if (p === '/nbim/no/ansvarlig-forvaltning/utelukkelse-av-selskaper/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<table><tr><th>Selskapsnavn</th><th>Kategori</th><th>Kriterie</th><th>Beslutning</th><th>Publiseringsdato</th></tr><tr><td>AES Corp/The</td><td>Produktbasert</td><td>Produksjon av kull</td><td>Utelukkelse</td><td>14.04.2016</td></tr></table>'); }
    if (p === '/dom/api/dommer/search') return send(200, { dommere: [{ id: 7, domstolId: 1, tittelId: 2, fornavn: 'Kari', etternavn: 'Dommer' }], totalCount: 1 });
    if (p === '/dom/api/domstol') return send(200, [{ id: 1, domstolNavn: 'Oslo tingrett' }]);
    if (p === '/dom/api/tittel') return send(200, [{ id: 2, navn: 'tingrettsdommer' }]);
    if (p === '/dom/api/investering/dommer/7') return send(200, [{ selskapetsNavn: 'Equinor', organisasjonsnummer: '923609016', selskapsTypeNavn: 'ASA', opphorsdato: null }]);
    if (p === '/dom/api/virksomhet/dommer/7') return send(200, [{ virksomhetTypeNavn: 'Voldgift', oppdragsgiver1: 'Oslo kommune', oppdragsgiver2: 'Per Privatpart', godtgjoring: true }]);
    if (p.startsWith('/dom/api/')) return send(200, p.includes('stilling') ? { arbeidsgiverNavn: 'Advokatfirma AS', stillingsTittel: 'Partner' } : []);
    if (p === '/ssr/api/v2/instruments') return send(200, [
      { isin: 'NO0010096985', issuerName: 'EQUINOR', events: [
        { date: '2026-11-20T00:00:00', shortPercent: 0.8, activePositions: [{ date: '2026-11-20T00:00:00', shortPercent: 0.8, positionHolder: 'Test Capital LP' }] },
        { date: '2026-10-01T00:00:00', shortPercent: 0.5, activePositions: [] }] }]);
    if ((m = p.match(/^\/pf\/nb\/(arlige-bidrag|bidrag-i-valgar)\/Json$/))) {
      const y = u.searchParams.get('year'), code = u.searchParams.get('centralPartyListCode');
      if (m[1] !== 'arlige-bidrag' || y !== '2025') return send(200, []);
      if (code === 'A') return send(200, [
        { party: 'Arbeiderpartiet', partyUnit: 'Sentral partiorganisasjon', donator: 'Landsorganisasjonen i Norge', address: 'Torggata 12 0181 OSLO', received: '2025-08-20', sum: 21000000 },
        { party: 'Oslo Arbeiderparti', partyUnit: 'Fylkesparti', donator: 'Ola Privat', address: 'BÆRUM', received: '2025-05-02', sum: 50000 }]);
      if (code === 'FRP') return send(200, [{ party: 'Fremskrittspartiet', partyUnit: 'Sentral partiorganisasjon', donator: 'Smite AS', address: 'Gate 1 0150 OSLO', received: '2025-06-12', sum: 100000 }]);
      return send(200, []);
    }
    if (p === '/ob/message' && u.searchParams.get('messageId') === '7003') return send(200, { data: { message: { body: 'Primary Insider Kari Testesen, Chair of the Board, has today sold 5 000 shares at NOK 260 per share in Equinor ASA.' } } });
    if (p === '/wd') {
      const a = u.searchParams.get('action'), ids = (u.searchParams.get('ids') || '').split('|');
      if (a === 'wbsearchentities') return send(200, { search: u.searchParams.get('search') === 'Kari Testesen' ? [{ id: 'Q901', label: 'Kari Testesen' }, { id: 'Q902', label: 'Kari Testesen' }] : [] });
      if (ids.includes('Q901')) return send(200, { entities: {
        Q901: { id: 'Q901', descriptions: { nb: { value: 'norsk næringslivsleder (født 1970)' } }, claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q5' } } } }], P108: [{ mainsnak: { datavalue: { value: { id: 'Q903' } } } }], P18: [{ mainsnak: { datavalue: { value: 'Kari Testesen.jpg' } } }] }, sitelinks: {} },
        Q902: { id: 'Q902', descriptions: { en: { value: 'Norwegian footballer' } }, claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q5' } } } }] }, sitelinks: {} } } });
      if (ids.includes('Q903')) return send(200, { entities: { Q903: { labels: { nb: { value: 'Equinor' } } } } });
      return send(200, { entities: {} });
    }
    if (p.startsWith('/commons/')) { res.writeHead(302, { location: '/wiki/upload/x.jpg' }); return res.end(); }
    if (p === '/ob/message') return send(200, { data: { message: { body: u.searchParams.get('messageId') === '7001'
      ? 'Anders Opedal, CEO of Equinor ASA, has today bought 10 000 shares at NOK 250 per share in the company.\n\nAbout Equinor\n\nEquinor is an international energy company with operations in more than 30 countries.\n\nContacts\n\nIR'
      : 'Folketrygdfondet AS has increased its holding and now owns 6,1 % of the shares in Equinor ASA, above the 5 % threshold.' } } });
    if (p === '/st/personbilde') return ['JGS', 'MARNIL', 'HSP'].includes(u.searchParams.get('personid')) ? send(200, JPEG, 'image/jpeg') : send(404, 'ikke funnet', 'text/plain');
    if ((p === '/wiki/no') && !u.searchParams.get('exintro')) return send(200, { query: { pages: [{ title: u.searchParams.get('titles'), extract: 'Anders Opedal er norsk næringslivsleder. Han har vært konsernsjef i Equinor siden 2020.' }] } });
    if (/^\/wiki\/(no|sv|da|en)$/.test(p)) return send(200, wiki(p.slice(6), (u.searchParams.get('titles') || '').split('|')));
    if (p === '/wiki/upload/x.jpg') return send(200, JPEG, 'image/jpeg');
    if (p === '/st/kodetbiografi') { const b = bio(u.searchParams.get('personid')); return b ? send(200, b) : send(404, {}); }
    if (p === '/web/register/') return send(200, `<html><body><a href="${PDF_PATH}">Se register (pdf)</a><a href="/globalassets/pdf/verv-og-okonomiske-interesser/skjema.pdf">skjema</a></body></html>`, 'text/html');
    if (p === PDF_PATH) return send(200, await registerPdf(), 'application/pdf');
    if (p === '/rss') return send(200, `<?xml version="1.0"?><rss><channel><title>Testnytt</title>
<item><title>Listhaug vil kutte bompenger</title><link>https://example.no/a</link><pubDate>${new Date().toUTCString()}</pubDate><description>Frp-lederen la fram forslag.</description></item>
<item><title><![CDATA[Vedum: – Dieselprisen må ned]]></title><link>https://example.no/b</link><pubDate>${new Date().toUTCString()}</pubDate></item>
<item><title>Været blir fint i helgen</title><link>https://example.no/c</link><pubDate>${new Date().toUTCString()}</pubDate></item>
<item><title>Gammel sak om Høyres landsmøte</title><link>https://example.no/d</link><pubDate>Mon, 01 Jan 2024 10:00:00 GMT</pubDate></item>
</channel></rss>`, 'application/rss+xml');
    if (p === '/br/enheter' && u.searchParams.get('organisasjonsform') === 'STAT') return send(200, { page: { totalPages: 1 }, _embedded: { enheter: [{ organisasjonsnummer: '972417807', navn: 'FINANSDEPARTEMENTET', antallAnsatte: 330 }, { organisasjonsnummer: '971524960', navn: 'STORTINGET' }] } });
    if (p === '/br/enheter' && u.searchParams.get('overordnetEnhet') === '972417807') return send(200, { page: { totalPages: 1 }, _embedded: { enheter: [{ organisasjonsnummer: '974761076', navn: 'SKATTEETATEN', antallAnsatte: 7318 }, { organisasjonsnummer: '971526920', navn: 'STATISTISK SENTRALBYRÅ', antallAnsatte: 998 }] } });
    if ((m = p.match(/^\/br\/enheter\/(972417807|974761076|971526920|971526939)\/roller$/))) return send(200, { rollegrupper: STYRING[m[1]] });
    if (p === '/ted') { let b = ''; for await (const c of req) b += c; const q = JSON.parse(b || '{}'), L = /can-standard/.test(q.query) ? TED : TEDK; if (/^publication-number IN \(/.test(q.query)) return send(200, { notices: [{ 'publication-number': '800002-2026', 'buyer-name': { eng: ['Oslo municipality'] }, 'place-of-performance': ['NOR'], 'buyer-country-sub': ['NO081'], 'award-criterion-type-lot': ['price', 'quality'], 'award-criterion-number-lot': ['40', '60'] }].filter(n => q.query.includes(n['publication-number'])) }); return req.method === 'POST' && /buyer-country=NOR/.test(q.query) ? send(200, q.iterationNextToken ? { notices: [], totalNoticeCount: L.length } : { notices: L, totalNoticeCount: L.length, iterationNextToken: 'x' }) : send(400, {}); }
    if (p === '/kalender') return send(200, `<?xml version="1.0"?><rss><channel><title>RSS Regjeringen.no</title>${KALENDER.map(([t, d], i) => `<item><title>${t}</title><link>https://www.regjeringen.no/no/aktuelt/x/id${900 + i}/?utm_source=regjeringen.no&amp;utm_medium=rss</link><pubDate>${d}</pubDate></item>`).join('')}</channel></rss>`, 'application/rss+xml');
    if (p === '/br/enheter' && u.searchParams.get('fraAntallAnsatte')) return send(200, { _embedded: { enheter: [{ organisasjonsnummer: '923609016', navn: 'EQUINOR ASA', antallAnsatte: 21000 }, { organisasjonsnummer: '911111111', navn: 'STOR FAMILIEBEDRIFT AS', antallAnsatte: 900 }] }, page: { totalPages: 1 } });
    if (p === '/br/enheter') {
      const q = norm(u.searchParams.get('navn') || '');
      const hits = F.COS.filter(c => norm(c[1]).includes(q)).slice(0, Number(u.searchParams.get('size') || 20));
      return send(200, hits.length ? { _embedded: { enheter: hits.map(enhet) } } : { page: { totalElements: 0 } });
    }
    if ((m = p.match(/^\/br\/enheter\/(\d{9})\/roller$/))) { const c = F.COS.find(x => x[0] === m[1]); return c ? send(200, roller(c)) : m[1] === '923609016' ? send(200, { rollegrupper: [{ roller: [{ type: { kode: 'LEDE', beskrivelse: 'Styrets leder' }, person: { navn: { fornavn: 'Jon Erik', etternavn: 'Reinhardsen' }, fodselsdato: '1956-01-01' } }, { type: { kode: 'MEDL', beskrivelse: 'Styremedlem' }, person: { navn: { fornavn: 'Ansatt', etternavn: 'Privat' }, fodselsdato: '1980-01-01' }, valgtAv: { kode: 'AREP', beskrivelse: 'Representant for de ansatte' } }, { type: { kode: 'MEDL', beskrivelse: 'Styremedlem' }, person: { navn: { fornavn: 'Kari', etternavn: 'Styremedlem' }, fodselsdato: '1970-05-05' } }, { type: { kode: 'VARA', beskrivelse: 'Varamedlem' }, person: { navn: { fornavn: 'Vara', etternavn: 'Medlem' }, fodselsdato: '1975-01-01' } }] }] }) : send(404, {}); }
    if ((m = p.match(/^\/br\/enheter\/(\d{9})$/))) { const c = F.COS.find(x => x[0] === m[1]); return c ? send(200, enhet(c)) : send(404, {}); }
    if (p.startsWith('/br/underenheter/')) return send(404, {});
    if ((m = p.match(/^\/ssb\/tables\/(\d+)\/data$/))) {
      const n = Number((u.searchParams.get('valueCodes[Tid]') || 'top(5)').match(/\d+/)[0]);
      const tid = Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(2026, 11 - (n - 1 - i), 1)); return `${d.getUTCFullYear()}M${String(d.getUTCMonth() + 1).padStart(2, '0')}`; });
      return send(200, { updated: '2026-11-25T07:00:00Z', dimension: { Tid: { category: { index: Object.fromEntries(tid.map((t, i) => [t, i])) } } }, value: tid.map((_, i) => 4 + i / 10) });
    }
    if (p.startsWith('/nb/data/')) return send(200, { data: { dataSets: [{ series: { '0:0:0:0': { observations: { 0: ['4.25'], 1: ['4.5'] } } } }], structure: { dimensions: { observation: [{ values: [{ id: '2025-11-26' }, { id: '2026-11-26' }] }] } } } });
    if ((m = p.match(/^\/rr\/regnskap\/(\d{9})$/))) {
      if (m[1] !== '913054210') return send(404, {});
      const year = (aar, inn, res) => ({ regnskapstype: 'SELSKAP', regnskapsperiode: { fraDato: `${aar}-01-01`, tilDato: `${aar}-12-31` }, valuta: 'NOK', avviklingsregnskap: false,
        revisjon: { ikkeRevidertAarsregnskap: false, fravalgRevisjon: false },
        resultatregnskapResultat: { aarsresultat: res, driftsresultat: { driftsresultat: res * 1.3, driftsinntekter: { sumDriftsinntekter: inn } } },
        egenkapitalGjeld: { egenkapital: { sumEgenkapital: 2500000 }, gjeldOversikt: { sumGjeld: 1200000 } }, eiendeler: { sumEiendeler: 3700000 } });
      return send(200, [year(2023, 4100000.0, 310000.0), year(2024, 4800000.0, 420000.0)]);
    }
    send(404, { feil: 'mock: ukjent ' + p });
  });
  return new Promise(r => srv.listen(port, () => r(srv)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await startMock(Number(process.argv[2] || 9911));
  console.log('mock på', s.address().port);
}
