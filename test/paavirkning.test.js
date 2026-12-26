import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { erOrg, ryddOrg, orgKey, samle, ventede, frister, lagIcs } from '../src/paavirkning.js';
import { FORNAVN } from '../src/fornavn.js';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const ok = s => erOrg(ryddOrg(s));

test('høringssvar: organisasjoner slipper gjennom', () => {
  for (const s of ['Bærum Nei til EU', 'Fornybar Norge', 'Inovyn Norge AS|', 'Nei Til Eu, Østfold', 'Næringslivets Hovedorganisasjon (NHO)', 'Rødt Bamble', 'AAb as', '4H Norge', 'Abelia', 'KS', 'NITO', 'Advokatfirmaet Per Hansen AS', 'Redd Barna', 'Oslo Røde Kors', 'Moskenes kommune', 'Norsk Sykepleierforbund', 'Stiftelsen Kirkens Bymisjon', 'Private Barnehagers Landsforbund', 'Lektorlaget']) assert.ok(ok(s), s);
});
test('høringssvar: privatpersoner og tvilstilfeller holdes utenfor', () => {
  for (const s of ['', '-', '994443526', 'Kari Nordmann', 'Privat', 'Privatperson Kari Nordmann', 'Tove', 'TOVE', 'IDA', 'Stig Nordmann', 'Kari Senter Hansen', 'Lars Bank', 'Sivilingeniør Per Hansen', 'Erik Kraft', 'Pensjonist Ola', 'Lærer Ida Berg', 'Mor til tre', 'Bonde Per', 'kari@example.no']) assert.ok(!ok(s), s);
});
// Skrivemåter fra ekte innspill i sesjonene 2025–2027. Navnene på personer er diktet opp.
test('høringssvar: ekte skrivemåter', () => {
  const ja = `Abelia|Arbeid & Inkludering i NHO Service og Handel|AVYO i Delta|Erfaringssentrum|Ett slag av gangen|Frelsesarmeen|iArbeid|Jussbuss|Juss Buss|Lederne|Løvemammaene|NHO Byggenæringen|NHO Geneo|NHO Reiseliv|Norsk Bonde- og Småbrukarlag|Oppland Bonde- og Småbrukarlag|Numedal Bonde og Småbrukarlag|Optikerbransjen|Unge funksjonshemmede|Fiskebåt|Huseierne|Kraftfylka|Actis - Rusfeltets samarbeidsorgan|For Fangers Pårørende (FFP)|Juridisk rådgivning for kvinner (JURK)|NOAH - for dyrs rettigheter|YS Stat|Høgskulen på Vestlandet|Parat NAV|Psykisk helse og rus NSF (SPoR)|Støttegruppa 25. juni|Voksne for Barn|Delta|Helsesykepleierne NSF|NITO Studentene|Tekna student|Virke Helse og Velferd|LIM - Likestilling, integrering, mangfold|URO - Utviklingshemming - Rus - Opplysning|Selvhjelp for innvandrere og flyktninger (SEIF)|Lokalstyret i Longyearbyen|Statsforvalteren i Møre og Romsdal|Statsforvalteren i Østfold, Buskerud, Oslo og Akershus|Foreldreutvalget for grunnopplæringen|FORELDREUTVALGET FOR GRUNNOPPLÆRINGEN|Redd Barna|Blå Kors|Trygg Trafikk|Mental Helse|Medvind Assistanse|Det Hvite Bånd|Elmera Group|Felleskjøpet Rogaland Agder|Stine Sofies Stiftelse|Harry Benjamin ressurssenter|Stiftelsen Ole Bull Akademiet|NRK|TONO|NBBL|NORSKOG|ABELIA|LHL FINNSNES OG OMEGN|Sjetne IL|Lade skoles musikkorps|OBOS BBL|4H Telemark|Press - Redd Barna Ungdom|Sirkulær Ressurssentral (Tankesmia for sirkulære bygg)|Grønn Byggallianse|KS|NOAS|Oslo Museum|Friskolenes Kontaktforum|Aksjonsgruppa bevar Steinberg stasjon for persontrafikk|Gjensidige Forsikring ASA|Inovyn as|Akershus, Buskerud, Østfold Natur og Ungdom|Tannleger i Privat Sektor - TiPS|Redd Ullevål sykehus|Kirkens Nødhjelp|Landsforeningen For Slagrammede OA|NCE Manufacturing|FN-sambandet|Amcar|Creo|Kopinor|Leger Uten Grenser|Kristiansand Senterparti|Justis- og beredskapsdepartementet|Det Hjelper, bruker- og pårørendeorganisasjon|KLP (Kommunal landspensjonskasse)|LMI|Coop Norge SA/Coop Svalbard SA|Bodø Håndballklubb`.split('|');
  const nei = `Testa Eksempelsen (privatperson, Gran kommune)|Privatpersom|Privarperson|Privat pers|Roald Test, seniorrådgiver IKT (som fagperson, ikke på vegne av kommunen)|Xyla Testmann, rådgiver i Oslo kommune|Xyla Testmann (Norges beste)|Anonym|Person|INNLANDET|AGDER|OSLO|NORDLAND|TROMS OG FINNMARK|GRETHE|HANSEN|OLSEN|BERG|LIE|Privat|privat|Levende menneske|Xyla Testmann da|984 008 198|Bonde rogaland|Gårdbruker|Veterinær Xyla Test-Testmann|Professor emeritus offentlig økonomi Xyla Testmann|innbygger i Slemmestad|Anne-Lise Testmann|KRISTIN TESTMANN|kari testmann|Navn|En gruppe kvinner i Moss|Mor til elev i norsk skole|Bekymret lærer i Bærum kommune|Privatperson som forfekter dyrevelferd og folkehelse|no|Blodkreftforeningen og Kari Nordmann|Vegard Testmann og Liv Testmann|Kari Testmann, Testveien 8, 1534 Moss`.split('|');
  assert.deepEqual(ja.filter(x => !ok(x)), []); assert.deepEqual(nei.filter(ok), []);
});
test('navnet på den som signerer, fjernes, og skrivemåter samles', () => {
  assert.equal(ryddOrg('Hordaland Nei til EU v/fylkesleiar Kari Nordmann'), 'Hordaland Nei til EU');
  assert.equal(ryddOrg('Foreningen Norden, Kari Nordmann'), 'Foreningen Norden');
  assert.equal(new Set(['NHO', 'Næringslivets Hovedorganisasjon', 'Næringslivets hovedorganisasjon (NHO)'].map(orgKey)).size, 1);
  assert.equal(ryddOrg('Egeland Rør AS 987760605'), 'Egeland Rør AS'); assert.equal(ryddOrg('Føie AS, Org nr 971 589 752'), 'Føie AS'); assert.equal(ryddOrg('Bytaxi AS - org. nr.: 991 742 123'), 'Bytaxi AS'); assert.equal(ryddOrg('Stiftelsen Verdighetsenteret (994451952)'), 'Stiftelsen Verdighetsenteret'); assert.equal(ryddOrg('LHL Sørum, 1920 Sørumsand'), 'LHL Sørum');
  assert.equal(new Set(['FO (Fellesorganisasjonen)', 'Fellesorganisasjonen (FO)', 'FO - Fellesorganisasjonen', 'Fellesorganisasjonen FO', 'FO'].map(orgKey)).size, 1); assert.equal(orgKey('LMI - Legemiddelindustrien'), orgKey('Legemiddelindustrien'));
  assert.equal(orgKey('LO Norge'), orgKey('Landsorganisasjonen i Norge (LO)'));
  const r = samle([{ id: 1 }, { id: 2 }, { id: 3 }], { 1: { orgs: ['NHO', 'KS'], andre: 2 }, 2: { orgs: ['Næringslivets hovedorganisasjon (NHO)'], andre: 0 } });
  assert.deepEqual(r.org, ['Næringslivets hovedorganisasjon (NHO)', 'KS']); assert.deepEqual(r.ut, [{ id: 1, o: [0, 1], a: 2 }, { id: 2, o: [0], a: undefined }, { id: 3 }]);
});
test('fornavnslisten er den samme som i appen', () => {
  const m = src.match(/const FORNAVN = new Set\('([^']+)'/)[1].split(' '); assert.deepEqual([...FORNAVN], [...new Set(m)]);
});
test('ventede saker: bare denne og kommende måneder i sesjonen', () => {
  const d = { saker_liste: ['Oktober', 'Desember', 'Januar', 'Juni'].map(m => ({ tittel: m, 'måned': m, type: 'Proposisjon fra Regjeringen' })) };
  assert.deepEqual(ventede(d, new Date('2026-12-10')).map(s => s.m), ['desember', 'januar', 'juni']);
  assert.deepEqual(ventede(d, new Date('2027-02-10')).map(s => s.m), ['juni']);
});
const P = { horinger: [
  { id: 1, k: 'Næringskomiteen', ki: 'N', sk: 1, st: 'Aktiv', d: '2027-01-14T12:00', fm: '', fi: '2027-01-14T12:00', saker: [5], t: 'Sak, med; tegn' },
  { id: 2, k: 'Finanskomiteen', ki: 'F', sk: 0, st: 'Planlagt', d: '2027-01-12T10:00', fm: '2027-01-04T10:00', fi: '2027-01-08T10:00', sted: 'Høringssal 1', saker: [6], t: 'Skatt' },
  { id: 3, k: 'Finanskomiteen', ki: 'F', sk: 0, st: 'Avlyst', d: '2027-01-12T10:00', fm: '', fi: '', saker: [7], t: 'Avlyst' }] };
test('frister: riktig rekkefølge, avlyste er borte, og appen regner likt', () => {
  const vis = L => L.map(x => [x.type, x.d, x.h.id]);
  const fasit = [['mote', '2027-01-04T10:00', 2], ['notat', '2027-01-08T10:00', 2], ['horing', '2027-01-12T10:00', 2], ['innspill', '2027-01-14T12:00', 1]];
  assert.deepEqual(vis(frister(P, '2027-01-01')), fasit); assert.equal(frister(P, '2027-01-13').length, 1);
  const f = new Function(`${src.slice(src.indexOf('function frister('), src.indexOf('/* frister slutt */'))}return frister;`)(); assert.deepEqual(vis(f(P, '2027-01-01')), fasit);
});
test('høring uten klokkeslett: vises hele dagen, og blir en heldagshendelse i kalenderen', () => {
  const Q = { horinger: [{ id: 9, sk: 0, st: 'Planlagt', d: '2027-01-12T00:00', fm: '', fi: '', saker: [1], t: 'X', k: 'Y' }] };
  assert.equal(frister(Q, '2027-01-12T15:00').length, 1); assert.equal(frister(Q, '2027-01-13T00:00').length, 0);
  const x = lagIcs(frister(Q, '2027-01-01'), { navn: 'X' }); assert.match(x, /DTSTART;VALUE=DATE:20270112\r\nDTEND;VALUE=DATE:20270113/);
});
test('kalenderfil: gyldig iCalendar med norsk tid og korte linjer', () => {
  const x = lagIcs(frister(P, '2027-01-01'), { navn: 'Test æøå', hentet: '2026-12-26T00:00:00.000Z' });
  assert.match(x, /^BEGIN:VCALENDAR\r\n/); assert.equal((x.match(/BEGIN:VEVENT/g) || []).length, 4);
  assert.match(x, /DTEND;TZID=Europe\/Oslo:20270104T100000/); assert.match(x, /DTSTART;TZID=Europe\/Oslo:20270104T093000/); assert.match(x, /Sak\\, med\\; tegn/);
  assert.ok(x.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); assert.match(x, /LOCATION:Høringssal 1/);
});
