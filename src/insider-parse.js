// Tolking av børsmeldinger om innsidehandel og flagging (fritekst på norsk og engelsk). Ren logikk uten import,
// så samme fil kan testes mot ekte meldinger hvor som helst. Best effort: meldingsteksten og lenken vises alltid.

const U = 'A-ZÆØÅÉÖÄÜ';
const NAME = `[${U}][\\p{L}'’\\-]+\\.?(?:\\s+(?:[${U}][\\p{L}'’\\-]*\\.?|van|von|de|der|af|la|le)){1,4}`;
// Gjør første bokstav i hvert ord valgfritt stor/liten: «board member» og «Board Member»
const ci = s => s.replace(/(^|[\s(|?:])([a-zæøå])/g, (m, pre, c) => `${pre}[${c}${c.toUpperCase()}]`);
const ROLES = [
  'chair(?:man|person|woman)?(?: of the board(?: of directors)?)?', 'vice chair(?:man|person|woman)?', 'deputy chair(?:man|person|woman)?',
  'board member', 'board chair(?:man|person|woman)?', 'member of the board(?: of directors)?', 'director', 'non-executive director', 'independent director',
  'chief [\\p{L} &,]{2,40}?[Oo]fficer', 'head of [\\p{L} &]{2,40}?(?=,| of | in | at | i | for | has | have | and |\\.|$)', '(?:senior |executive )?vice president[\\p{L} &]{0,40}?(?=,| of | in | at | i | for | has | have | and |\\.|$)',
  'president(?: and ceo)?', 'managing director', 'general counsel', 'deputy employee representative to the board', 'employee representative[\\p{L} ]{0,25}?(?=,| of | in | at | i | for | has | have | and |\\.|$)',
  'styreleder', 'nestleder(?: i styret)?', 'styremedlem', 'varamedlem', 'konsernsjef', 'daglig leder', 'finansdirektør', 'administrerende direktør', 'ansatterepresentant', 'medlem av styret', '[\\p{L}-]*(?:sjef|leder|direktør)(?: \\([A-ZÆØÅ]+\\))?(?=,| i | hos | og )', 'direktør[\\p{L} ]{0,25}?(?=,| of | in | at | i | for | has | have | and |\\.|$)',
].map(ci);
const ROLE = `(?:(?:${ci('contracted|interim|acting|group|senior|executive|deputy|incoming|outgoing')})\\s+)*(?:C[A-Z]{1,3}O|EVP|SVP|${ROLES.join('|')})`;
const NOT_NAME = /\b(ASA|AS|AB|Ltd|Limited|Company|Board|Group|Holding|Primary|Insider|Norway|Oslo|Reference|Following|Mandatory|Notification|Shares?|The|Chief|Officer|Director|Chair\w*|Member|Close|Associate|Pursuant|Market|Abuse|Regulation|November|December|January)\b/;

// Selskapsnavn med selskapsform, for formuleringer som «vice chairman in Protector Forsikring ASA Arve Ree»
const SELSKAP = `(?:[${U}0-9][\\p{L}0-9&.'’\\-]*\\s+){1,6}(?:ASA|AS|Ltd\\.?|Limited|plc|SE|AB)`;
const WHO = [
  // «Brimar AS, a company fully owned by primary insider and board member in PPI Public Property Invest AB, Martin Mæland, has …»
  [new RegExp(`(?:primary insider|primærinnsider)\\s+(?:and|og)\\s+(${ROLE})\\s+(?:in|of|i)\\s+${SELSKAP},\\s+(${NAME})(?=,|\\s+(?:has|har)\\b)`, 'u'), 2, 1],
  // «Kristin Skau Åbyholm er styremedlem i Eiendomsspar» / «Jan Ragnar Herud, a member of the Board»
  [new RegExp(`(${NAME})\\s+er\\s+(?:også\\s+)?(${ROLE})(?=\\s|[,.])`, 'u'), 1, 2],
  // «Tove Raanes, who serves as a director on the board» / «Martina Merz, Yara's member of the Board»
  [new RegExp(`(${NAME}),\\s+(?:who (?:serves|acts|is)(?: as)?(?: a| an| the)?|[\\p{L}]+['’]s)\\s+(${ROLE})`, 'u'), 1, 2],
  // «AWC AS, a related party to vice chairman in Protector Forsikring ASA Arve Ree, has today …»
  [new RegExp(`(?:related (?:party|company|person) (?:to|of)|close(?:ly)?[ -]associated?(?: person| party| company)? (?:of|to|with)|(?:closely )?related to|nærstående (?:til|av))\\s+(?:the\\s+)?(${ROLE})\\s+(?:in|of|i)\\s+${SELSKAP},?\\s+(${NAME})`, 'u'), 2, 1],
  // «Stuart Winter, primary insider and Country Manager UK in Protector Forsikring ASA, has today …»
  [new RegExp(`(${NAME}),\\s+(?:a |the )?(?:primary insider|primærinnsider)(?:\\s+(?:and|og)\\s+([\\p{L}][\\p{L} &\\-]{2,60}?)(?=\\s+(?:in|of|at|i)\\s|,))?`, 'u'), 1, 2],
  // «PBB Protection ApS, a close associate of CEO and primary insider Peter Bjørn Bertelsen»
  [new RegExp(`(?:close(?:ly)?[ -]associated?(?: person| party| company)?|nærstående)\\s+(?:of|to|til|av)\\s+(?:the\\s+|our\\s+|its\\s+)?(?:(${ROLE})(?:\\s+(?:and|og)\\s+(?:a\\s+)?(?:primary insider|primærinnsider)(?:\\s+in\\s+the\\s+[Cc]ompany)?)?[,]?\\s+)?(${NAME})`, 'u'), 2, 1],
  // «related to Mr. Tor Olav Trøim, a director of the Company»
  [new RegExp(`(?:related to|on behalf of|by)\\s+(?:Mr\\.?|Mrs\\.?|Ms\\.?|Dr\\.?)?\\s*(${NAME}),\\s+(?:a |an |the |our )?(${ROLE})`, 'u'), 1, 2],
  // «Primary insider Ole Kristian Sørlie, Head of Finance of …»
  [new RegExp(`(?:[Pp]rimary [Ii]nsider|PDMR|[Pp]rimærinnsider)\\s+(${NAME}),\\s+(?:a |an |the )?(${ROLE})`, 'u'), 1, 2],
  // «Vidar Hasund, Contracted Chief Financial Officer of …» / «Kathleen Offman Mathisen, CHRO in …»
  [new RegExp(`(${NAME}),\\s+(?:a |an |the |our )?(${ROLE})`, 'u'), 1, 2],
  // «board member and primary insider Ashkan Senobari, purchased» / «CEO Jon Smith has bought»
  [new RegExp(`(${ROLE})(?:\\s+(?:and|og)\\s+(?:primary insider|primærinnsider))?[,]?\\s+(?:Mr\\.?\\s+|Mrs\\.?\\s+|Ms\\.?\\s+)?(${NAME})[,]?\\s+(?:in|of|i|has|have|had|bought|sold|purchased|acquired|har|kjøpte|solgte|on)\\b`, 'u'), 2, 1],
  // «a close associate of CEO of Scanfiber Composites A/S and primary insider Peter Bjørn Bertelsen, has»
  [new RegExp(`(?:and|og)\\s+(?:primary insider|primærinnsider)\\s+(${NAME})(?=,|\\s+(?:has|har)\\b)`, 'u'), 1, 9],
  // «a close associate of Co-founder and Board observer Stein Ove Eriksen, has»: navnet rett foran verbet
  [new RegExp(`(?:associat\\w*|related party|nærstående)\\s+(?:of|to|with|til)\\s+[^.;]{0,110}?(${NAME})(?=,?\\s+(?:has|have|har)\\b)`, 'u'), 1, 9],
];
// Skjemafelt i MAR-meldinger: «Name: Ola Nordmann», «Position/status: CEO»
const FIELD_NAME = new RegExp(`(?:^|\\n|\\s)(?:Name|Navn)(?: of (?:the )?(?:primary insider|person|PDMR))?\\s*:\\s*(${NAME})`, 'u');
const FIELD_ROLE = /(?:Position(?:\/status)?|Stilling(?:\/status)?|Rolle)\s*:\s*([^\n:]{2,60}?)(?=\s{2,}|\n|\s+[A-Z][a-z]+\s*:|$)/;

export const cleanName = n => String(n || '').replace(/^(?:(?:Mr|Mrs|Ms|Miss|Dr|Sir|Herr|Fru)\.?\s+|(?:Primary\s+)?Insider\s+|PDMR\s+|Primærinnsider\s+)+/i, '').replace(/[,.]$/, '').trim();
const okName = n => n && n.split(/\s+/).length >= 2 && n.length <= 60 && !NOT_NAME.test(n);

export function who(t = '') {
  for (const [re, ni, ri] of WHO) {
    const m = t.match(re);
    if (m && okName(cleanName(m[ni]))) return { navn: cleanName(m[ni]), rolle: (m[ri] || '').trim() || null };
  }
  const f = t.match(FIELD_NAME);
  if (f && okName(cleanName(f[1]))) return { navn: cleanName(f[1]), rolle: t.match(FIELD_ROLE)?.[1]?.trim() || null };
  return null;
}

// Antall aksjer: alle skilletegn er tusenskille. Kurs: siste skilletegn er desimaltegn (men «1,200» med tre sifre etter er tusen).
const int = s => { if (!s) return null; const n = Number(String(s).replace(/[\s .,]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
const dec = s => {
  if (!s) return null; let t = String(s).replace(/[\s ]/g, '').replace(/[.,]$/, '');
  const i = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  if (i >= 0) t = t.slice(0, i).replace(/[.,]/g, '') + '.' + t.slice(i + 1);
  const n = Number(t); return Number.isFinite(n) && n > 0 ? n : null;
};
const N = '(\\d[\\d\\s\\u00a0.,]*\\d|\\d)';

/** Avsnitt uten topplinjer, kontaktinfo og standardtekst. */
export function paragraphs(body = '') {
  return String(body).replace(/\r/g, '').split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').trim())
    .filter(p => p.length > 40 && !/^\d{1,2}\.\d{1,2}\.\d{4}\s+\d{1,2}:\d{2}/.test(p) && !/^(contacts?|kontakt|attachments?|vedlegg|for further (?:information|queries)|this information is subject|denne opplysningen er|this (?:stock exchange )?announcement)/i.test(p));
}

/** «ABOUT THOR MEDICAL ASA» / «Om selskapet»: selskapets egen beskrivelse, brukt på aksjesiden. */
export function about(body = '') {
  const raw = String(body).replace(/\r/g, '');
  const m = raw.match(/\n\s*(?:ABOUT|About|OM|Om)\s+(?:THE COMPANY|the Company|SELSKAPET|selskapet|[^\n]{2,60})\s*:?\s*\n+([\s\S]{60,1500}?)(?:\n\s*\n\s*(?:[A-ZÆØÅ][A-ZÆØÅ &.,'-]{3,60}|[A-Z][\w ]{2,30}:)\s*\n|\n\s*\n\s*(?:For (?:further|more) information|Contacts?|ATTACHMENTS|Important|Disclaimer|Forward-looking|This information)|$)/);
  if (!m) return null;
  const t = m[1].replace(/\s+/g, ' ').replace(/\s*-\s*https?:\/\/\S+/g, '').trim();
  return t.length >= 60 ? t.slice(0, 700).replace(/\s\S*$/, t.length > 700 ? ' …' : '') : null;
}

const SELSK = "(?:AS\\s[A-ZÆØÅ][\\p{L}&-]+|[A-ZÆØÅ][^,:;]{1,60}?\\s(?:AS|ASA|ApS|A\\/S|AB|Ltd\\.?|Limited|LLC|GmbH|Inc\\.?|Corp\\.?|S\\.A\\.|SA|Holding|Holdings))";
const FORAN = "(?:\\([^)]{5,45}\\)[\\s,–-]*)?(?:The [Cc]ompany has (?:today )?been (?:informed|notified) that\\s+)?(?:[^:]{0,40}\\d{4}\\s+[-–]+\\s+)?(?:[^:]{0,60}:\\s+)?(?:On\\s+\\d[^,]{3,20},\\s+)?(?:Den\\s+\\d[^,]{3,20}\\s+)?";
/** Selskapet som handlet, når det ikke er innsideren selv: «AWC AS, a related party to …», «Kvantia AS har i dag kjøpt …». */
export function via(t = '', navn = '') {
  const s = String(t), NAER = '(?:close(?:ly)?[ -](?:associated?s?|related)|related (?:party|company)|nærstående|(?:fully |wholly |hel)?(?:owned|eid|eiet)\\s+(?:by|av))';
  const m = s.match(new RegExp(`^${FORAN}(${SELSK}),?\\s+(?:which is\\s+)?(?:(?:a|an|et)\\s+)?(?:(?:legal entity|company|person|party|selskap)\\s+)?(?:som er\\s+)?${NAER}`, 'iu'))
    || s.match(new RegExp(`\\b(?:by|av)\\s+(${SELSK}),\\s+(?:a|et)\\s+(?:legal entity|company|person|party|selskap)\\s+(?:som er\\s+)?${NAER}`, 'u'))
    || (navn && !s.includes(navn) ? s.match(new RegExp(`^${FORAN}(${SELSK})\\s+(?:has|have|har|purchased|acquired|bought|sold|kjøpte|solgte)\\s`, 'u')) : null)
    || (/nærstående|aksjonær i|eid av|heleid/i.test(s) ? s.match(new RegExp(`^${FORAN}(${SELSK})\\s+har\\s`, 'u')) : null);
  const v = m?.[1].trim(); return !v || (navn && v.includes(navn)) ? null : v;
}
/** Handlet en privatperson som er nærstående (ektefelle, barn), skal navnet ikke vises: personen har ikke selv makt. */
export function naerPerson(t = '', navn = '') {
  const m = String(t).match(new RegExp(`^${FORAN}(${NAME}),?\\s+(?:(?:a|an|en)\\s+)?(?:(?:close )?(?:person|family member)\\s+)?(?:som er\\s+)?(?:close(?:ly)? (?:related|associated?)|nærstående)\\s+(?:to|with|of|til|av)\\b`, 'u'));
  const n = m && cleanName(m[1]); return n && n !== navn && !/\b(AS|ASA|ApS|Ltd|Limited|Holding|Invest)\b/i.test(n) ? n : null;
}

/* ---------- selve handelen ----------
   Feil navn på en handel er verre enn ingen navn. Derfor leses navn bare fra teksten før kontaktopplysningene, og bare fra
   den setningen eller det avsnittet som sier at noen kjøpte, solgte eller fikk aksjer. */
const KONTAKT = /^\W*(?:for (?:further|more|additional|any|ytterligere|mer|nærmere|yderligere)\b|(?:investor|media|press|ir)?[ -]?(?:relations? )?(?:contacts?|kontakt\w*)\b|investor relations|disclosure|disclaimer|about\s+\S|om\s+(?:selskapet|[A-ZÆØÅ])|attachments?|vedlegg|this (?:information|stock|announcement|notice|release)|denne (?:opplysningen|meldingen|informasjonen)|the information|informasjonen)/i;
/** Avsnittene før kontaktinfo og standardtekst. */
function hovedtekst(body) {
  const ut = [];
  for (const raw of String(body).replace(/\r/g, '').split(/\n\s*\n|\n(?=\s*(?:[-•*]\s|\d+\.\s))/)) {
    const linjer = []; let slutt = false;
    for (const l of raw.split('\n')) { if (KONTAKT.test(l.trim())) { slutt = true; break; } linjer.push(l); }
    const p = linjer.join(' ').replace(/\s+/g, ' ').trim();
    if (p && !/^\d{1,2}\.\d{1,2}\.\d{4}\s+\d{1,2}:\d{2}/.test(p)) ut.push(p); if (slutt && ut.length) break;
  }
  return ut.slice(0, 25);
}
const PAPIR = '(?:shares?|aksjer?|egenkapitalbevis|equity (?:capital )?certificates|PCCs?)';
const KJOP = /\b(bought|purchased|acquired|subscribed|kjøpte?|tegnet|ervervet|kjøp(?= \d))\b/i, SOLGT = /\b(sold|disposed|divested|solgte?|avhendet)\b/i, FIKK = /\b(allocated|granted|received|awarded|exercised|tildelt|innløst|utøvd)\b/i;
const HANDEL = /\b(bought|purchased|acquired|subscribed|sold|disposed|divested|allocated|granted|received|awarded|exercised|kjøpt|kjøpte|solgt|solgte|tegnet|ervervet|avhendet|tildelt|innløst|utøvd|kjøp(?= \d))\b/i;
const setninger = p => p.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|No|nr|Inc|Ltd|Corp|ca|St))(?<=(?:[\p{Ll}\d)%"”]|\b(?:AS|ASA|SA|AB))[.;])\s+(?=["“]?\p{Lu})/u);
const TALL = new RegExp(`(?<![\\d.,])(\\d[\\d\\s\\u00a0.,]*\\d|\\d)\\s+(?!per\\s|pr\\.?\\s|an?\\s)(?:[\\p{L}]+-?\\s?|class [A-Z] )?${PAPIR}(?![\\p{L}])`, 'iu');
/** Antall aksjer i setningen: tallet foran «aksjer», men aldri det personen eier etter handelen. */
function antall(set) {
  const t = set.split(/(?:\.\s|,\s|\s)(?:Following|After|Etter)\s/)[0].split(/\b(?:and |og )?(?:now |then |will )?(?:holds?|owns?|eier|beholdning|holding of)\b/i)[0].replace(/\b\d{1,2}\.?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)(?:\s+\d{4})?/gi, 'dato');
  return int(t.match(TALL)?.[1]);
}
const PROGRAM = /(?:employees?|ansatte\w*)[^.]{0,90}(?:share|aksje|egenkapitalbevis|certificates)[^.]{0,40}(?:program|plan|scheme|ordning)|(?:aksjespare|aksjekjøps|spare|aksjekjøp)program|(?:share|savings?)[- ](?:saving|purchase|savings)?[- ]?(?:program(?:me)?|plan|scheme)|incentive (?:share )?(?:purchase )?(?:program(?:me)?|plan|scheme)|incentivordning|on behalf of (?:its |the )?(?:employees|company)|på vegne av (?:ansatte|selskapet)|reinvest|offer(?:ed)? (?:eligible )?employees|employees? (?:have )?purchased|\d+ ansatte|buy-?back|tilbakekjøp/i;
// Setninger om mange deltakere samlet, om opsjonskontrakter og om at ingen handlet, sier ikke hva én person gjorde
const SAMLET = /^(?:totalt|til sammen|in total|a total of|\d[\d ]*)\b[^.]{0,80}(?:deltakere|ansatte|employees|participants)/i, DERIVAT = /\b(?:strike|expiry|contract size|call options?|put options?)\b/i, INGEN = /^(?:no shares|ingen (?:aksjer|egenkapitalbevis))\b/i;
const FLERE = /following (?:\w+ )?(?:primary insiders|insiders|persons|PDMRs|transactions made by|subscriptions)|(?<!the )\bprimary insiders\b|(?:følgende|flere|har) primærinnsidere|primærinnsidere i\b|persons discharging/i;

/** Plukker ut kjøp/salg, antall, kurs, valuta og hvem som handlet. */
export function parseInsider(body = '', title = '') {
  const P = hovedtekst(body), lange = P.filter(p => p.length > 40), first = lange[0] || P[0] || '', ref = p => /^(?:reference is|reference to|with reference|det vises|viser til|not for release)/i.test(p.replace(/^[^:]{0,60}:\s+/, ''));
  const alle = P.flatMap(p => setninger(p).map(x => ({ p, x }))).filter(o => !ref(o.x) && !INGEN.test(o.x) && !/^(?:following|after|etter)\b/i.test(o.x));
  // Setningen med selve handelen: verb og antall i samme setning, ellers bare verbet
  const S = alle.find(o => HANDEL.test(o.x) && antall(o.x)) || alle.find(o => HANDEL.test(o.x)) || null, set = S?.x || '';
  const kode = t => (SOLGT.test(t) ? 'S' : KJOP.test(t) ? 'K' : FIKK.test(t) ? 'T' : '');
  const start = (title + ' ' + (ref(first) ? '' : first)).toLowerCase();
  let k = kode(set) || (/\b(sold|sells|sale of|disposed|divest\w*|solgt|selger|salg av)\b/.test(start) ? 'S' : /\b(bought|buys?|purchased?|acquired?|subscribed|kjøpt|kjøper|kjøp av|tegnet|ervervet)\b/.test(start) ? 'K' : /\b(allocat\w*|grant\w*|tildelt|tildeling|awarded|exercis\w*|innløst|vested|settlement of)\b/.test(start) ? 'T' : 'U');
  const hode = [title, ...lange.slice(0, 2)].join(' '), personer = new Set([...set.matchAll(/(?:close(?:ly)?[ -]associated?(?:\s\w+)?|nærstående)\s+(?:of|to|with|til)/gi)].map(m => m.index)).size;
  // Hvem: først i setningen, så i avsnittet den står i, så i et avsnitt som selv nevner en handel
  let w = who(set) || (S && setninger(S.p).map(who).find(Boolean)) || (!ref(first) && who(first)) || null;
  if (!w) for (const p of P.slice(0, 8)) if (!ref(p) && /owned by|eid av|er (?:styre|vara|primær)|holdes av/i.test(p) && (w = who(p))) break;
  const f = String(body).match(FIELD_NAME); if (!w && f && okName(cleanName(f[1])) && !KONTAKT.test(body.slice(Math.max(0, f.index - 60), f.index).trim())) w = { navn: cleanName(f[1]), rolle: body.match(FIELD_ROLE)?.[1]?.trim() || null };
  const liste = P.filter(p => /^(?:[-•*]|\d+\.)\s/.test(p) && who(p)).length;
  const flere = personer > 1 || liste > 1 || (FLERE.test(hode) && !(S && who(set) && liste < 1));
  if (DERIVAT.test(set)) k = 'U';
  if (SAMLET.test(set) ? PROGRAM.test(hode + ' ' + set) : PROGRAM.test(hode) && !who(set)) { k = k === 'T' ? 'T' : 'A'; w = null; } // selskapets program for ansatte, ikke en innsiders eget valg
  else if (flere) w = null;
  let ant = k === 'U' || (flere && k !== 'A') ? null : antall(set) || null;
  const lead = [set, S?.p || '', first, ...lange.slice(0, 3)].join(' \n ');
  const cm = lead.match(new RegExp(`(NOK|EUR|USD|SEK|DKK|GBP|kr\\.?)\\s*${N}\\s*(?:per|pr\\.?|/)\\s*(?:share|aksje|egenkapitalbevis)`, 'i'))
    || lead.match(new RegExp(`(?:average\\s+)?(?:price|kurs|pris|snittkurs|snittpris)(?:\\s+per\\s+(?:share|aksje))?\\s+(?:of\\s+|på\\s+)?(NOK|EUR|USD|SEK|DKK|GBP|kr\\.?)?\\s*${N}(?:\\s*(NOK|EUR|USD|SEK|DKK|GBP))?`, 'i'))
    || lead.match(new RegExp(`\\bat\\s+(NOK|EUR|USD|SEK|DKK|GBP)\\s*${N}`, 'i')) || lead.match(new RegExp(`\\btil\\s+(NOK|EUR|USD|SEK|DKK|GBP|kr\\.?)\\s*${N}`, 'i'));
  const kurs = cm ? dec(cm[2]) : null, cur = cm ? ((cm[1] || cm[3] || 'NOK').toUpperCase().replace(/^KR\.?$/, 'NOK')) : null;
  const priv = w ? naerPerson(set, w.navn) : null, v = w && !priv ? via(set, w.navn) || via(S?.p || first, w.navn) : null, uten = t => priv ? t.replaceAll(priv, 'En nærstående') : t;
  return { k, ant: ant && ant < 1e10 ? ant : null, kurs: kurs && kurs < 1e6 ? kurs : null, cur, tekst: uten(ref(first) && S ? S.p : first).slice(0, 450),
    ...(w ? { navn: w.navn, rolle: w.rolle } : {}), ...(v ? { via: v } : {}), ...(priv ? { naer: 1 } : {}), ...(flere && k !== 'A' ? { flere: 1 } : {}), om: about(body) };
}

/** Flaggemeldinger: hvem passerte en eierandelsgrense, i hvilken retning, og ny andel. */
export function parseFlagging(body = '', title = '', issuer = '') {
  const ps = paragraphs(body), first = ps.slice(0, 2).join(' ').slice(0, 900);
  const t = (title + ' ' + first).toLowerCase();
  const retning = /\b(upward|above|exceed\w*|increas\w*|acquired|bought|purchased|kjøpte|crossed above|over\s+\d)/.test(t) ? 'opp'
    : /\b(downward|below|fallen|fell|decreas\w*|reduc\w*|sold|disposed|solgte|crossed below|under\s+\d)/.test(t) ? 'ned' : '';
  // Ny andel: tallet rett etter «holds/now owns/total of/representing/tilsvarende», ellers siste prosent i teksten
  const P = '(\\d{1,3}(?:[.,]\\d{1,4})?)\\s?(?:%|per\\s?cent|prosent)';
  const after = first.match(new RegExp(`(?:now\\s+(?:holds?|owns?)|holds?|owns?|total(?:\\s+holding)?\\s+of|representing|corresponding to|equal to|tilsvarende|totalt|utgjør|eier nå)[^.%]{0,80}?${P}`, 'i'));
  const pcts = [...first.matchAll(new RegExp(P, 'gi'))].map(m => Number(m[1].replace(',', '.'))).filter(n => n > 0 && n <= 100);
  const pst = after ? Number(after[1].replace(',', '.')) : pcts.length ? pcts[pcts.length - 1] : null;
  const norm = x => x.toLowerCase().replace(/[^\p{L}\d]/gu, '');
  const FORM = '(?:Corporation|Corp\\.?|AS|ASA|AB|ApS|A\\/S|Ltd\\.?|Limited|LLC|LLP|LP|L\\.P\\.|Inc\\.?|plc|PLC|GmbH|SE|AG|N\\.V\\.|S\\.A\\.|SA|S\\.à r\\.l\\.|Sàrl|KS|Oyj|Holding|Holdings|Fund|Fondet|Folketrygdfondet)';
  const cands = [...first.matchAll(new RegExp(`((?:[${U}0-9][\\p{L}&.'\\-0-9]*\\s){0,6}${FORM})(?=[\\s,.)"'(]|$)`, 'gu'))].map(m => m[1].trim().replace(/^.*\p{Ll}{2}[.:]\s+/u, '')) // fjerner setningen foran, men ikke forkortelser som «J.P.»
    .filter(c => c.split(/\s+/).length >= 2 && !/^\d/.test(c) && (!issuer || norm(c) !== norm(issuer)) && !/^(The|Notification|Disclosure|Reference|Oslo|Please)\b/.test(c));
  // Personer som flagger: «Kjell Inge Røkke has …» (navn før verb)
  const person = first.match(new RegExp(`(${NAME})(?:,| has| have| through| via| and)`, 'u'))?.[1];
  // Eier i tittelen («The Goldman Sachs Group, Inc. Disclosure in BLUENORD ASA») eller «on behalf of Bank of America Corporation»
  const tm = (String(title).match(/^(.{3,80}?)[,:]?\s+(?:-\s+)?(?:disclosure|notification|melding)\s+(?:in|of|i)\b/i) || String(title).match(/^(.{3,60}?)\s*:\s*(?:shareholding\s+)?disclosures?\s+(?:on|in)\b/i))?.[1]?.trim();
  const fromTitle = tm && !/(mandatory|major|shareholding|holdings?\b|notification|disclosure|flagging|melding|the company|:)/i.test(tm) && !norm(issuer).includes(norm(tm)) ? tm : null;
  const ob = first.match(/on behalf of\s+(?:the\s+)?([A-Z].{2,80}?)(?=\s+(?:in respect|regarding|relating|in|for|concerning|with)\b|[,(]|\.\s|$)/)?.[1]?.trim();
  const holder = fromTitle || ob || cands.find(c => !norm(issuer).includes(norm(c))) || (person && okName(cleanName(person)) ? cleanName(person) : null);
  return { retning, pst: pst && pst <= 100 ? pst : null, eier: holder || null, tekst: first.slice(0, 450), om: about(body) };
}
