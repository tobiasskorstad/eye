// Kontroll av dataene hver gang siden bygges: like linjer, samme ting telt flere ganger, tekster som ikke er ment for
// lesere, umulige tall og lister som hopper mye fra forrige bygg. Funnene vises under «Kilder og metode» og i byggeloggen.
// Loggen er åpen, så meldingene inneholder aldri navn på personer.

/** Lister som skal ha én linje per hendelse, og feltene som gjør linjen unik for leseren. */
const LISTER = [
  ['stemmer.voteringer', 'Voteringer', v => [v.d, v.tema, v.for, v.mot, JSON.stringify(v.pos), v.tittel]],
  ['trades', 'Aksjehandler', t => [t.rep || t.pep || t.tid || t.navn, t.d, t.k, t.sel, t.ant, t.ver]],
  ['innside', 'Innsidehandler', x => [x.d, x.sel, x.k, x.ant, x.kurs, x.tekst]],
  ['flagging', 'Flaggemeldinger', x => [x.d, x.sel, x.eier, x.pst, x.tittel]],
  ['radar.saker', 'Habilitetsradaren', x => [x.t]],
  ['cos', 'Selskaper', x => [x.nr]],
  ['partifin.givere', 'Bidrag til partiene', x => [x.navn.toLowerCase()]],
  ['dommere.liste', 'Dommere', x => [x.id]],
  ['staten.karantene.vedtak', 'Svingdøra', x => [x.navn, x.d, x.til, x.merknad, x.url || x.u]],
  ['staten.eierskap.selskaper', 'Statens selskaper', x => [x.navn]],
  ['oljefondet.utelukket', 'Utelukkede selskaper', x => [x.navn, x.kriterium, x.dato]],
  ['faktasjekk.sjekker', 'Faktasjekker', x => [x.u]],
  ['medier.aviser', 'Aviser', x => [x.navn]],
  ['short.liste', 'Shortsalg', x => [x.isin]],
  ['stotte.mott', 'Støtteregisteret', x => [x[0]]],
  ['sokkel.felt', 'Olje- og gassfelt', x => [x.id]],
  ['styring.etater', 'Statlige etater', x => [x.nr]],
  ['kontrakter.rader', 'Offentlige kontrakter', x => [x[0]]],
  ['moter.moter', 'Statsrådenes møter', x => [x.u]],
  ['bistand.rader', 'Bistandsavtaler', x => [x[0]]],
];
const hent = (o, sti) => sti.split('.').reduce((a, k) => a?.[k], o);
const RART = /\bundefined\b|\[object |\bNaN\b|&(?:amp|nbsp|quot|#\d+);|\uFFFD|Ã[¥¸¦]/;

export function kontroller(pub, forrige, naa = Date.now()) {
  const ut = [];
  for (const [sti, navn, felt] of LISTER) {
    const L = hent(pub, sti); if (!Array.isArray(L)) continue;
    // 1. Samme linje flere ganger
    const sett = new Set(); let like = 0;
    for (const x of L) { const k = JSON.stringify(felt(x)); sett.has(k) ? like++ : sett.add(k); }
    if (like) ut.push(`${navn}: ${like} av ${L.length} linjer er like en annen linje`);
    // 2. Lister som hopper mye
    const F = hent(forrige, sti);
    if (Array.isArray(F) && Math.max(F.length, L.length) >= 20 && (L.length < F.length * 0.7 || L.length > F.length * 1.5)) ut.push(`${navn}: gikk fra ${F.length} til ${L.length} linjer`);
    // 3. Datoer fram i tid (én dag slingring for tidssoner)
    const fram = L.filter(x => typeof (x.d ?? x.dato) === 'string' && Date.parse(x.d ?? x.dato) > naa + 2 * 864e5).length;
    if (fram) ut.push(`${navn}: ${fram} linjer har dato fram i tid`);
  }
  // 4. Samme votering talt per sak: mange linjer samme dag med samme tekst og samme tall
  const V = pub.stemmer?.voteringer || [], grupper = new Map();
  for (const v of V) { const k = JSON.stringify([v.d, v.tema, v.for, v.mot, v.pos]); grupper.set(k, (grupper.get(k) || 0) + 1); }
  const mest = Math.max(0, ...grupper.values());
  if (mest >= 5) ut.push(`Voteringer: ${mest} linjer har samme dag, tekst og stemmetall. Er samme votering talt flere ganger?`);
  // 5. Tall som må stemme
  if (pub.reps?.length && pub.reps.length !== 169) ut.push(`Stortinget: ${pub.reps.length} representanter, skal være 169`);
  for (const v of V) if (Number.isFinite(v.for + v.mot + v.borte) && v.for + v.mot + v.borte > 169) { ut.push('Voteringer: en votering har flere enn 169 stemmer'); break; }
  const pst = [...(pub.staten?.eierskap?.selskaper || []).map(x => x.andel ?? x.pst), ...(pub.flagging || []).map(x => x.pst), ...(pub.short?.liste || []).map(x => x.pst)].filter(x => typeof x === 'number' && (x < 0 || x > 100));
  if (pst.length) ut.push(`Eierandeler: ${pst.length} tall er under 0 eller over 100 prosent`);
  const M = Object.values(pub.partier?.maling?.snitt || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  if (M && (M < 85 || M > 101)) ut.push(`Målinger: partiene summerer til ${Math.round(M)} prosent`);
  // 6. Tall som hopper: partipenger per år og parti
  for (const [p, x] of Object.entries(pub.partifin?.partier || {})) for (const [aar, a] of Object.entries(x.aar || {})) {
    const f = forrige?.partifin?.partier?.[p]?.aar?.[aar]?.sum;
    if (f > 1e6 && Math.abs(a.sum - f) > f * 0.3) ut.push(`Bidrag til ${p} i ${aar} endret seg mer enn 30 prosent siden forrige bygg`);
  }
  // 7. Registre som ikke er lest ferdig
  const J = pub.dommere; if (J?.liste?.length && J.lest < J.liste.length) ut.push(`Dommere: ${J.lest} av ${J.liste.length} er lest inn`);
  const feil = (pub.sokkel?.felt || []).filter(f => Math.abs(f.e.reduce((a, [, p]) => a + p, 0) - 100) > 0.5).length; if (feil) ut.push(`Olje- og gassfelt: eierandelene i ${feil} felt summerer ikke til 100 prosent`);
  // 8. Tekst som ikke er ment for lesere, i hver del av dataene
  for (const [del, verdi] of Object.entries(pub)) {
    if (del === 'warnings') continue;
    let n = 0, felt = '';
    const gaa = (o, sti) => { if (typeof o === 'string') { if (RART.test(o)) { n++; felt ||= `${sti}, «${o.match(RART)[0]}»`; } } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) gaa(v, Array.isArray(o) ? sti : /^[a-z]{1,14}$/i.test(k) ? `${sti}.${k}` : sti); };
    gaa(verdi, del);
    if (n) ut.push(`Tekst: ${n} felt i «${del}» har rester av kode eller feil tegn (først i ${felt})`);
  }
  return ut;
}
