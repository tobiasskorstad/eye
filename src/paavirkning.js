// Hvem som prøver å påvirke Stortinget, og når du kan gjøre det selv: høringer, frister, innspill, møtedager og saker
// regjeringen har varslet. Alt kommer fra Stortingets åpne data.
// Privatpersoner sender også inn høringssvar. Et svar viser ofte hva de mener politisk, så navnene deres lagres aldri:
// bare navn som helt klart er en organisasjon, tas med. Resten telles.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { getJson } from './http.js';
import { parseMsDate } from './stortinget.js';
import { orgName, programOrgs } from './horinger.js';
import { FORNAVN as VANLIGE } from './fornavn.js';

// Flere fornavn enn i appen: her er det viktigere å unngå personer enn å få med alle organisasjoner
export const FORNAVN = new Set([...VANLIGE, ...'aase abdi abdul abdullah adele agnete ahmed aida aina aleksander alexandra alise alma amalie amanda amina amund anastasia anders andreassen andrine andré anette angela anikken anine anlaug ann-kristin ann-mari annbjørg anne-grete anne-lise anne-marie annelise annika anniken ansgar anton arnhild arnt arthur arvid asbjørg ase aslak aslaug astri august aurora axel barbro beate beathe bente bergljot berit bernhard bernt bjarte bjørg-karin bjørnulf bodil borghild brage brit brita brith britt britt-marie bror brynhild brynjar bård børge carl-erik casper cato cecilia celine charlotta christel christen christer christin claudia claus conny dag-erik dagrun daniela daniella danielle dina dorte dorthe ebba edel edvard edvin egil eigil eilert eilif eilin einar eira eirik eirin eivind eldar eldbjørg elena eli elias elin elina eline elisa elisabeth elise elizabeth ella ellen ellinor elsa else else-marie elvira embla emil emilie emily emma endre erica erik erika erlend erling ernst espen ester esther eugen eva evelyn even evy fatima felix filip finn fredrik frida fride fridtjof frode frøydis gabriel gabrielle geir georg gerd gerda gina gisle gjermund glenn gorm greta grete grethe gro gry gudbrand gudmund gudny gudrun gunhild gunn gunnar gunnhild gunvor guri guro gustav guttorm hallgeir hallvard halvard halvor hamza hanna hannah hanne hans harald harriet hassan hedda hedvig hege heidi helen helena helene helga helge helle henning henriette henrik henry herman hermann hermod hilda hilde hildegunn hugo håkon håvard ibrahim ida idar idun inga ingar inge ingebjørg ingeborg inger ingrid ingunn ingvar ingvild iren irene iris isabel isabell isak ivar iver jack jacob jacqueline jakob jan jan-erik jane janne jannicke jarle jasmin jeanette jennifer jenny jens jesper jim jo joachim joakim johan johanna johanne johannes john johnny jon jon-arne jonas jonathan jone jorid jorunn josef josefine joseph jostein judith julia julian julie jøran jørgen jørn jørund kai kaia kaja kamilla karen kari karianne karin karina karine karl karoline karsten kasper katarina kate katharina kathrine katinka katja katrine kenneth ketil khalid kim kine kirsten kirsti kitty kjartan kjell kjellaug kjersti kjetil klara klaus knut konrad kristen kristian kristiane kristin kristina kristine kristoffer kåre laila lars lars-erik lasse laura lea leif leila lena lene leo leon leonard liam lidia lill lilly lina linda line linn linnea lisa lisbet lisbeth lise liss liv liv-marit loke lotte louise lucas ludvig lukas lydia lykke mads magda magne magnhild magnus maja malene malin maren margaret margareta margareth margrete margrethe margunn mari maria marian mariann marianne marie mariell marina marit marita marius markus marta marte martha marthe marthine martin martine mary mathea mathias mathilde matias mats mattis maud max may may-britt merete merethe mette mia michael michelle mikael mikkel milla mille mina mira miriam mohamed mohammad mohammed mona monica monika morten muhammad målfrid møyfrid nadia nancy nansy natalie nathalie nelly nicolai nicolay nicoline nikolai nils nina noah nora nour oda odd oddbjørn oddny oddvar olaf olai olaug olav ole olga oline oliver olivia omar oscar oskar osman ottar otto ove paal pal patricia patrick patrik paul paula paulina peder per per-arne pernille peter petra petter philip pia pål pål-erik ragna ragnar ragnhild ragni rakel ralf randi rannveig rasmus rebecca rebekka reidar reidun remi renate rene richard rikard rikke rita roar robert robin roger rolf rolv ronald ronny roy ruben runa rune rut ruth rønnaug sander sandra sara sarah sebastian selma sigbjørn sigmund signe sigrid sigrun sigurd sigve silje silvia simen simon sindre siren siri sissel siv sivert siw snorre sofia sofie solbjørg solfrid solgunn solrun solveig sondre sonja sophie steffen stein stein-erik steinar sten stephanie stian stig stine storm sturla sunniva susann susanna susanne svanhild svein sven sverre sylvi sylvia synne synnøve søren tale tarjei tea teresa terese terje thea theodor therese thomas thor thoralf thorbjørn thore thorleif tilde tim tina tine tiril tobias tom tommy tone tonje tor tora torbjørg torbjørn tord tore torgeir torger torgny torgunn torhild toril torill torkel torkild torleif torleiv tormod torolf torstein torunn tove toya trine trond trude truls trygve trym tuva tyra ulf ulla ulrik una unn unni ursula vanessa vebjørn vegar vegard vera veronica veronika vibeke victor victoria vidar vigdis viggo viktor viktoria vilde vilhelm vilja vivi vivian wenche werner wilhelm william willy yasmin ylva yngvar yngve yngvild yusuf yvonne ådne åge åsa åse åshild åsmund åsne åste øivind ørjan øystein øyvind'.split(' ')]);

export const VERSJON = 2; // øk når reglene for navn endres, så alt leses på nytt
const api = p => `${config.stortingetApi}/${p}${p.includes('?') ? '&' : '?'}format=json`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const FORM = /(?<![\p{L}\d])(AS|ASA|SA|BA|ANS|DA|KF|IKS|HF|RHF|KFUK|KFUM|BBL|IL|UL|STI|Ltd|AB|ApS|BV)(?![\p{L}\d])|\s(as|asa|sa|ba)$/u;
const ORD = /forbund|forening|foreining|organisasjon|landslag|kvinnelag|idrettslag|velforening|bondelag|sauelag|\p{L}{4,}lag(et)?(?![\p{L}])|sametinget|råd(et)?(?![\p{L}])|selskap|kommune|universitet|høgskole|høyskole|institutt|senter(et)?(?![\p{L}])|(?<![\p{L}])(norge|norges|norsk|norske|noregs|norway|norwegian|nordic|nordisk|nasjonal\p{L}*|statens|sámi|samisk\p{L}*)(?![\p{L}])|industri|sjømat|energi(?![\p{L}])|union|akademi|nettverk|aksjon(en)?(?![\p{L}])|kirke|partiet(?![\p{L}])|(?<![\p{L}])(venstre|høyre|rødt|sosialistisk|senterungdommen?|arbeiderparti)(?![\p{L}])|ungdom(men)?(?![\p{L}])|stiftelse|fond(et)?(?![\p{L}])|bank(en)?(?![\p{L}])|forsikring|direktorat|tilsyn|(?<![\p{L}])samfunn|komit[eé]|sammenslutning|allianse|klynge|bedrift|arbeidsgiver|næringsliv|nei til|(?<![\p{L}])ja til|forum(et)?(?![\p{L}])|museum|museene|teater|teatr|orkester|festival|bibliotek|sykehus|sjukehus|helseforetak|klinikk|skole(r|n|ne)?(?![\p{L}])|barnehage|misjon|røde kors|rederi|lufthavn|flyplass|gruppen|konsern|ombud|direktør|biskop|bispedømm|klubb|avdeling|(?<![\p{L}])avd\.|sentral(en)?(?![\p{L}])|tjeneste|spekter|folkehøg|studentsam|elevorg|advokatfirma|consulting|solutions|research|foundation|association|federation|council|society|international|initiativ|kampanje|bevegelse|koalisjon|medisinsk|advokat(forening|er)|legene(?![\p{L}])|lærerne(?![\p{L}])|journalist|media(?![\p{L}])|presse|mediebedrift|akvakultur|oppdrett|fiskarlag|fylkeslag|skolekorps|musikkorps|speider|skytter|turnkrets|sokn(?![\p{L}])|helse og velferd|statsforvalt|støttegrupp|aksjonsgrupp|rådgivning|foreldreutvalg|departement|senterparti(?![\p{L}])|pårørendeorg|høgskule|brukerutvalg|bygdelag|samfunnshus|studieforbund|frivillighet/iu;
const KJENTE = new Set('abelia akademikerne amnesty bellona besteforeldreaksjonen biblioteksentralen bondens-marked drivkraft-norge econa elbil elkem equinor finans-norge fagforbundet fellesforbundet framtiden-i-våre-hender forleggerforeningen forskerforbundet framtiden greenpeace hydro ikt-norge ineos juristforbundet kirkens-bymisjon kirkens-nødhjelp lederne legeforeningen miljøpartiet naturvernforbundet negotia nito noah nho nsf oljedirektoratet parat posten redd-barna regnskogfondet røde-kors spekter statkraft statnett tekna telenor tibe-samfunn unicef unio utdanningsforbundet virke wwf yara ys zero altinget nav mental-helse plan-international care-norge leve kreftforeningen dyrevernalliansen norfund innovasjon-norge kompass fairtrade nærbø human-rights-service human-etisk-forbund changemaker spire attac agenda civita manifest tenk tankesmien-agenda skaperkraft norskog fiskebåt norsma obos tine lyse nordkraft aker-bp akerbp conocophillips storebrand elmera-group aleris volvat visitoslo konkraft kabb forut bioarctic snap-inc løvemammaene huseierne politijuristene klimarealistene kystterminalene boligprodusentene natteravnene banevokterne sanitetskvinnene q-meieriene erfaringssentrum frelsesarmeen iarbeid jussbuss juss-buss kraftfylka optikerbransjen preventio forandringsfabrikken jussformidlingen kontoret-for-fri-rettshjelp krisesentersekretariatet musikk-i-fengsel-og-frihet skogkurs støttegruppa-25-juni voksne-for-barn balansekunst grafill gramart norwaco operanorge safemuse kulturrom tverga flyktninghjelpen langsikt mir sabima selvhjelp-for-innvandrere-og-flyktninger østlandssamarbeidet osloregionen trafoen norecopa grid-arendal ung-i-kor ammehjelpen hivnorge hiv-norge melanor ønsketransporten amathea barselopprøret foreldreopprøret livsglede-for-eldre digni fn-sambandet hyperion sex-og-politikk smarttelefonfri-barndom barnevakten bunadsgeriljaen fylkesordførerne trygg-trafikk veien-tilbake blå-kors medvind-assistanse det-hvite-bånd skoleflomlys felleskjøpet-rogaland-agder sos-barnebyer krafttak-for-sang billedkunstnerne-i-oslo danseinformasjonen justismuseet slekt-og-data film-kino back-in-the-ring anker-sti juvente natur-og-ungdom juridisk-rådgivning-for-kvinner for-fangers-pårørende maritime-cleantech ruteretur partnership-for-change mennesker-i-fokus dyrebeskyttelsen velferdstinget-i-oslo-og-akershus ett-slag-av-gangen unge-funksjonshemmede framtida-i-våre-hender lokalstyret-i-longyearbyen longyearbyen-lokalstyre litteraturhuset-i-skien tannleger-i-privat-sektor tannleger-i-privat-sektor-tips tekna-student helsesykepleierne-nsf barnesykepleierne-nsf psykisk-helse-og-rus-nsf stopp-metanhemmere metanhemmere delta styrke yleiskielen-tulevaisuus skift jenter-og-teknologi trafikkatferd amcar creo kopinor grønt-landtransportprogram flyte sanofi pro-sentret la-humla-suse luftmilitært-samfund hafslund kvinnefronten bremnes-seashore andøya-space-education unge-kunstneres-samfund leger-uten-grenser reitan-retail kvensk-fremtid-yleiskielen-tulevaisuus pfizer schibsted csl-seqirus refuel amcar-refuel ungt-entreprenørskap lærerstudentene oscarsborgoperaen naturviterne for-dyrene stange-almenning sikker-på-sykkel sykkelvenner menneskeverd ly-for-deg-med-en-oppvekst-preget-av-voksnes-rus for-jernbane krf-kvinner filmreg sendt-bort det-hjelper leverandørutviklingsprogrammet opplysningskontoret-for-nikotinprodukter'.split(' '));
const PRIVAT = /privat|borger|(?<![\p{L}])(student|elev|pensjonist|anonym|innbygger|mor|far|bestemor|bestefar|besteforelder|forelder|foreldre til|enkeltperson|lærer|lege|sykepleier|psykolog|advokat|bonde|gårdbruker|ingeniør|sivilingeniør|fisker|jordmor|tannlege|veterinær|forsker|professor|dr|mr|fru|hr|ph\.?d|individ|selvstendig|medlem|velger|skattebetaler|meg selv|ingen|egen)(?![\p{L}-])/iu;
// Når det første ordet er ett av disse, er resten en avdeling: «NHO Reiseliv», «Parat NAV», «Frelsesarmeens rusomsorg»
const FORST = /^(NHO|LO|YS|NITO|NSF|NOAH|LHL|NHF|LFPS|LKB|FFO|SAFO|PEF|GCE|NCE|URO|BUL|UL|4H|KS|FSi|Tekna|Virke|Parat|Unio|Delta|Actis|Abelia|Redd Barna|Blå Kors|Frelsesarmeens?|Krafttak for sang|NTL|MA|MiR|LIM|KSI|Lions Club|Reinbeitedistrikt)(?![\p{L}\d])/u;
// Skriver noen dette, er det en privatperson uansett hva annet som står der
const SELV = /priva[a-z]*\s*pers|anonym|enkeltperson|som privat|fagperson|(?<![\p{L}])privat(?![\p{L}])(?!.*(sektor|forbund|forening))/iu;
const STED = new Set('oslo bergen trondheim stavanger agder rogaland vestland vestlandet østlandet sørlandet viken innlandet nordland troms finnmark troms-og-finnmark telemark vestfold vestfold-og-telemark telemark-vestfold møre-og-romsdal trøndelag østfold buskerud akershus norge person navn klassisk operasjon no'.split(' '));
const ETTERNAVN = new Set('berg lie dahl lund moen hagen bakke haug vik strand lunde aas ås sæther bakken solli moe holm nygård holen mork oen mo lian kleppe ruud rød eide næss foss hauge'.split(' '));
const nokkelord = s => s.replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '');
const navneord = w => /^\p{Lu}[\p{Ll}'’-]+$/u.test(w);

/** Rydder et navn slik det står i skjemaet: «Bømlo Nei til EU v/leder Kari Nordmann|» → «Bømlo Nei til EU». */
export function ryddOrg(s) {
  let t = String(s || '').replace(/<[^>]*>/g, ' ').replace(/[|_*"«»“”]/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/[\s,;(–-]*(?:org\.?\s*(?:nr|nummer)?\.?:?\s*)?\(?\d{3}\s?\d{3}\s?\d{3}\)?\s*$/i, '').replace(/,\s*\d{4}\s+\p{Lu}[\p{L} ]+$/u, ''); // org.nr. og postadresse
  t = t.replace(/[\s,;–-]+(?:v\/|ved\s+(?=(?:\p{Ll}+\s+)?\p{Lu})|att\.?:?\s|c\/o\s|på vegne av\s).*$/iu, '').split(/\s*;\s*/)[0];
  const deler = t.split(/\s+[–-]\s+|,\s+/); // «Foreningen X, Kari Nordmann» → «Foreningen X»
  if (deler.length > 1) { const sist = deler.at(-1).split(' '); if (sist.length >= 2 && sist.length <= 4 && FORNAVN.has(sist[0].toLowerCase()) && !ORD.test(deler.at(-1))) t = t.slice(0, t.lastIndexOf(deler.at(-1))).replace(/[\s,–-]+$/, ''); }
  return t.replace(/^[\s.,;:–-]+|[\s,;:–-]+$/g, '').trim();
}
/** Sant bare når navnet helt klart er en organisasjon. Er vi i tvil, regnes det som en privatperson. */
export function erOrg(navn, kjent = null) {
  const s = String(navn || '').trim(); if (s.length < 2 || s.length > 140 || !/\p{L}{2}/u.test(s) || /^[\d\s]+$/.test(s) || /@|https?:/.test(s)) return false;
  const nk = nokkelord(s); if (STED.has(nk) || SELV.test(s.replace(/i privat sektor/i, ''))) return false;
  if (KJENTE.has(nk) || kjent?.has(orgKey(s))) return true;
  if (PRIVAT.test(s) && !/forbund|forening|organisasjon|småbrukarlag/i.test(s)) return false;
  const w = s.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/);
  // Et fornavn fulgt av et ord som kan være etternavn: bare selskapsform eller stiftelse gjør det til en organisasjon
  const harNavn = w.some((x, i) => FORNAVN.has(x.toLowerCase()) && w[i + 1] && navneord(w[i + 1]) && !ORD.test(w[i + 1]));
  if (harNavn) return /(?<![\p{L}])(ASA?|SA)(?![\p{L}])/u.test(s) || /stiftelse/i.test(s);
  if (FORST.test(s) || /\si (NHO|LO|YS|Delta|Virke|NITO|Tekna)(?![\p{L}\d])/u.test(s)) return true;
  // «Etternavn Etternavn, rådgiver i Oslo kommune»: når det foran kommaet kan være et navn, sier ikke resten hvem som svarer
  const foran = s.split(/,|\s[–-]\s|\(/)[0].trim();
  if (foran !== s && foran.split(/\s+/).length > 1 && foran.split(/\s+/).length <= 4 && foran.split(/\s+/).every(navneord) && !ORD.test(foran) && !FORM.test(foran) && !KJENTE.has(nokkelord(foran))) return false;
  if (FORM.test(s) && w.length > 1) return true;
  if (ORD.test(s)) return !(w.length <= 3 && FORNAVN.has(w[0].toLowerCase()));
  // Forkortelser: LO, KS, NITO. Etternavn med store bokstaver skal ikke tas for en forkortelse
  if (w.length === 1 && /^[A-ZÆØÅ][A-ZÆØÅ0-9&-]{1,5}$/.test(w[0])) return !FORNAVN.has(nk) && !ETTERNAVN.has(nk) && !/SEN$|STAD$|LAND$/.test(w[0]);
  return false;
}
const ALIAS = { 'landsorganisasjonen i norge': 'lo', 'lo norge': 'lo', 'landsorganisasjonen': 'lo', 'næringslivets hovedorganisasjon': 'nho', 'hovedorganisasjonen virke': 'virke', 'virke hovedorganisasjonen': 'virke', 'arbeidsgiverforeningen spekter': 'spekter', 'yrkesorganisasjonenes sentralforbund': 'ys', 'kommunesektorens organisasjon': 'ks', 'ks kommunesektorens organisasjon': 'ks', 'equinor asa': 'equinor', 'norges bondelag': 'bondelaget', 'norges naturvernforbund': 'naturvernforbundet', 'den norske legeforening': 'legeforeningen', 'norsk legeforening': 'legeforeningen', 'juss buss': 'jussbuss', 'framtida i våre hender': 'framtiden i våre hender', 'kvinnefronten i norge': 'kvinnefronten', 'akerbp': 'aker bp', 'amcar norge': 'amcar', 'amcar norway': 'amcar', 'fellesorganisasjonen': 'fo', 'fellesorganisasjonen fo': 'fo', 'funksjonshemmedes fellesorganisasjon': 'ffo', 'hovedorganisasjonen unio': 'unio', 'legemiddelindustrien': 'lmi', 'legemiddelindustrien lmi': 'lmi', 'stiftelsen kirkens bymisjon': 'kirkens bymisjon', 'miljøstiftelsen zero': 'zero', 'miljøstiftelsen bellona': 'bellona', 'wwf verdens naturfond': 'wwf', 'wwv verdens naturfond': 'wwf', 'rusfeltets hovedorganisasjon': 'rho', 'forskningsinstituttenes fellesarena ffa': 'ffa', 'pro sentret': 'pro senteret', 'sámediggi sametinget': 'sametinget', 'norske boligbyggelags landsforbund': 'nbbl' };
/** Nøkkelen som samler ulike skrivemåter: «Næringslivets Hovedorganisasjon (NHO)», «NHO» og «næringslivets hovedorganisasjon» er samme aktør. */
export function orgKey(s) {
  const t = String(s || '').trim(), par = t.match(/\(([A-ZÆØÅ][A-ZÆØÅa-zæøå-]{1,9})\)\s*$/)?.[1];
  const k = t.replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').replace(/\s(asa?|sa)$/, '').trim();
  const forst = t.match(/^([A-ZÆØÅ]{2,8})\s+[-–]\s+\S/)?.[1]; if (forst) return forst.toLowerCase(); // «FIN - Foreningen for …»
  return ALIAS[k] || (par && par === par.toUpperCase() ? par.toLowerCase() : k);
}
const oslo = ms => { const d = ms && ms > 0 ? new Date(ms) : null; if (!d || isNaN(d)) return ''; const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
const tid = v => { const d = parseMsDate(v); return d ? oslo(+d) : ''; };

/** Høringen slik nettsiden trenger den. Tidene er norsk tid: «2027-01-04T10:00». */
export function compactHoring(h) {
  return { id: h.id, k: h.komite?.navn || '', ki: h.komite?.id || '', sk: h.skriftlig ? 1 : 0, st: String(h.horing_status || ''), d: tid(h.start_dato), fm: tid(h.anmodningsfrist_dato_tid), fi: tid(h.innspillsfrist),
    sted: h.skriftlig ? undefined : h.horingstidspunkt_liste?.[0]?.sted?.trim() || undefined,
    saker: [...new Set((h.horing_sak_info_liste || []).map(s => s.sak_id))], t: [...new Set((h.horing_sak_info_liste || []).map(s => String(s.sak_korttittel || s.sak_tittel || '').trim()).filter(Boolean))][0] || '' };
}
/** Alle høringene i sesjonene. Samme høring kan stå i flere sesjoner. */
export async function hentHoringsliste(sessions) {
  const m = new Map();
  for (const s of sessions) { const d = await getJson(api(`horinger?sesjonid=${encodeURIComponent(s)}`)).catch(() => null); for (const h of d?.horinger_liste || []) m.set(h.id, h); }
  return [...m.values()];
}
/** Innspillene til én høring: { orgs: [navn], andre: antall uten navn }. null = kunne ikke leses. */
async function lesInnspill(h, kjent) {
  const hent = p => getJson(api(p), { retries: 0 }).catch(() => null), navn = [];
  const d = await hent(`${h.skriftlig ? 'skriftligInnspill' : 'horingsinnspill'}?horingid=${h.id}`);
  const L = d?.skriftlige_innspill_liste || d?.horingsinnspill_liste || d?.horingsnotat_liste || null;
  let program = null; if (!h.skriftlig && /avholdt/i.test(h.horing_status || '')) program = await hent(`horingsprogram?horingid=${h.id}`);
  if (!L && !program?.horingsprogram_liste) return null;
  let andre = 0; const sett = new Set();
  const legg = n => { const k = orgKey(n); if (sett.has(k)) return; sett.add(k); navn.push(n); };
  for (const x of L || []) { const n = ryddOrg(x.organisasjon); if (erOrg(n, kjent)) legg(n); else andre++; }
  for (const n of programOrgs(program)) if (erOrg(n, kjent)) legg(n);
  return { orgs: navn, andre };
}
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
/** Saker regjeringen har varslet. Listen tømmes ikke når saken er lagt fram, så bare denne og kommende måneder tas med. */
export function ventede(d, naa = new Date()) {
  const pos = m => (MND.indexOf(String(m || '').toLowerCase()) + 5) % 12, nu = (naa.getMonth() + 5) % 12; // august = 0 … juli = 11
  return (d?.saker_liste || []).map(s => ({ t: String(s.tittel || '').trim(), dep: s.departement || '', m: String(s['måned'] || s.maaned || '').toLowerCase(), melding: /^melding/i.test(s.type || '') ? 1 : 0 })).filter(s => s.t && MND.includes(s.m) && pos(s.m) >= nu).sort((a, b) => pos(a.m) - pos(b.m) || a.t.localeCompare(b.t, 'nb'));
}

/** Samler navnene i én liste. Skrivemåten som er brukt mest vinner; ved likt vinner den med forkortelse. */
export function samle(horinger, perHoring) {
  const m = new Map();
  for (const h of horinger) for (const n of perHoring[h.id]?.orgs || []) { const k = orgKey(n), o = m.get(k) || { k, navn: new Map(), h: new Set() }; o.navn.set(n, (o.navn.get(n) || 0) + 1); o.h.add(h.id); m.set(k, o); }
  const L = [...m.values()].map(o => ({ k: o.k, n: [...o.navn].sort((a, b) => b[1] - a[1] || /\(/.test(b[0]) - /\(/.test(a[0]) || a[0].localeCompare(b[0], 'nb'))[0][0], h: o.h })).sort((a, b) => b.h.size - a.h.size || a.n.localeCompare(b.n, 'nb'));
  const idx = new Map(L.map((o, i) => [o.k, i]));
  return { org: L.map(o => o.n), ut: horinger.map(h => { const x = perHoring[h.id]; return x ? { ...h, o: x.orgs.map(n => idx.get(orgKey(n))), a: x.andre || undefined } : h; }) };
}

export async function fetchPaavirkning(sessions, { liste = null, kjent = [], givere = [], max = Number(process.env.MAX_HORINGER || 250), warnings = [], naa = new Date(), log = () => {} } = {}) {
  const file = path.join(config.dataDir, 'paavirkning-cache.json');
  let cache = {}; try { cache = JSON.parse(await fs.readFile(file, 'utf8')); } catch { }
  if (cache.v !== VERSJON) cache = { v: VERSJON, h: {} };
  const raw = liste || await hentHoringsliste(sessions); if (!raw.length) throw new Error('ingen høringer hentet');
  const K = new Set(kjent.map(orgKey).filter(k => k.length > 1)), nu = +naa, dag = 864e5;
  const start = h => +(parseMsDate(h.start_dato) || 0);
  let lest = 0;
  for (const h of [...raw].sort((a, b) => start(b) - start(a))) {
    const c = cache.h[h.id], ferdig = c && c.f, ny = c && nu - c.t < 12 * 36e5; if (ferdig || ny || lest >= max) continue;
    const x = await lesInnspill(h, K).catch(() => null); lest++; await sleep(config.stortingetDelayMs);
    // Innspill godkjennes av komiteen og kan komme noen uker etter fristen
    const gammel = nu - start(h) > 30 * dag;
    cache.h[h.id] = { t: nu, ...(gammel ? { f: 1 } : {}), ...(x || { orgs: c?.orgs || [], andre: c?.andre || 0, tom: 1 }) };
  }
  await fs.mkdir(config.dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify(cache));
  const { org, ut } = samle(raw.map(compactHoring).sort((a, b) => b.d.localeCompare(a.d)), cache.h);

  // Organisasjoner som også har gitt penger til partier (samme navn, også når skrivemåten er ulik)
  const ix = new Map(org.map((n, i) => [orgKey(n), i])), pf = givere.map(g => [ix.get(orgKey(g)), g]).filter(([i]) => i != null);

  // Møtedager og dagsorden framover
  const idag = oslo(nu).slice(0, 10), moter = [];
  const M = await getJson(api(`moter?sesjonid=${encodeURIComponent(sessions.at(-1))}`)).catch(() => null);
  for (const x of M?.moter_liste || []) {
    const d = tid(x.mote_dato_tid); if (x.mote_ting !== 1 || !d || d.slice(0, 10) < idag) continue;
    const o = { d, m: String(x.merknad || x.fotnote || '').replace(/<br\s*\/?>/gi, '. ').replace(/<[^>]*>/g, ' ').replace(/(^|\. )\s*-\s*/g, '$1').replace(/\s+/g, ' ').trim() || undefined };
    if (x.id > 0 && moter.filter(y => y.saker).length < 12) { const g = await getJson(api(`dagsorden?moteid=${x.id}`)).catch(() => null); const S = (g?.dagsordensak_liste || []).filter(s => s.sak_id > 0).map(s => [s.sak_id, String(s.dagsordensak_tekst || '').trim().slice(0, 240)]); if (S.length) o.saker = S; }
    moter.push(o);
  }
  if (!M) warnings.push('Stortingets møtekalender svarte ikke');
  const vent = ventede(await getJson(api('ventedesaker')).catch(() => null), naa);
  const mangler = raw.filter(h => !cache.h[h.id]).length; log('påvirkning', ut.length, 'høringer,', org.length, 'organisasjoner, leste', lest, 'nå,', mangler, 'gjenstår,', moter.length, 'møtedager,', vent.length, 'ventede saker');
  return { hentet: new Date(nu).toISOString(), org, pf, horinger: ut, moter: moter.sort((a, b) => a.d.localeCompare(b.d)), ventet: vent, mangler, sesjoner: sessions };
}

/* ---------- frister og kalender ---------- */
const HURL = id => `https://www.stortinget.no/no/Hva-skjer-pa-Stortinget/Horing/horing/?h=${encodeURIComponent(id)}`;
/** Alt som har en dato framover, eldste først. Samme regel brukes av kalenderfilene, ukesbrevet og nettsiden (test passer på det). */
export function frister(P, fra) {
  const L = [];
  for (const h of P?.horinger || []) {
    if (/avlyst/i.test(h.st)) continue;
    if (h.sk) { if (h.fi >= fra) L.push({ type: 'innspill', d: h.fi, h }); continue; }
    if (h.fm >= fra) L.push({ type: 'mote', d: h.fm, h });
    if (h.fi >= fra && h.fi < h.d) L.push({ type: 'notat', d: h.fi, h });
    if (h.d.slice(0, 10) >= fra.slice(0, 10)) L.push({ type: 'horing', d: h.d, h }); // klokkeslettet mangler ofte til programmet er klart
  }
  return L.sort((a, b) => a.d.localeCompare(b.d) || a.h.id - b.h.id);
}
export const FTXT = { innspill: 'Siste frist for skriftlig innspill', mote: 'Siste frist for å be om å møte på høring', notat: 'Siste frist for notat til høringen', horing: 'Høring' };
const icsEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const fold = l => { const ut = []; let b = Buffer.from(l), n = 74; while (b.length > n) { let i = n; while ((b[i] & 0xC0) === 0x80) i--; ut.push(b.subarray(0, i).toString()); b = Buffer.concat([Buffer.from(' '), b.subarray(i)]); } ut.push(b.toString()); return ut.join('\r\n'); };
const pluss = (d, min) => { const x = new Date(Date.parse(d + ':00Z') + min * 6e4); return x.toISOString().slice(0, 16); };
const it = d => d.replace(/[-:]/g, '') + '00';
const icsStart = (navn, st) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Maktkartet//Frister//NO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEsc(navn)}`, 'X-WR-TIMEZONE:Europe/Oslo', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H',
  'BEGIN:VTIMEZONE', 'TZID:Europe/Oslo', 'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'END:STANDARD', 'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'END:DAYLIGHT', 'END:VTIMEZONE'];
const icsSlutt = ut => [...ut, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n', icsStempel = t => t.replace(/[-:]/g, '').replace(/\.\d+/, ''), icsDag = x => x.slice(0, 10).replace(/-/g, '');
/** Kalender med hele dager: L = [{ uid, d: 'ÅÅÅÅ-MM-DD', tittel, tekst, url }]. */
export function lagKalender(L, { navn, hentet = new Date().toISOString() }) {
  const st = icsStempel(hentet);
  return icsSlutt([...icsStart(navn, st), ...L.flatMap(x => ['BEGIN:VEVENT', `UID:${x.uid}@maktkartet`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${icsDag(x.d)}`, `DTEND;VALUE=DATE:${icsDag(pluss(x.d.slice(0, 10) + 'T00:00', 1440))}`, `SUMMARY:${icsEsc(x.tittel)}`, `DESCRIPTION:${icsEsc(x.tekst)}`, `URL:${x.url}`, 'TRANSP:TRANSPARENT', 'END:VEVENT'])]);
}
/** Kalender (iCalendar) som Outlook, Google og Apple kan abonnere på. */
export function lagIcs(L, { navn, hentet = new Date().toISOString() }) {
  const st = icsStempel(hentet), ut = icsStart(navn, st);
  for (const { type, d, h } of L) {
    const fr = type !== 'horing'; // en frist ligger i den siste halvtimen før den går ut
    const hel = d.endsWith('T00:00'), dato = icsDag; // uten klokkeslett: hele dagen
    ut.push('BEGIN:VEVENT', `UID:${h.id}-${type}@maktkartet`, `DTSTAMP:${st}`, ...(hel ? [`DTSTART;VALUE=DATE:${dato(d)}`, `DTEND;VALUE=DATE:${dato(pluss(d, 1440))}`] : [`DTSTART;TZID=Europe/Oslo:${it(fr ? pluss(d, -30) : d)}`, `DTEND;TZID=Europe/Oslo:${it(fr ? d : pluss(d, 120))}`]),
      `SUMMARY:${icsEsc(`${{ innspill: 'Frist innspill', mote: 'Frist møte på høring', notat: 'Frist notat', horing: 'Høring' }[type]}: ${h.t}`)}`, `DESCRIPTION:${icsEsc(`${FTXT[type]}. ${h.k}.\n${HURL(h.id)}`)}`, `URL:${HURL(h.id)}`, ...(type === 'horing' && h.sted ? [`LOCATION:${icsEsc(h.sted)}`] : []), 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  return icsSlutt(ut);
}
