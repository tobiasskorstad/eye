// Lager et rent statisk nettsted i site/ for GitHub Pages: ingen server, ingen database, ingenting å bryte seg inn i.
// Bruk: node tools/pages.js [data/eye.json] [site]
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildStatic, topp, bunn } from './seo.js';
import { buildExports } from './eksport.js';
import { frister, lagIcs } from '../src/paavirkning.js';
import { anbudKalendere } from '../src/anbud.js';
import { delt } from '../src/stotte.js';
import { omBiter } from '../src/bistand.js';

const root = new URL('..', import.meta.url).pathname;
const [dataFile = path.join(root, 'data/eye.json'), out = path.join(root, 'site')] = process.argv.slice(2);

// Brukerkontoer (valgfritt): Supabase-prosjektets adresse og offentlige «anon»-nøkkel. Begge er ment å være offentlige;
// sikkerheten ligger i tilgangsreglene i databasen (supabase/schema.sql).
const SB_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, ''), SB_KEY = (process.env.SUPABASE_ANON_KEY || '').trim();
const auth = /^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(SB_URL) && /^[\w.-]{20,}$/.test(SB_KEY) ? { url: SB_URL, key: SB_KEY } : null;
if ((SB_URL || SB_KEY) && !auth) throw new Error('SUPABASE_URL/SUPABASE_ANON_KEY har feil format');
if (auth && (/^sb_secret_/.test(SB_KEY) || /service_role/.test(Buffer.from(SB_KEY.split('.')[1] || '', 'base64url').toString()))) throw new Error('Det er service_role-nøkkelen – den må aldri publiseres. Bruk anon-nøkkelen.');
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; " +
  `connect-src 'self' https://data.brreg.no${auth ? ' ' + auth.url : ''}; base-uri 'none'; form-action 'none'; object-src 'none'; manifest-src 'self'`;
const head = csp => `<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="referrer" content="strict-origin-when-cross-origin">` +
  (auth ? `\n<meta name="eye-auth" content='${JSON.stringify(auth)}'>` : '');

const data = JSON.parse(await fs.readFile(dataFile, 'utf8'));
if (!Array.isArray(data.reps) || data.reps.length < 150) throw new Error('data ser ufullstendige ut – publiserer ikke');
// Bare fødselsår (til kobling mot Aksjonærregisteret), aldri full fødselsdato
const births = [...data.reps.map(r => r.fodt), ...(data.pep?.regjering || []).map(g => g.fodt), ...(data.forrige?.reps || []).map(r => r.fodt),
  ...(data.staten?.eierskap?.selskaper || []).flatMap(s => (s.ledere || []).map(l => l.fodt)),
  ...Object.values(data.borsledelse?.liste || {}).flat().map(l => l.fodt)];
if (/"f(o|oe)dselsdato"/i.test(JSON.stringify(data)) || births.some(v => v && !/^\d{4}$/.test(String(v)))) throw new Error('fødselsdatoer i offentlige data – publiserer ikke');
if (Object.values(data.profiler || {}).some(p => /\b(født|born)\b[^.]{0,40}\d{4}/i.test(p.wiki?.tekst || ''))) throw new Error('fødselsdato i Wikipedia-omtale – publiserer ikke');

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });
const html = (await fs.readFile(path.join(root, 'public/index.html'), 'utf8')).replace('<meta charset="utf-8">', m => m + '\n' + head(CSP));
const hash = b => crypto.createHash('sha256').update(b).digest('base64').slice(0, 10);
const css = await fs.readFile(path.join(root, 'public/app.css')), js = await fs.readFile(path.join(root, 'public/app.js'));
// Filnavn med innholdshash: nettleseren henter alltid riktig versjon.
const cssName = `app.${hash(css).replace(/[^\w]/g, '')}.css`, jsName = `app.${hash(js).replace(/[^\w]/g, '')}.js`;
await fs.writeFile(path.join(out, cssName), css);
await fs.writeFile(path.join(out, jsName), js);
// Nettstedets faste adresse (til kanoniske lenker, sitemap og deling). Settes til eget domene senere.
const SITE = (process.env.SITE_URL || 'https://tobiasskorstad.github.io/eye').replace(/\/$/, '');
if (!/^https:\/\/[\w.-]+(\/[\w.-]+)*$/.test(SITE)) throw new Error('SITE_URL har feil format');
const kontakt = JSON.parse(await fs.readFile(path.join(root, 'content/kontakt.json'), 'utf8').catch(() => '{}'));
if (process.env.KONTAKT_EPOST) kontakt.epost = process.env.KONTAKT_EPOST.trim();
if (kontakt.epost && !/^[^@\s<>"]+@[\w.-]+\.[a-z]{2,}$/i.test(kontakt.epost)) throw new Error('kontakt.epost har feil format');
const favicon = html.match(/<link rel="icon" href="([^"]+)"/)?.[1] || '';
await fs.copyFile(path.join(root, 'public/verden.json'), path.join(out, 'verden.json'));
for (const f of ['og.png', 'app.webmanifest', 'ikon-180.png', 'ikon-192.png', 'ikon-512.png', 'ikon-maske-512.png']) await fs.copyFile(path.join(root, 'public', f), path.join(out, f)).catch(() => {});
await fs.mkdir(path.join(out, 'fonts'), { recursive: true });
for (const f of await fs.readdir(path.join(root, 'public/fonts')).catch(() => [])) if (/^[a-z0-9-]+\.woff2$/.test(f)) await fs.copyFile(path.join(root, 'public/fonts', f), path.join(out, 'fonts', f));
// Én vanlig HTML-side per politiker, parti, selskap og dommer, så søkemotorer finner dem og lenker kan deles
const stat = await buildStatic({ data, out, site: SITE, csp: CSP, cssName, favicon, kontakt });
// Store tilleggsdata lastes bare når de trengs: full biografi (åpnes på profilsider)
const { bio = {}, dommere = null, oljefondet = null, radar = null, aksjonaer = null, arkiv = null, paavirkning = null, stotte = null, kontrakter = null, anbud = null, bistand = null, ...lean } = data;
if (dommere) lean.dommereAntall = dommere.liste?.length || 0;
// Aksjonærregisteret er stort: egen fil som hentes i bakgrunnen, bare oppsummeringen ligger i data.json
if (aksjonaer?.personer) lean.aksjonaerMeta = { hentet: aksjonaer.hentet, aar: aksjonaer.aar, grupper: aksjonaer.grupper, antall: Object.keys(aksjonaer.personer).length };
// Habilitetsradaren (Pro) i egen fil, så den kan flyttes bak innlogging uten å endre resten
if (radar) lean.radarInfo = { hentet: radar.hentet, antall: radar.antall };
// Høringer, frister og organisasjonene som prøver å påvirke: egen fil, og én kalender per komité som kan abonneres på
const idag = new Date(Date.now() - 864e5).toISOString().slice(0, 10), FR = frister(paavirkning, idag);
await fs.writeFile(path.join(out, 'paavirkning.json'), JSON.stringify(paavirkning || { org: [], horinger: [], moter: [], ventet: [] }));
await fs.mkdir(path.join(out, 'kalender'), { recursive: true });
const komiteer = new Map((paavirkning?.horinger || []).filter(h => h.ki && h.k).map(h => [h.ki, h.k]));
const kalFil = ki => 'kalender/' + String(ki).toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]/g, '') + '.ics';
await fs.writeFile(path.join(out, 'kalender/alle.ics'), lagIcs(FR, { navn: 'Stortinget: høringer og frister', hentet: paavirkning?.hentet }));
for (const [ki, k] of komiteer) await fs.writeFile(path.join(out, kalFil(ki)), lagIcs(FR.filter(f => f.h.ki === ki), { navn: `${k}: høringer og frister`, hentet: paavirkning.hentet }));
if (paavirkning) lean.paavInfo = { hentet: paavirkning.hentet, horinger: paavirkning.horinger.length, org: paavirkning.org.length, kalender: Object.fromEntries([...komiteer].map(([ki]) => [ki, kalFil(ki)])) };
// Støtteregisteret: oversikten i én fil, og radene per selskap i hundre små filer etter de to siste sifrene i org.nr.
if (stotte?.mott?.length) {
  await fs.writeFile(path.join(out, 'stotte.json'), JSON.stringify(stotte));
  const biter = await delt(path.dirname(path.resolve(dataFile))); await fs.mkdir(path.join(out, 'stotte'), { recursive: true });
  for (const [k, v] of Object.entries(biter || {})) if (/^\d{2}$/.test(k)) await fs.writeFile(path.join(out, 'stotte', k + '.json'), JSON.stringify(v));
  lean.stotteInfo = { hentet: stotte.hentet, n: stotte.n, mottakere: stotte.mottakere, biter: biter ? 1 : 0 };
}
// Offentlige kontrakter: egen fil som hentes når den trengs
if (kontrakter?.rader?.length) { await fs.writeFile(path.join(out, 'kontrakter.json'), JSON.stringify(kontrakter)); lean.kontraktInfo = { hentet: kontrakter.hentet, n: kontrakter.n, fra: kontrakter.fra }; }
// Åpne anbud og kontrakter som går ut (Pro), og én kalender per bransje
if (anbud?.aapne) {
  const kal = anbudKalendere(anbud); for (const k of kal) await fs.writeFile(path.join(out, k.fil), k.ics);
  await fs.writeFile(path.join(out, 'anbud.json'), JSON.stringify({ ...anbud, kalender: Object.fromEntries(kal.map(k => [k.navn, k.fil])) }));
  lean.anbudInfo = { hentet: anbud.hentet, aapne: anbud.aapne.length };
}
// Bistanden: avtalene i én fil, og beskrivelsene (som er lange) i 64 små
if (bistand?.rader?.length) {
  await fs.writeFile(path.join(out, 'bistand.json'), JSON.stringify(bistand));
  const biter = await omBiter(path.dirname(path.resolve(dataFile))); await fs.mkdir(path.join(out, 'bistand-om'), { recursive: true });
  for (const [k, v] of Object.entries(biter || {})) if (/^\d{2}$/.test(k)) await fs.writeFile(path.join(out, 'bistand-om', k + '.json'), JSON.stringify(v));
  const i = bistand.aar.length - 1, land = new Set(bistand.rader.filter(r => r[8][i] > 0 && /^[A-Z]{2}$/.test(r[2])).map(r => r[2]));
  lean.bistandInfo = { hentet: bistand.hentet, aar: bistand.aar[i], sum: bistand.tot[bistand.aar[i]], n: bistand.rader.length, land: land.size, mottakere: new Set(bistand.rader.filter(r => r[8][i] > 0).map(r => r[5])).size, biter: biter ? 1 : 0 };
}
lean.lenker = stat.lenker; lean.kontakt = kontakt; lean.site = SITE;
// Åpne data (CSV) og RSS med siste hendelser
const eks = await buildExports({ data, out, site: SITE, lenker: stat.lenker });
lean.eksport = eks.filer;
// Oljefondet: hele investeringslisten i egen fil; data.json får bare nøkkeltallene
await fs.writeFile(path.join(out, 'oljefondet.json'), JSON.stringify(oljefondet || {}));
if (oljefondet) lean.oljefondet = { hentet: oljefondet.hentet, dato: oljefondet.beholdning?.dato, antall: oljefondet.beholdning?.antall, verdi: oljefondet.historikk?.verdi?.slice(-1)[0] || null, budsjett: oljefondet.budsjett };
await fs.writeFile(path.join(out, 'bio.json'), JSON.stringify(bio));
await fs.writeFile(path.join(out, 'dommere.json'), JSON.stringify(dommere || { liste: [] }));
await fs.writeFile(path.join(out, 'saker.json'), JSON.stringify(arkiv || { saker: [], sp: [], til: [] }));
await fs.writeFile(path.join(out, 'radar.json'), JSON.stringify(radar || { saker: [] }));
if (aksjonaer?.personer) await fs.writeFile(path.join(out, 'aksjonaer.json'), JSON.stringify(aksjonaer));
const dataTekst = JSON.stringify(lean);
await fs.writeFile(path.join(out, 'data.json'), dataTekst);
// Forsiden ber om dataene med én gang, med versjon i adressen: da slipper nettleseren å spørre på nytt når ingenting er endret
const forhånd = `<link rel="preload" as="fetch" crossorigin href="data.json?v=${hash(dataTekst).replace(/[^\w]/g, '')}">\n<link rel="preload" as="font" type="font/woff2" crossorigin href="fonts/schibsted-grotesk-latin-wght-normal.woff2">\n`;
await fs.writeFile(path.join(out, 'index.html'), html.replace('<link rel="stylesheet"', forhånd + '<link rel="stylesheet"').replace('href="app.css"', `href="${cssName}"`).replace('src="app.js"', `src="${jsName}"`).replaceAll('%SITE%', SITE));
// Portretter lastet ned i bygget (data/img): publiseres sammen med siden, så de besøkende ikke kontakter tredjeparter.
const imgDir = path.join(path.dirname(dataFile), 'img'), used = new Set(Object.values(data.profiler || {}).map(p => p.foto).filter(Boolean));
await fs.mkdir(path.join(out, 'img'), { recursive: true });
for (const f of await fs.readdir(imgDir).catch(() => [])) if (/^[a-z0-9-]{1,80}\.jpg$/.test(f) && used.has('img/' + f)) await fs.copyFile(path.join(imgDir, f), path.join(out, 'img', f));
await fs.writeFile(path.join(out, '.nojekyll'), '');
await fs.writeFile(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
await fs.mkdir(path.join(out, '.well-known'), { recursive: true });
await fs.writeFile(path.join(out, '.well-known/security.txt'), `Contact: ${kontakt.epost ? 'mailto:' + kontakt.epost : SITE + '/#ansvar'}\nPreferred-Languages: no, en\nExpires: 2027-12-31T23:00:00.000Z\n`);
// Cloudflare Pages: 404-side (ellers svarer alle ukjente adresser med forsiden) og sikkerhetshoder som ikke kan settes i HTML-en
await fs.writeFile(path.join(out, '404.html'), `<!DOCTYPE html>
<html lang="nb"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Fant ikke siden | Maktkartet</title><link rel="stylesheet" href="${SITE}/${cssName}"></head>
<body class="static">${topp(SITE + '/')}<main id="main"><h1>Vi fant ikke siden</h1><p class="lede">Adressen er feil, eller siden er flyttet.</p><p><a class="btn" href="${SITE}/">Til forsiden</a> <a href="${SITE}/#sok">Søk</a> <a href="${SITE}/alle/">Alle sider</a></p></main>${bunn(SITE + '/')}</body></html>\n`);
await fs.writeFile(path.join(out, '_headers'), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/${cssName}
  Cache-Control: public, max-age=31536000, immutable
/${jsName}
  Cache-Control: public, max-age=31536000, immutable
`);
console.log('skrev', out, `(${stat.antall} statiske sider, ${eks.filer.length} CSV-filer, ${eks.rss} hendelser i RSS)`);
