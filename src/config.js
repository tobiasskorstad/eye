// All konfigurasjon via miljøvariabler, med fornuftige standardverdier.
import fs from 'node:fs';
const env = process.env;
/** Hvem nettstedet er og hvordan man når det (content/kontakt.json). */
const kontakt = (() => { try { return JSON.parse(fs.readFileSync(new URL('../content/kontakt.json', import.meta.url), 'utf8')); } catch { return {}; } })();

export const config = {
  port: Number(env.PORT || 8080),
  dataDir: env.DATA_DIR || new URL('../data/', import.meta.url).pathname,
  publicDir: new URL('../public/', import.meta.url).pathname,
  contentDir: env.CONTENT_DIR || new URL('../content/', import.meta.url).pathname,

  stortingetApi: env.STORTINGET_API || 'https://data.stortinget.no/eksport',
  stortingetWeb: env.STORTINGET_WEB || 'https://www.stortinget.no',
  registerPage: env.REGISTER_PAGE ||
    'https://www.stortinget.no/no/stortinget-og-demokratiet/representantene/okonomiske-interesser/',
  // Siste register i tidligere stortingsperioder (handler fra 1. mars 2024). Av når REGISTER_PAGE er satt (tester).
  registerArkiv: env.REGISTER_ARKIV ? JSON.parse(env.REGISTER_ARKIV) : env.REGISTER_PAGE ? [] : [
    { url: 'https://www.stortinget.no/globalassets/pdf/verv-og-okonomiske-interesser/arkiv_2024-2025/pr-30-juni-2025.pdf', dato: '2025-06-30', periode: '2021–2025' },
  ],
  trustProxy: env.TRUST_PROXY === '1',
  globalPerMinute: Number(env.GLOBAL_PER_MINUTE || 600),
  faktiskUrl: env.FAKTISK_URL || 'https://www.faktisk.no/tag/faktasjekk',
  faktiskFront: env.FAKTISK_FRONT || 'https://www.faktisk.no/',
  wikiNo: env.WIKI_NO || 'https://no.wikipedia.org/w/api.php',
  wikiEn: env.WIKI_EN || 'https://en.wikipedia.org/w/api.php',
  wikidataDelayMs: Number(env.WIKIDATA_DELAY_MS ?? 1000),
  wikiSv: env.WIKI_SV || 'https://sv.wikipedia.org/w/api.php',
  wikiDa: env.WIKI_DA || 'https://da.wikipedia.org/w/api.php',
  wikidataApi: env.WIKIDATA_API || 'https://www.wikidata.org/w/api.php',
  commonsFile: env.COMMONS_FILE || 'https://commons.wikimedia.org/wiki/Special:FilePath/',
  wikiThumb: env.WIKI_THUMB || 'https://thumb.wikimedia.org/',
  wikiUpload: env.WIKI_UPLOAD || 'https://upload.wikimedia.org/',
  osloBorsApi: env.OSLOBORS_API || 'https://api3.oslo.oslobors.no/v1/newsreader',
  pollUrl: env.POLL_URL || 'https://www.pollofpolls.no/?cmd=Stortinget',
  wikidataUrl: env.WIKIDATA_URL || 'https://query.wikidata.org/sparql',
  brregRegnskap: env.BRREG_REGNSKAP || 'https://data.brreg.no/regnskapsregisteret',
  ssbApi: env.SSB_API || 'https://data.ssb.no/api/pxwebapi/v2',
  nbApi: env.NB_API || 'https://data.norges-bank.no/api',
  fdirAqua: env.FDIR_AQUA || 'https://api.fiskeridir.no/pub-aqua',
  fdirVessel: env.FDIR_VESSEL || 'https://api.fiskeridir.no/vessel-api',
  stotteUrl: env.STOTTE_URL || 'https://stotte.brreg.no',
  tedUrl: env.TED_URL || 'https://api.ted.europa.eu/v3/notices/search',
  kalenderUrl: env.KALENDER_URL || 'https://www.regjeringen.no/no/rss/Rss/2353217/',
  noradUrl: env.NORAD_URL || 'https://www.norad.no',
  noradFil: env.NORAD_FIL || 'https://www.norad.no/contentassets/a306dd584ade42779f4bc0122acb1cd0/norway_activity_file_june_2026.xml',
  dportalUrl: env.DPORTAL_URL || 'https://d-portal.org',
  minBistand: Number(env.MIN_BISTAND || 500),
  sokkelUrl: env.SOKKEL_URL || 'https://factmaps.sodir.no/api/rest/services/DataService/Data/MapServer',
  ftfUrl: env.FTF_URL || 'https://www.folketrygdfondet.no',
  nbimUrl: env.NBIM_URL || 'https://www.nbim.no',
  dommerApi: env.DOMMER_API || 'https://sidegjoremal.domstol.no',
  ssrApi: env.SSR_API || 'https://ssr.finanstilsynet.no',
  partifinUrl: env.PARTIFIN_URL || 'https://www.partifinansiering.no',
  brregApi: env.BRREG_API || 'https://data.brreg.no/enhetsregisteret/api',

  // Klokkeslett (Europe/Oslo) for nattlig oppdatering. Sett REFRESH_HOUR=-1 for å slå av.
  refreshHour: Number(env.REFRESH_HOUR ?? 3),
  // Bygg data ved oppstart hvis det ikke finnes data fra før.
  buildOnStart: env.BUILD_ON_START !== '0',

  // Høflighet mot kildene
  concurrency: Number(env.CONCURRENCY || 4),
  delayMs: Number(env.DELAY_MS || 120),
  // Stortingets API har kvote; voteringer hentes sakte
  stortingetDelayMs: Number(env.STORTINGET_DELAY_MS ?? 700),
  maxNewVotes: Number(env.MAX_NEW_VOTES || 150),
  // Kildene får vite hvilket nettsted som spør og hvor de kan ta kontakt
  userAgent: env.USER_AGENT || `Maktkartet/0.3 (${[env.SITE_URL, env.KONTAKT_EPOST || kontakt.epost].filter(Boolean).join('; ') || 'norsk nettsted om offentlige registre'}) node-fetch`,
};
