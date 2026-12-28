// Åpne data til nedlasting (CSV) og en RSS-strøm med siste hendelser. Lages ved hvert bygg av tools/pages.js.
// Samme personvernregler som resten av nettstedet: ingen fødselsdatoer og ingen private givere. Store eiere tas med
// når navnet ser ut som en organisasjon eller en person (store private eiere har makt); fritekst som ikke er et navn, utelates.
import fs from 'node:fs/promises';
import path from 'node:path';

export const ORG = /\b(as|asa|ab|ltd|limited|plc|inc|llc|lp|sa|se|nv|ag|gmbh|fund|fond|fondet|bank|capital|management|partners|holding|holdings|invest|investments|securities|group|trust|asset|advisors|kapitalforvaltning)\b|(fond|fondet|banken|pensjon|forsikring|kasse|stiftelse)\b/i;
// Et personnavn: 2–4 ord med stor forbokstav, uten ord fra selskapsnavn. Store private eiere er personer med makt.
const PERSONNAME = /^(?=.{5,60}$)\p{Lu}[\p{Ll}'’-]+(?:\s+(?:\p{Lu}\.|von|van|de|af|der|\p{Lu}[\p{Ll}'’-]+)){1,3}$/u;
const NOTPERSON = /\b(ventures?|release|ocean|shipping|energy|nordic|norway|norge|press|group|have|today|transferred|marine|offshore|eiendom|gruppen|media|medier|avis|forlag)\b/i;
export const isOwnerName = s => ORG.test(s) || (PERSONNAME.test(String(s || '').trim()) && !NOTPERSON.test(s));
const hid = id => String(id).replace(/[^\wÅØÆåøæ]/g, '').replace(/Å/g, 'AA').replace(/Ø/g, 'OE').replace(/Æ/g, 'AE');
const pp = p => ({ Ap: 'A', Frp: 'FrP', Høyre: 'H' })[p] || p;

/** Én CSV-celle: semikolon som skilletegn (norsk Excel), anførselstegn ved behov, og vern mot formler i regneark. */
export function cell(v) {
  if (v == null) return '';
  let s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(v).replace('.', ',')) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = "'" + s;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csv = (head, rows) => '﻿' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
const xml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const kr = n => n >= 1e9 ? (Math.round(n / 1e8) / 10).toLocaleString('nb-NO') + ' mrd. kr' : n >= 1e6 ? (Math.round(n / 1e5) / 10).toLocaleString('nb-NO') + ' mill. kr' : Math.round(n).toLocaleString('nb-NO') + ' kr';

export async function buildExports({ data, out, site, lenker = {} }) {
  const reps = data.reps || [], byId = Object.fromEntries(reps.map(r => [r.id, r])), govs = data.pep?.regjering || [], govById = Object.fromEntries(govs.map(g => [g.id, g]));
  const parti = p => data.parti?.[p] || p;
  const files = [];
  await fs.mkdir(path.join(out, 'data'), { recursive: true });
  const write = async (fil, navn, om, head, rows) => { await fs.writeFile(path.join(out, 'data', fil), csv(head, rows)); files.push({ fil: 'data/' + fil, navn, om, rader: rows.length }); };

  // Politikernes aksjehandler
  const tidl = Object.fromEntries((data.tidligere || []).map(p => [p.id, p]));
  const tr = [...(data.trades || []).map(t => t.tid ? { ...t, p: tidl[t.tid], rolle: tidl[t.tid]?.rolle } : { ...t, p: byId[t.rep], rolle: byId[t.rep]?.vara ? 'Vararepresentant' : 'Stortingsrepresentant' }), ...(data.pep?.trades || []).map(t => ({ ...t, p: govById[t.pep], rolle: govById[t.pep]?.tittel }))].filter(t => t.p).sort((a, b) => String(b.d).localeCompare(String(a.d)));
  await write('aksjehandler-politikere.csv', 'Politikernes aksjehandler', 'Alle aksjehandler stortingsrepresentanter og statsråder har meldt til interesseregisteret siden 1. mars 2024, også fra forrige stortingsperiode.', ['handelsdato', 'navn', 'parti', 'rolle', 'handel', 'selskap', 'antall', 'verdi_kr', 'register_per', 'periode'],
    tr.map(t => [t.d, t.p.navn, parti(pp(t.p.parti)), t.rolle, t.k === 'K' ? 'kjøp' : t.k === 'S' ? 'salg' : '', t.sel, t.ant ?? '', t.ver ?? '', t.reg || '', t.arkiv ? 'forrige stortingsperiode' : 'denne stortingsperioden']));
  // Selskaper koblet til politikere
  const cr = [];
  for (const c of data.cos || []) for (const id of new Set([...(c.decl || []), ...Object.keys(c.roles || {})])) { const r = byId[id]; if (r) cr.push([c.navn, c.nr, c.kommune || '', r.navn, parti(r.parti), (c.roles?.[id] || []).join(', '), (c.decl || []).includes(id) ? 'ja' : 'nei']); }
  await write('selskaper-politikere.csv', 'Selskaper koblet til politikere', 'Selskaper stortingsrepresentantene har oppgitt i interesseregisteret eller har en rolle i ifølge Brønnøysund.', ['selskap', 'orgnr', 'kommune', 'representant', 'parti', 'rolle_i_bronnoysund', 'oppgitt_i_interesseregisteret'], cr);
  // Eiendom: § 8 i interesseregisteret og eiendomsselskaper koblet til representanter
  const EI = /eiendom|bolig|byggeprosjekt|tomt|utleie av egen|fast eiendom/i;
  const er = [
    ...reps.filter(r => r.reg?.['8']).map(r => [r.navn, parti(r.parti), r.vara ? 'Vararepresentant' : 'Stortingsrepresentant', 'interesseregisteret § 8', r.reg['8'], '', '', '', data.regDato || '']),
    ...govs.filter(g => g.reg?.['8'] && !byId[g.id]).map(g => [g.navn, parti(pp(g.parti)), g.tittel || '', 'interesseregisteret § 8', g.reg['8'], '', '', '', data.regDato || '']),
  ];
  for (const c of data.cos || []) if (EI.test(c.nar || '') || /eiendom/i.test(c.navn)) for (const id of new Set([...(c.decl || []), ...Object.keys(c.roles || {})])) { const r = byId[id]; if (r) er.push([r.navn, parti(r.parti), r.vara ? 'Vararepresentant' : 'Stortingsrepresentant', 'Brønnøysundregistrene', (c.roles?.[id] || []).join(', ') || 'oppgitt i interesseregisteret', c.navn, c.nr, c.nar || '', '']); }
  await write('eiendom-politikere.csv', 'Politikernes eiendom', 'Næringseiendom fra interesseregisteret (§ 8, ordrett) og eiendomsselskaper koblet til representanter.', ['navn', 'parti', 'rolle', 'kilde', 'tekst_eller_rolle', 'selskap', 'orgnr', 'virksomhet', 'register_per'], er);
  // Innsidehandel
  await write('innsidehandel.csv', 'Innsidehandel på Oslo Børs', 'Meldepliktige handler fra primærinnsidere siste 60 dager, tolket automatisk fra børsmeldingene.', ['dato', 'selskap', 'ticker', 'innsider', 'nærstående_selskap', 'rolle', 'handel', 'antall', 'kurs', 'verdi_kr', 'melding'],
    (data.innside || []).map(x => [x.d, x.sel, x.tick || '', x.navn || '', x.via || (x.naer ? 'nærstående person' : ''), x.rolle || '', { K: 'kjøp', S: 'salg', T: 'tildeling', A: 'selskapets program' }[x.k] || '', x.ant ?? '', x.kurs ?? '', x.ver ?? '', x.u || '']));
  // Flagging (bare organisasjoner)
  await write('store-eiere.csv', 'Store eiere (flaggemeldinger)', 'Flaggemeldinger siste 90 dager. Eiere som ikke ser ut som en organisasjon, er utelatt.', ['dato', 'selskap', 'eier', 'retning', 'andel_prosent', 'melding'],
    (data.flagging || []).filter(f => f.eier && isOwnerName(f.eier)).map(f => [f.d, f.sel, f.eier, f.retning || '', f.pst ?? '', f.u || '']));
  // Statsbudsjettet: rammene, netto i 1000 kroner
  const SB = data.statsbudsjett;
  if (SB?.rammer?.length) await write('statsbudsjettet.csv', `Statsbudsjettet ${SB.aar}`, 'De 22 rammene i statsbudsjettet: regjeringens forslag, det Stortinget vedtok og partienes alternative budsjetter. Netto, i 1000 kroner.', ['nr', 'ramme', 'forslag', 'vedtatt', ...SB.partier.map(p => 'alternativ_' + p)],
    SB.rammer.map(r => [r.nr, r.navn, r.forslag, r.vedtatt, ...SB.partier.map(p => r.alt[p])]));
  // Statens selskaper og Folketrygdfondet
  const S = data.staten || {};
  if (S.eierskap?.selskaper?.length) await write('statens-selskaper.csv', 'Statens selskaper', 'Selskaper staten eier direkte, med andel, departement og ledelse.', ['selskap', 'orgnr', 'statens_andel_prosent', 'departement', 'kategori', 'styreleder_og_daglig_leder'],
    S.eierskap.selskaper.map(s => [s.navn, s.nr, s.andel ?? '', s.dep || '', s.kat ?? '', (s.ledere || []).map(l => `${l.navn} (${l.rolle})`).join(', ')]));
  if (S.ftf?.aksjer?.length) await write('folketrygdfondet.csv', 'Folketrygdfondets aksjer', 'Aksjeposter i Statens pensjonsfond Norge.', ['selskap', 'land', 'sektor', 'eierandel_prosent', 'verdi_mill_kr', 'andel_av_fondet_prosent'],
    S.ftf.aksjer.map(x => [x.navn, x.land, x.sektor, x.eier ?? '', x.verdi ?? '', x.andel ?? '']));
  // Penger til partiene (bare organisasjoner og selskaper; private givere holdes utenfor filen)
  const PF = data.partifin;
  if (PF?.givere?.length) await write('partibidrag.csv', 'Bidrag til partiene', `Bidrag fra organisasjoner og selskaper ${PF.aar[0]}–${PF.aar.at(-1)}, per parti.`, ['giver', 'parti', 'sum_kr'],
    PF.givere.filter(g => !g.privat).flatMap(g => Object.entries(g.partier).map(([p, s]) => [g.navn, parti(p), s])));
  // Høringer i Stortinget: hvilke organisasjoner som har gitt innspill (privatpersoner er aldri med)
  const PV = data.paavirkning;
  if (PV?.horinger?.length) await write('horingsinnspill.csv', 'Innspill til Stortinget', 'Organisasjoner som har gitt innspill eller møtt på høring i Stortingets komiteer. Privatpersoner er ikke med.', ['organisasjon', 'dato', 'komite', 'sak', 'form', 'lenke'],
    PV.horinger.flatMap(h => (h.o || []).map(i => [PV.org[i], h.d.slice(0, 10), h.k, h.t, h.sk ? 'skriftlig' : 'muntlig', `https://www.stortinget.no/no/Hva-skjer-pa-Stortinget/Horing/horing/?h=${h.id}`])));
  // Støtte fra det offentlige (bare selskaper og organisasjoner), og eierne av olje- og gassfeltene
  const SR = data.stotte;
  if (SR?.mott?.length) await write('stotte-til-bedrifter.csv', 'Støtte til bedrifter', `Selskaper som har fått minst ${(SR.grense / 1e6).toLocaleString('nb-NO')} mill. kr i støtte fra det offentlige i alt, og selskaper som står andre steder på nettstedet. Fra Støtteregisteret.`, ['selskap', 'orgnr', 'tilskudd_kr', 'skattelettelser_kr', 'garantier_kr', 'lan_og_annet_kr', 'tildelinger', 'ga_mest_tilskudd'],
    SR.mott.map(r => [r[1], r[0], r[2] * 1000, r[3] * 1000, r[4] * 1000, r[5] * 1000, r[6], SR.giver[r[8]]?.[0] || '']));
  const SO = data.sokkel;
  if (SO?.felt?.length) await write('olje-og-gassfelt.csv', 'Eiere av olje- og gassfelt', 'Hvem som eier feltene på norsk sokkel, med eierandel. Fra Sokkeldirektoratet.', ['felt', 'havomrade', 'status', 'operator', 'eier', 'orgnr', 'andel_prosent', 'igjen_mill_sm3_oe'],
    SO.felt.flatMap(f => f.e.map(([i, p]) => [f.navn, f.omr, f.st, SO.selskaper[f.op]?.navn || '', SO.selskaper[i].navn, SO.selskaper[i].nr, p, f.rest])));
  const BI = data.bistand;
  if (BI?.rader?.length) {
    const dn = new Intl.DisplayNames(['nb'], { type: 'region' }), Y = [...BI.aar, ...BI.fram], F = BI.fast || {};
    await write('bistand.csv', 'Bistandsavtaler', `Hver avtale om norsk bistand med utbetaling i ${BI.aar[0]}–${BI.aar.at(-1)} eller avtalt beløp senere. Fra Norad.`, ['avtale', 'tittel', 'land', 'landkode', 'formaal', 'undergruppe', 'avtalepart', 'utforer', 'forvalter', ...Y.map(y => `kr_${y}`)],
      BI.rader.map(r => { const l = /^[A-Z]{2}$/.test(r[2]); return [r[0], r[1], l ? (r[2] === 'PS' ? 'Palestina' : dn.of(r[2])) : F.regioner?.[r[2]] || 'Flere land', l ? r[2] : '', BI.formal[r[4]][1], F.sektorer?.[r[3]] || '', BI.part[r[5]]?.[0] || '', BI.part[r[6]]?.[0] || '', BI.giver[r[7]] || '', ...Y.map((y, i) => (r[8][i] || 0) * 1000)]; }));
  }
  // Ledere i staten, statsrådenes møter og offentlige kontrakter
  const ET = data.styring?.etater;
  if (ET?.length) await write('ledere-i-staten.csv', 'Ledere i staten', 'Lederne i departementer og statlige etater. Fra Enhetsregisteret.', ['etat', 'orgnr', 'departement', 'ansatte', 'leder', 'styreleder', 'endret_i_registeret'],
    ET.map(x => [x.navn, x.nr, x.dep, x.ans ?? '', x.leder.map(l => l.navn).join(', '), x.styre.map(l => l.navn).join(', '), x.endret || '']));
  const MO = data.moter?.moter;
  if (MO?.length) await write('statsradenes-moter.csv', 'Statsrådenes møter', 'Møter og besøk hos organisasjoner, selskaper og offentlige organer, fra kalenderen på regjeringen.no. Ikke fullstendig.', ['dato', 'hvem', 'motpart', 'form', 'lenke'],
    MO.flatMap(m => m.mot.map(o => [m.d, m.hvem, o, m.v ? 'besøk' : 'møte', m.u])));
  const KT = data.kontrakter;
  if (KT?.rader?.length) await write('offentlige-kontrakter.csv', 'Offentlige kontrakter', 'Hvem som har fått kontrakter over EØS-terskelen siden 2024. Fra TED, © Den europeiske union.', ['dato', 'oppdragsgiver', 'leverandor', 'orgnr', 'kontrakt', 'verdi_kr', 'antall_leverandorer', 'rammeavtale', 'merknad', 'lenke'],
    KT.rader.flatMap(r => r[4].map(i => [r[1], KT.kjop[r[3]][1], KT.lev[i][1], KT.lev[i][0], r[2], r[5] ? r[5] * 1000 : '', r[4].length + r[7], r[6] ? 'ja' : '', r[8] ? 'usikkert beløp i kunngjøringen' : '', `https://ted.europa.eu/en/notice/-/detail/${r[0]}`])));
  // Dommernes aksjer og verv i selskaper
  const J = data.dommere?.liste || [];
  if (J.length) await write('dommere-selskaper.csv', 'Dommernes aksjer og selskapsverv', 'Aktive investeringer og selskapsverv fra Sidegjøremålsregisteret.', ['dommer', 'domstol', 'type', 'selskap', 'orgnr', 'verv'],
    J.flatMap(j => [...(j.inv || []).filter(x => !x.slutt).map(x => [j.navn, j.domstol || '', 'investering', x.navn, x.nr || '', '']), ...(j.selskap || []).filter(x => !x.slutt).map(x => [j.navn, j.domstol || '', 'verv', x.navn, x.nr || '', x.verv || ''])]));
  // Svingdøra
  if (S.karantene?.vedtak?.length) await write('svingdora.csv', 'Svingdøra (Karantenenemnda)', 'Vedtak om karantene og saksforbud.', ['dato', 'navn', 'fra', 'til', 'karantene_mnd', 'saksforbud_mnd', 'vedtak'],
    S.karantene.vedtak.map(v => [v.d, v.navn, v.fra || '', v.til || '', v.karantene ?? '', v.saksforbud ?? '', v.url || '']));

  // RSS: siste hendelser
  const abs = h => lenker[h] ? `${site}/${lenker[h]}` : `${site}/${h}`;
  const items = [];
  for (const t of tr) if (!t.arkiv) items.push({ d: t.d, t: `${t.p.navn} (${pp(t.p.parti)}) ${t.k === 'K' ? 'kjøpte' : t.k === 'S' ? 'solgte' : 'handlet'} aksjer i ${t.sel}`, l: abs(t.rep ? '#rep-' + hid(t.rep) : '#statsrad-' + hid(t.pep)), x: `${t.ant ? t.ant.toLocaleString('nb-NO') + ' aksjer' : ''}${t.ver ? ' for ' + kr(t.ver) : ''}. Fra Stortingets interesseregister.`, id: `tr:${t.rep || t.pep}:${t.d}:${t.sel}:${t.ant}` });
  for (const v of S.karantene?.vedtak || []) if (v.til && !v.merknad) items.push({ d: v.d, t: `Svingdøra: ${v.navn} går til ${v.til}`, l: v.url || `${site}/#svingdora`, x: [v.fra && 'Fra ' + v.fra, v.karantene ? `${v.karantene} mnd. karantene` : '', v.saksforbud ? `${v.saksforbud} mnd. saksforbud` : ''].filter(Boolean).join('. '), id: `kar:${v.navn}:${v.d}` });
  for (const e of data.endringer || []) if (e.type === 'org' && /^#org-\d{9}$/.test(e.lenke || '')) items.push({ d: e.d, t: `Ny kobling: ${e.tekst}`, l: abs(e.lenke), x: 'Fra interesseregisteret og Brønnøysundregistrene.', id: 'e:' + e.id });
  for (const x of data.innside || []) if ((x.k === 'K' || x.k === 'S') && x.ver >= 1e7) items.push({ d: x.d, t: `Innsidehandel: ${x.naer ? `en nærstående til ${x.navn}` : x.via ? `${x.via} (nærstående til ${x.navn})` : x.navn || 'innsider'} ${x.k === 'K' ? 'kjøpte' : 'solgte'} aksjer i ${x.sel} for ${kr(x.ver)}`, l: x.u || `${site}/#innside`, x: x.rolle ? `Rolle: ${x.rolle}.` : '', id: 'i:' + (x.id || x.u) });
  for (const f of data.faktasjekk?.sjekker || []) if (f.d) items.push({ d: f.d, t: `Faktasjekk: ${f.t}`, l: f.u, x: 'Fra Faktisk.no.', id: 'f:' + f.u });
  const cutoff = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const list = items.filter(i => /^\d{4}-\d{2}-\d{2}/.test(String(i.d)) && String(i.d) >= cutoff && /^https?:\/\//.test(i.l)).sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, 100);
  const pub = d => new Date(String(d).slice(0, 10) + 'T06:00:00Z').toUTCString();
  const rss = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Maktkartet – siste hendelser</title>
<link>${xml(site)}/#nytt</link>
<atom:link href="${xml(site)}/feed.xml" rel="self" type="application/rss+xml"/>
<description>Politikernes aksjehandler, svingdøra, nye koblinger, store innsidehandler og faktasjekker, fra offentlige registre.</description>
<language>nb</language>
<lastBuildDate>${new Date(data.hentet || Date.now()).toUTCString()}</lastBuildDate>
${list.map(i => `<item><title>${xml(i.t)}</title><link>${xml(i.l)}</link><guid isPermaLink="false">${xml(i.id)}</guid><pubDate>${pub(i.d)}</pubDate>${i.x ? `<description>${xml(i.x)}</description>` : ''}</item>`).join('\n')}
</channel>
</rss>
`;
  await fs.writeFile(path.join(out, 'feed.xml'), rss);
  return { filer: files, rss: list.length };
}
