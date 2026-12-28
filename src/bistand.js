// Norsk bistand, avtale for avtale. Kilde: Norads åpne fil etter den internasjonale standarden IATI (NLOD).
// Filen har alle avtaler fra UD, Norad, ambassadene og andre departementer, og summen per år er lik den offisielle statistikken
// for de siste hele årene. Eldre år er ikke fullstendige i filen og vises derfor ikke; summen per land siden 1960 står i content/bistand.json.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { fetchRaw, getText, allowHosts, mapLimit } from './http.js';
import { searchByName, getPersonRoles, normName } from './brreg.js';
import { gjenkjenn } from './styring.js';
import { FORNAVN } from './paavirkning.js';

allowHosts([config.noradUrl, config.dportalUrl]);
const DAY = 864e5, VERSJON = 3, NORAD = 'NO-BRC-971277882';

/* ---------- formål: DACs koder samlet i grupper folk kjenner igjen ---------- */
/** [nøkkel, navn, hva det er, kodene] */
export const FORMAL = [
  ['nodhjelp', 'Nødhjelp', 'Mat, telt, helsehjelp og beskyttelse i krig og katastrofer.', /^7/],
  ['energi', 'Energi og strøm', 'Kraftverk, strømnett, gass og fornybar energi.', /^23/],
  ['klima', 'Klima, miljø og skog', 'Vern av regnskog, natur, luft og hav.', /^(41|312)/],
  ['styresett', 'Styresett og menneskerettigheter', 'Domstoler, valg, skattesystem, frie medier og organisasjoner.', /^151/],
  ['fred', 'Fred og sikkerhet', 'Forhandlinger, fredsbygging og minerydding.', /^152/],
  ['helse', 'Helse', 'Vaksiner, sykehus, mødrehelse og kamp mot sykdommer.', /^1[23]/],
  ['utdanning', 'Utdanning', 'Skoler, lærere, yrkesfag og universiteter.', /^11/],
  ['mat', 'Mat, landbruk og fiske', 'Matproduksjon, bønder, fiske og matsikkerhet.', /^(311|313|4307|520)/],
  ['naeringsliv', 'Næringsliv og arbeidsplasser', 'Investeringer, banker, handel og bedrifter. Her ligger Norfund.', /^(24|25|32|33)/],
  ['vann', 'Vann og avløp', 'Rent drikkevann, toaletter og avfall.', /^14/],
  ['sosialt', 'Kultur, arbeid og sosiale tjenester', 'Kultur, idrett, arbeidsliv, trygd og bolig.', /^16/],
  ['transport', 'Veier, transport og nett', 'Veier, havner, telefon og internett.', /^2[12]/],
  ['budsjett', 'Støtte til statsbudsjettet i landet', 'Penger rett inn i budsjettet til landet, eller sletting av gjeld.', /^(51|53|6)/],
  ['flere', 'Flere formål samtidig', 'Programmer som ikke kan legges under ett formål, og forskning.', /^43/],
  ['flyktninger', 'Flyktninger i Norge', 'Mottak og opphold for asylsøkere og flyktninger det første året i Norge. Norge kan regne dette som bistand.', /^93/],
  ['admin', 'Administrasjon', 'Lønn og drift i UD, Norad, ambassadene og andre som forvalter bistanden.', /^91/],
  ['kjerne', 'Fast støtte til FN og bankene', 'Medlemskontingent og støtte uten øremerking. Organisasjonene bestemmer selv hva den går til.', null],
  ['uspes', 'Ikke oppgitt', 'Opplysning om bistand i Norge, og avtaler uten oppgitt formål.', /./],
];
export const formal = (kode, kjerne) => { if (kjerne) return FORMAL.findIndex(f => f[0] === 'kjerne'); const i = FORMAL.findIndex(f => f[3]?.test(kode)); return i < 0 ? FORMAL.length - 1 : i; };

/* ---------- hvem som får pengene ---------- */
/** [nøkkel, navn, hva det er]. Rekkefølgen brukes i dataene. */
export const GRUPPE = [
  ['fn', 'FN', 'FN-organisasjonene, som Verdens matvareprogram og UNICEF.'],
  ['bank', 'Verdensbanken og andre utviklingsbanker', 'Verdensbanken, Den europeiske banken for gjenoppbygging og utvikling og regionale banker.'],
  ['multi', 'Andre internasjonale organisasjoner', 'EU, vaksinealliansen Gavi, Det globale fondet og andre som eies av mange land.'],
  ['offentlig', 'Offentlige i Norge', 'Norfund, UDI, departementer og etater i Norge.'],
  ['norsk', 'Norske organisasjoner', 'Flyktninghjelpen, Kirkens Nødhjelp, Røde Kors og andre.'],
  ['annen', 'Internasjonale og lokale organisasjoner', 'Internasjonale organisasjoner, organisasjoner i andre land og lokale partnere.'],
  ['mottaker', 'Myndighetene i landene', 'Regjeringer, departementer og etater i landet som får hjelp.'],
  ['forskning', 'Universiteter og forskning', 'Universiteter, høyskoler og forskningsinstitutter i Norge og andre land.'],
  ['privat', 'Bedrifter og andre', 'Selskaper, og samarbeid mellom det offentlige og private.'],
];
const G = Object.fromEntries(GRUPPE.map((g, i) => [g[0], i]));
/** OECDs kode for mottakeren («channel code») → gruppe. */
export function gruppe(kode, type = '') {
  const k = String(kode || '');
  if (/^41/.test(k)) return G.fn; if (/^(43|44|46)/.test(k)) return G.bank; if (/^4/.test(k)) return G.multi;
  if (/^11/.test(k)) return G.offentlig; if (/^13/.test(k)) return G.annen; if (/^12/.test(k)) return G.mottaker; if (/^22/.test(k)) return G.norsk; if (/^2/.test(k)) return G.annen; if (/^51/.test(k)) return G.forskning;
  if (!k) return type === '40' ? G.multi : type === '22' ? G.norsk : type === '21' || type === '24' ? G.annen : type === '80' ? G.forskning : G.privat;
  return G.privat;
}
/** Norske navn på de vanligste, etter forkortelsen Norad bruker foran bindestreken. */
const KJENT = {
  UNDP: 'FNs utviklingsprogram (UNDP)', UNICEF: 'FNs barnefond (UNICEF)', WFP: 'Verdens matvareprogram (WFP)', UNHCR: 'FNs høykommissær for flyktninger (UNHCR)', UNOCHA: 'FNs kontor for nødhjelp (OCHA)', OCHA: 'FNs kontor for nødhjelp (OCHA)',
  UNRWA: 'FNs hjelpeorganisasjon for palestinske flyktninger (UNRWA)', UNFPA: 'FNs befolkningsfond (UNFPA)', UNESCO: 'UNESCO', FAO: 'FNs matorganisasjon (FAO)', WHO: 'Verdens helseorganisasjon (WHO)', IFAD: 'FNs landbruksfond (IFAD)', ILO: 'FNs arbeidsorganisasjon (ILO)',
  UNEP: 'FNs miljøprogram (UNEP)', UNWOMEN: 'FNs kvinneorganisasjon (UN Women)', IOM: 'FNs migrasjonsorganisasjon (IOM)', UNODC: 'FNs kontor mot narkotika og kriminalitet (UNODC)', UNAIDS: 'FNs aidsprogram (UNAIDS)', OHCHR: 'FNs høykommissær for menneskerettigheter (OHCHR)',
  IBRD: 'Verdensbanken (IBRD)', IDA: 'Verdensbankens fond for de fattigste landene (IDA)', IFC: 'Verdensbankens investeringsarm (IFC)', EBRD: 'Den europeiske banken for gjenoppbygging og utvikling (EBRD)', EIB: 'Den europeiske investeringsbanken (EIB)',
  AFDB: 'Den afrikanske utviklingsbanken (AfDB)', ASDB: 'Den asiatiske utviklingsbanken (AsDB)', ADB: 'Den asiatiske utviklingsbanken (AsDB)', IDB: 'Den interamerikanske utviklingsbanken (IDB)', IMF: 'Det internasjonale valutafondet (IMF)', EC: 'EU-kommisjonen',
  GAVI: 'Vaksinealliansen Gavi', AFDF: 'Den afrikanske utviklingsbankens fond (AfDF)', IFFIM: 'Finansieringsordningen for vaksiner (IFFIm)', CEPI: 'Vaksinekoalisjonen CEPI', IUCN: 'Verdens naturvernunion (IUCN)', MPTFOFFICE: 'FNs kontor for felles fond (MPTF)', UNOPS: 'FNs prosjektkontor (UNOPS)', UNMAS: 'FNs minetjeneste (UNMAS)', 'UN-HABITAT': 'FNs bosettingsprogram (UN-Habitat)', UNIDO: 'FNs organisasjon for industriell utvikling (UNIDO)', UNCTAD: 'FNs konferanse for handel og utvikling (UNCTAD)', IAEA: 'Det internasjonale atomenergibyrået (IAEA)', WTO: 'Verdens handelsorganisasjon (WTO)', AU: 'Den afrikanske union (AU)', NAC: 'Afghanistankomiteen', GFATM: 'Det globale fondet mot aids, tuberkulose og malaria', GCF: 'Det grønne klimafondet (GCF)', GEF: 'Det globale miljøfondet (GEF)', GPE: 'Det globale partnerskapet for utdanning (GPE)', ICRC: 'Den internasjonale Røde Kors-komiteen (ICRC)', IFRC: 'Røde Kors- og Røde Halvmåne-forbundet (IFRC)',
  JD: 'Justisdepartementet', BFD: 'Barne- og familiedepartementet', BUFDIR: 'Barne-, ungdoms- og familiedirektoratet (Bufdir)', UDI: 'Utlendingsdirektoratet (UDI)', IMDI: 'Integrerings- og mangfoldsdirektoratet (IMDi)', AID: 'Arbeids- og inkluderingsdepartementet', KD: 'Kunnskapsdepartementet', HOD: 'Helse- og omsorgsdepartementet', KLD: 'Klima- og miljødepartementet', UD: 'Utenriksdepartementet', NORAD: 'Norad', NOREC: 'Norec',
};
/** Disse eies av mange land, uansett hvilken kode den enkelte avtalen har fått. */
const FAST = { EC: 'multi', GAVI: 'multi', GFATM: 'multi', GCF: 'multi', GEF: 'multi', GPE: 'multi', IBRD: 'bank', IDA: 'bank', IFC: 'bank', EBRD: 'bank', EIB: 'bank', AFDB: 'bank', AFDF: 'bank', ASDB: 'bank', ADB: 'bank', IDB: 'bank', ICRC: 'annen', IFRC: 'annen', GIZ: 'annen', KFW: 'annen', FCDO: 'annen', SNV: 'annen', SIDA: 'annen', DANIDA: 'annen' };
/** Navn som Norad skriver på en annen måte enn organisasjonen selv. */
const NAVN = new Map(Object.entries({
  'Norwegian Ministry of Health and Care Services': 'Helse- og omsorgsdepartementet', 'Innovation Norway': 'Innovasjon Norge', 'Plan Norge': 'Plan International Norge', 'Nasjonalt Folkehelseinstitutt': 'Folkehelseinstituttet', 'Det Kgl. Selskap for Norges Vel': 'Det Kongelige Selskap for Norges Vel',
  'Det norske Menneskerettighetsfond': 'Menneskerettighetsfondet', 'CMI - Chr Michelsen Institute': 'Chr. Michelsens Institutt', 'DSA - Direktoratet for strålevern og atomtsikkerhet': 'Direktoratet for strålevern og atomsikkerhet', 'Den norske helsingforskomiteen': 'Den norske Helsingforskomité', 'Norwac - Norwegian Aid Committee': 'Norwac', 'Dansk Folkehjelp - Danish Peoples\'s Aid': 'Dansk Folkehjelp',
}));
const DEP = { 'Ministry of Finance': 'Finansdepartementet', 'Ministry of Defence': 'Forsvarsdepartementet' };
const PERSON = /^(?:(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+)?\p{Lu}[\p{Ll}'’-]+(?:\s+(?:\p{Lu}\.|von|van|de|da|af|der|\p{Lu}[\p{Ll}'’-]+)){1,3}$/u;
const ORGORD = /\b(institut\w*|universit\w*|center|centre|senter|consult\w*|group|gruppen|media|foundation|fund|trust|bank|network|nettverk|research|service\w*|international|association|council|college|school|academy|company|limited|ministry|government|energy|solutions?|partners?|forum|alliance|initiative|project|programme|embassy|office|agency|hospital|commission|society|union|church|kirke\w*|kommune|forening\w*|forbund\w*|stiftelse\w*|norge|norway|africa|asia|as|asa|ltd|inc|llc|plc|gmbh|sa|bv|srl)\b/iu;
/** Konsulenter og stipendiater kan stå med navn i filen. De er privatpersoner og vises ikke. */
export function erPerson(navn, kanal) {
  if (/^(1|2|4)/.test(String(kanal || ''))) return false;
  const t = String(navn).trim(); if (!PERSON.test(t) || ORGORD.test(t)) return false;
  const w = t.replace(/^(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+/, '').split(/\s+/); return FORNAVN.has(w[0].toLowerCase()) || w.length === 2 || /^(Mr|Mrs|Ms|Dr|Prof)\b/.test(t);
}
/** «indonesia» → «Indonesia», «tanzania» → «Tanzania»: engelske landnavn til norske. */
const LAND = new Map(); { const en = new Intl.DisplayNames(['en'], { type: 'region' }), nb = new Intl.DisplayNames(['nb'], { type: 'region' }), Z = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']; for (const a of Z) for (const b of Z) { const n = en.of(a + b); if (n !== a + b && !/unknown|pseudo/i.test(n)) LAND.set(n.toLowerCase(), nb.of(a + b)); } }
const STAT = new Set('JD BFD BUFDIR UDI IMDI AID KD HOD KLD UD NORAD NOREC'.split(' '));
/** «UNDP - UN Development Programme» → [norsk navn, originalen]. Norske etater kjennes bare igjen når mottakeren er offentlig i Norge. */
export function partnerNavn(s, kanal = '') {
  const t = String(s || '').replace(/\s+/g, ' ').trim(), fork = t.split(/\s[-–]\s/)[0].replace(/[\s.]/g, '').toUpperCase();
  if (/^undefined$/i.test(t)) return ['Ikke oppgitt av Norad', ''];
  const la = /^government of (?:the )?(.{3,40})$/i.exec(t)?.[1].trim().toLowerCase(); if (la && LAND.has(la)) return [`Myndighetene i ${LAND.get(la)}`, t];
  if (NAVN.has(t)) return [NAVN.get(t), t]; if (/^11/.test(kanal) && Object.hasOwn(DEP, t)) return [DEP[t], t];
  if (Object.hasOwn(KJENT, fork) && !(STAT.has(fork) && !/^11/.test(kanal))) return [KJENT[fork], t === KJENT[fork] ? '' : t];
  // «UiO - Universitetet i Oslo» → «Universitetet i Oslo (UiO)»
  const m = /^([\p{L}\d&.-]{2,10}) [-–] (.{4,})$/u.exec(t); if (!m || (m[1].match(/\p{Lu}/gu) || []).length < 2) return [t, ''];
  return [m[2].endsWith(')') ? `${m[2]}, ${m[1]}` : `${m[2]} (${m[1]})`, t];
}

/* ---------- lese filen ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const tekst = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^<>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, parseInt(e.slice(/^#x/i.test(e) ? 2 : 1), /^#x/i.test(e) ? 16 : 10) || 32)) : Object.hasOwn(ENT, e.toLowerCase()) ? ENT[e.toLowerCase()] : m).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
const att = (tag, navn) => tekst((new RegExp(`\\s${navn}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag) || []).slice(1).find(x => x != null) || '');
/** Alle elementer med dette navnet: [start-tag, innhold]. Elementene vi leser, er aldri nøstet i seg selv. */
function el(x, navn) { const ut = [], re = new RegExp(`<${navn}(\\s[^>]*?)?(/>|>([\\s\\S]*?)</${navn}>)`, 'g'); let m; while ((m = re.exec(x))) ut.push([m[1] || '', m[3] || '']); return ut; }
/** Norsk tekst når den finnes, ellers den første. */
const narr = x => { const L = el(x, 'narrative'); return tekst((L.find(([a]) => /lang\s*=\s*["'](no|nb|nn)/i.test(a)) || L[0] || ['', x])[1]); };

/** Én avtale. null når den ikke har noe beløp i årene vi viser. */
export function avtale(x, { fra, til }) {
  const id = tekst(el(x, 'iati-identifier')[0]?.[1]).replace(/^NO-BRC-\d+-/, ''); if (!id || id.length > 60) return null;
  const aar = {}; let fremmed = 0;
  for (const [, b] of el(x, 'budget')) {
    const y = +att(el(b, 'period-start')[0]?.[0] || '', 'iso-date').slice(0, 4), [va, v] = el(b, 'value')[0] || ['', '']; const n = Number(tekst(v).replace(/[\s,]/g, ''));
    if (!Number.isFinite(n) || !(y >= fra && y <= til)) continue; const cur = att(va, 'currency'); if (cur && cur !== 'NOK') { fremmed++; continue; } aar[y] = (aar[y] || 0) + n;
  }
  if (!Object.values(aar).some(Boolean)) return fremmed ? { fremmed } : null;
  const org = el(x, 'participating-org').map(([a, b]) => ({ rolle: att(a, 'role'), type: att(a, 'type'), kanal: att(a, 'crs-channel-code'), navn: narr(b) })), gj = org.filter(o => o.rolle === '4' && o.navn);
  const sek = el(x, 'sector').filter(([a]) => /^1?$/.test(att(a, 'vocabulary')))[0]?.[0] || '', land = el(x, 'recipient-country')[0]?.[0], reg = el(x, 'recipient-region')[0]?.[0], hjelp = att(el(x, 'default-aid-type').find(([a]) => /^1?$/.test(att(a, 'vocabulary')))?.[0] || '', 'code');
  const c = land ? att(land, 'code').toUpperCase() : '';
  return { id, t: narr(el(x, 'title')[0]?.[1]), om: /^D01/.test(hjelp) ? '' : narr(el(x, 'description')[0]?.[1]), land: /^[A-Z]{2}$/.test(c) ? c : reg ? 'r' + att(reg, 'code').replace(/\D/g, '') : 'r998',
    sek: att(sek, 'code').replace(/\D/g, ''), kjerne: att(el(x, 'collaboration-type')[0]?.[0] || '', 'code') === '2' || /^B02/.test(hjelp), giver: org.find(o => o.rolle === '3')?.navn || '', part: gj, aar };
}
const GIVER = [[/ambass|embass/i, 'Norske ambassader'], [/norad/i, 'Norad'], [/foreign affairs/i, 'Utenriksdepartementet'], [/climate|environment/i, 'Klima- og miljødepartementet'], [/justice/i, 'Justisdepartementet'], [/children/i, 'Barne- og familiedepartementet'], [/norec/i, 'Norec'],
  [/labour|inclusion/i, 'Arbeids- og inkluderingsdepartementet'], [/health/i, 'Helse- og omsorgsdepartementet'], [/education|research/i, 'Kunnskapsdepartementet'], [/finance/i, 'Finansdepartementet'], [/agriculture|food/i, 'Landbruks- og matdepartementet'], [/defence/i, 'Forsvarsdepartementet'], [/trade|industry|fisher/i, 'Nærings- og fiskeridepartementet'], [/culture/i, 'Kultur- og likestillingsdepartementet'], [/local government/i, 'Kommunal- og distriktsdepartementet']];
export const giverNavn = s => GIVER.find(([re]) => re.test(s))?.[1] || String(s).slice(0, 80) || 'Ikke oppgitt';

/** Setter avtalene sammen. ord: 0 når den første gjennomføreren er avtaleparten, 1 når det er den siste (avgjøres mot Norads egne tall). */
export function settSammen(A, { siste, kontroll = null, forklart = {} } = {}) {
  const tot = {}; for (const a of A) for (const [y, b] of Object.entries(a.aar)) tot[y] = (tot[y] || 0) + b;
  // Bare hele år: gå bakover fra siste år så lenge summen er på høyde med det
  const aar = [siste]; while (tot[aar[0] - 1] > 0.75 * tot[siste] && aar.length < 6) aar.unshift(aar[0] - 1);
  const fram = Object.keys(tot).map(Number).filter(y => y > siste && y <= siste + 5 && tot[y] > 0).sort();
  const parter = (a, ord) => { const L = a.part; if (!L.length) return [null, null]; const p = L[ord ? L.length - 1 : 0], u = L[ord ? 0 : L.length - 1]; return [p, u && u.navn !== p.navn ? u : null]; };
  let ord = 0, avvik = null;
  if (kontroll?.grupper) {
    const feil = o => { const s = {}; for (const a of A) { const b = a.aar[kontroll.aar]; if (!b) continue; const p = parter(a, o)[0], g = p ? GRUPPE[gruppe(p.kanal, p.type)][0] : 'privat', k = g === 'bank' || g === 'multi' ? 'fn' : g; s[k] = (s[k] || 0) + b / 1e6; } return ['fn', 'norsk', 'annen', 'mottaker'].reduce((sum, k) => sum + Math.abs((s[k] || 0) - (kontroll.grupper[k] || 0)), 0); };
    avvik = [feil(0), feil(1)].map(Math.round); ord = avvik[1] < avvik[0] ? 1 : 0;
  }
  // En mottaker av mange millioner er en organisasjon, også når navnet ligner på et personnavn
  const sumNavn = new Map(); for (const a of A) for (const n of new Set(a.part.map(o => o.navn))) sumNavn.set(n, (sumNavn.get(n) || 0) + Object.values(a.aar).reduce((x, b) => x + Math.abs(b), 0));
  const P = [], Pi = new Map(), GI = [], Gi = new Map(), vekt = []; let personer = 0;
  const part = (o, kr = 0) => {
    if (!o) return -1; let navn = o.navn, orig = ''; if (erPerson(navn, o.kanal) && !(sumNavn.get(navn) >= 10e6)) { navn = 'Enkeltperson (navn vises ikke)'; personer++; } else [navn, orig] = partnerNavn(navn, o.kanal);
    const k = navn.toLowerCase(), g = gruppe(o.kanal, o.type); if (!Pi.has(k)) { Pi.set(k, P.length); P.push([navn, g, '', orig]); vekt.push({}); } const i = Pi.get(k); vekt[i][g] = (vekt[i][g] || 0) + 1 + kr; return i;
  };
  const giv = s => { const n = giverNavn(s); if (!Gi.has(n)) { Gi.set(n, GI.length); GI.push(n); } return Gi.get(n); };
  const Y = [...aar, ...fram], om = {}, rader = [];
  for (const a of A) {
    const b = Y.map(y => Math.round((a.aar[y] || 0) / 1000)); if (!b.some(Boolean)) continue; while (b.length && !b.at(-1)) b.pop();
    const [p, u] = parter(a, ord), r = [a.id, a.t || 'Uten tittel', a.land, +a.sek || 0, formal(a.sek, a.kjerne), part(p, b.reduce((x, y) => x + Math.max(0, y), 0)), part(u), giv(a.giver), b]; rader.push(r);
    if (a.om && a.om.toLowerCase() !== (a.t || '').toLowerCase()) om[a.id] = a.om.length > 900 ? a.om.slice(0, 900).replace(/\s+\S*$/, '') + ' …' : a.om;
  }
  // Samme mottaker kan ha ulike koder i ulike avtaler. Gruppen er den som gjelder for det meste av pengene.
  P.forEach((p, i) => { const f = FAST[(p[3] || p[0]).split(/\s[-–]\s/)[0].replace(/[\s.]/g, '').toUpperCase()]; p[1] = f ? G[f] : +Object.entries(vekt[i]).sort((a, b) => b[1] - a[1])[0][0]; });
  const sum3 = r => r[8].slice(0, aar.length).reduce((s, x) => s + Math.max(0, x), 0); rader.sort((x, y) => sum3(y) - sum3(x));
  return { oversikt: { aar, fram, tot: Object.fromEntries(Y.map(y => [y, Math.round(tot[y] / 1000)])), formal: FORMAL.map(f => f.slice(0, 3)), grupper: GRUPPE, giver: GI, part: P, rader, personer, ord, avvik }, om };
}

/** Navnet i de formene det kan stå i registrene: «KIRKENS NØDHJELP/ NORWEGIAN CHURCH AID», «UiO - Universitetet i Oslo», «Stiftelsen X». */
export function navneformer(s) {
  const t = String(s || ''), par = [...t.matchAll(/\(([^)]{4,})\)/g)].map(m => m[1]), u = t.replace(/\s*\([^)]*\)/g, ''), rens = x => normName(x).replace(/ (AS|ASA|SA|HF|SF|BA|STI|STIFTELSE|STIFTELSEN)$/, '').replace(/^STIFTELSEN /, ''), m = /^(\S{2,8}) [-–] (.+)$/.exec(u);
  return [...new Set([rens(t), rens(u), ...(m ? [rens(`${m[2]} ${m[1]}`)] : []), ...[...u.split(/\s*\/\s*|\s[-–]\s/), ...par].map(rens).filter(x => x.length > 3)])].filter(x => x.length > 2);
}
const utenNorge = x => x.replace(/ (I )?(NORGE|NORWAY)$/, '');
/** Den riktige enheten blant treffene: samme navn først, så samme navn uten «Norge» (bare for enheter med ansatte). Flest ansatte vinner. */
export function velgEnhet(navn, treff) {
  const A = new Set([navn].flat().flatMap(navneformer)), B = new Set([...A].map(utenNorge)), n = e => e.antallAnsatte || 0, L = [...new Map(treff.filter(e => !e.slettedato && !/^(ENK|PRE)$/.test(e.organisasjonsform?.kode || '')).map(e => [e.organisasjonsnummer, e])).values()];
  const lik = L.filter(e => navneformer(e.navn).some(x => A.has(x))), nesten = L.filter(e => n(e) >= 3 && navneformer(e.navn).some(x => utenNorge(x).length > 3 && B.has(utenNorge(x)))), best = X => [...X].sort((a, b) => n(b) - n(a))[0];
  const a = best(lik), b = best(nesten); return !a ? b : b && n(b) > 20 && !n(a) ? b : a;
}
/** Finner org.nr. og ledere for de norske organisasjonene som får mest. Navnet må være det samme. */
export async function finnOrg(B, { kjenn = () => ({}), cache = {}, min = 1000, maks = 260, log = () => {} } = {}) {
  const s = new Map(); for (const r of B.rader) for (const i of new Set([r[5], r[6]])) if (i >= 0) s.set(i, (s.get(i) || 0) + r[8].slice(0, B.aar.length).reduce((a, x) => a + Math.max(0, x), 0));
  const L = [...s].filter(([i, b]) => b >= min && [G.norsk, G.offentlig, G.forskning].includes(B.part[i][1])).sort((a, b) => b[1] - a[1]).slice(0, maks), ut = {}, uten = [];
  await mapLimit(L, async ([i, b]) => {
    const navn = B.part[i][3] || B.part[i][0], beggeN = [...new Set([B.part[i][0], navn])], k = normName(navn); let c = cache[k];
    if (!c || Date.now() - c.t > 30 * DAY) {
      try {
        const T = []; let e = null; for (const q of [...new Set(beggeN.flatMap(navneformer).flatMap(x => [x, utenNorge(x)]))].filter(x => x.length > 2).slice(0, 6)) { T.push(...await searchByName(q, 20)); e = velgEnhet(beggeN, T); if (e?.antallAnsatte) break; }
        const R = e ? await getPersonRoles(e.organisasjonsnummer).catch(() => []) : [], en = p => ({ navn: [p.fornavn, p.etternavn].filter(Boolean).join(' '), ...kjenn(p) });
        c = { t: Date.now(), nr: e?.organisasjonsnummer || '', ans: e?.antallAnsatte || 0, leder: R.filter(p => p.kode === 'DAGL').map(en).slice(0, 2), styre: R.filter(p => p.kode === 'LEDE').map(en).slice(0, 1), ...(e ? {} : { lik: T.slice(0, 2).map(x => x.navn) }) }; cache[k] = c;
      } catch { return; }
    }
    if (c.nr) { B.part[i][2] = c.nr; if (c.leder.length || c.styre.length) ut[i] = { leder: c.leder, styre: c.styre, ans: c.ans || undefined }; } else uten.push([b, navn, c.lik]);
  });
  log('bistand: org.nr. for', Object.values(B.part).filter(p => p[2]).length, 'av', L.length, 'norske organisasjoner. Uten:', uten.sort((a, b) => b[0] - a[0]).slice(0, 60).map(([, n, l]) => n + (l?.length ? ` (${l.join(' | ')})` : '')).join('; ')); return ut;
}
const NORSK = /[æøåÆØÅ]|\b(norge|norges|norsk|norske|norway|norwegian|oslo|bergen|trondheim|stavanger|kristiansand)\b|hjelpen\b|stiftelsen\b|fondet\b|foreningen\b|forbundet\b|misjon\b|senteret\b|komiteen\b|alliansen\b/iu;
/** Koden «organisasjon i giverlandet» brukes også for utenlandske stiftelser. Norsk er den som står i Enhetsregisteret, har et norsk navn eller er ført opp i content/bistand.json. */
export function skillNorske(B, { norske = [], utenlandske = [] } = {}) {
  const ja = new Set(norske.map(normName)), nei = new Set(utenlandske.map(normName)), flyttet = [];
  B.part.forEach((p, i) => { if (p[1] !== G.norsk) return; const N = [normName(p[0]), normName(p[3])]; if (N.some(x => nei.has(x)) || !(p[2] || N.some(x => ja.has(x)) || NORSK.test(p[0]))) { p[1] = G.annen; flyttet.push(i); } });
  return flyttet;
}

/** Adressen skifter ved hver oppdatering, så den leses fra siden der Norad legger den ut. */
async function finnFil() {
  const html = await getText(`${config.noradUrl}/en/for-partners/aid-transparency/`).catch(() => ''), m = /href="([^"]*activity[^"]*\.xml)"/i.exec(html || '');
  return m ? new URL(m[1].replace(/&amp;/g, '&'), config.noradUrl).href : config.noradFil;
}
async function* avtaler(url) {
  const res = await fetchRaw(url, { accept: 'application/xml,text/xml,*/*' }); if (!res) throw new Error('fant ikke filen');
  const dec = new TextDecoder(); let rest = '';
  for await (const bit of res.body) { rest += dec.decode(bit, { stream: true }); let i; while ((i = rest.indexOf('</iati-activity>')) >= 0) { const s = rest.search(/<iati-activity[\s>]/); if (s >= 0 && s < i) yield rest.slice(s, i); rest = rest.slice(i + 16); } }
}
/** Hentes én gang i uken. Beskrivelsene ligger bare i cachen og deles i små filer av tools/pages.js. */
export async function fetchBistand({ reps = [], forrige = [], gov = [], fast = null, naa = new Date(), log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'bistand-cache.json');
  let c = null; try { c = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  if (c?.v === VERSJON && Date.now() - c.t < 7 * DAY) return c.oversikt;
  try {
    const kilder = [await finnFil(), `${config.dportalUrl}/q.xml?reporting_ref=${NORAD}&limit=-1`]; let A = [], feil = null, brukt = '', lest = 0;
    for (const url of [...new Set(kilder)]) {
      try { A = []; lest = 0; const sett = new Set(); for await (const x of avtaler(url)) { lest++; const a = avtale(x, { fra: 2015, til: naa.getUTCFullYear() + 5 }); if (a?.id && !sett.has(a.id)) { sett.add(a.id); A.push(a); } } if (A.length < (config.minBistand ?? 500)) throw new Error(`bare ${A.length} avtaler`); brukt = url; break; }
      catch (e) { feil = e; log('bistand: hopper over kilde,', e.message); A = []; }
    }
    if (!A.length) throw feil || new Error('ingen avtaler');
    // Statistikken for et år kommer i mai året etter. Før det er siste hele år to år tilbake.
    const sum = y => A.reduce((s, a) => s + (a.aar[y] || 0), 0), i = naa.getUTCFullYear() - 1, siste = sum(i) > 0.75 * sum(i - 1) ? i : i - 1;
    const { oversikt: B, om } = settSammen(A, { siste, kontroll: fast?.kontroll }); B.hentet = new Date().toISOString(); B.kilde = brukt; B.lest = lest;
    const orgCache = c?.v === VERSJON ? c.org || {} : {}; B.ledere = await finnOrg(B, { kjenn: gjenkjenn({ reps, forrige, gov }), cache: orgCache, log });
    const fl = skillNorske(B, fast || {}), gs = B.grupper.map(() => 0), yi = B.aar.indexOf(siste), sumP = B.part.map(() => 0); for (const r of B.rader) if (r[5] >= 0) { gs[B.part[r[5]][1]] += r[8][yi] || 0; sumP[r[5]] += Math.max(0, r[8][yi] || 0); }
    log('bistand: ikke norske likevel:', fl.sort((a, b) => sumP[b] - sumP[a]).slice(0, 60).map(i => `${B.part[i][0]} ${Math.round(sumP[i] / 1000)}`).join('; '));
    log('bistand per type mottaker, mill. kr:', B.grupper.map((g, i) => `${g[0]} ${Math.round(gs[i] / 1000)}`).join(', '), '– Norad:', JSON.stringify(fast?.kontroll?.grupper || {}));
    await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify({ v: VERSJON, t: Date.now(), oversikt: B, om, org: orgCache }));
    log('bistand', lest, 'avtaler lest,', B.rader.length, 'med beløp', B.aar.join('/'), 'sum', Math.round(B.tot[siste] / 1000), 'mill. i', siste, '– avtalepart nr.', B.ord + 1, 'avvik', JSON.stringify(B.avvik)); return B;
  } catch (e) { if (c?.oversikt) return c.oversikt; throw e; }
}
/** Beskrivelsene delt i 64 filer, så nettleseren bare henter den den trenger. Samme regel som bitFor i public/app.js. */
export const bitFor = id => { let h = 0; for (const t of id) h = (h * 31 + t.codePointAt(0)) % 64; return String(h).padStart(2, '0'); };
export async function omBiter(dir = config.dataDir) {
  let c = null; try { c = JSON.parse(await fs.readFile(path.join(dir, 'bistand-cache.json'), 'utf8')); } catch { return null; }
  const ut = {}; for (const [id, t] of Object.entries(c.om || {})) (ut[bitFor(id)] ||= {})[id] = t; return ut;
}
