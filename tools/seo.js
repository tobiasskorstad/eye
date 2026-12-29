// Statiske sider for søkemotorer og deling. Nettstedet er én side der innholdet tegnes i nettleseren (#rep-…), og
// slike adresser finner ikke Google. Her lager vi én vanlig HTML-side per politiker, statsråd, parti, børsselskap,
// selskap og dommer, med tittel, beskrivelse, forhåndsvisning for deling og en kort oppsummering. Sidene trenger ikke
// JavaScript; «Se hele profilen» åpner den vanlige siden.
//
// Personvern: bare offentlige roller (folkevalgte, regjeringen, dommere) og selskaper får egne sider. Store eiere
// som har flagget, vises på selskapssiden (organisasjoner og personer, ikke fritekst som ikke er et navn).
import fs from 'node:fs/promises';
import path from 'node:path';
import { isOwnerName } from './eksport.js';
import { registerDeler } from '../src/register.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const hid = id => String(id).replace(/[^\wÅØÆåøæ]/g, '').replace(/Å/g, 'AA').replace(/Ø/g, 'OE').replace(/Æ/g, 'AE');
const nf = n => Number(n).toLocaleString('nb-NO');
const kr = n => n == null ? '–' : nf(Math.round(n)) + ' kr';
const date = d => { try { return new Date(d).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Oslo' }); } catch { return d; } };
const cut = (s, n = 155) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + ' …'; };
const PARA = { 2: 'Styreverv mv.', 3: 'Selvstendig næring', 4: 'Lønnet stilling', 5: 'Tidligere arbeidsgiver', 6: 'Framtidig arbeidsgiver', 7: 'Økonomisk støtte', 8: 'Eiendom i næring', 9: 'Selskapsinteresser', '9a': 'Gjeld', 10: 'Utenlandsreiser', 11: 'Gaver', 15: 'Andre forhold' };
const ORG = /\b(as|asa|ab|ltd|limited|plc|inc|llc|lp|sa|se|nv|ag|gmbh|fund|fond|fondet|bank|capital|management|partners|holding|holdings|invest|investments|securities|group|trust|asset|advisors|kapitalforvaltning)\b|(fond|fondet|banken|pensjon|forsikring|kasse|stiftelse)\b/i;

const LOGO = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><g fill="currentColor"><circle cx="10.4" cy="24.5" r="1.8"/><circle cx="16.0" cy="18.9" r="1.8"/><circle cx="21.6" cy="24.5" r="1.8"/><circle cx="6.4" cy="24.5" r="1.8"/><circle cx="9.2" cy="17.7" r="1.8"/><circle cx="16.0" cy="14.9" r="1.8"/><circle cx="22.8" cy="17.7" r="1.8"/><circle cx="25.6" cy="24.5" r="1.8"/><circle cx="2.4" cy="24.5" r="1.8"/><circle cx="4.2" cy="17.7" r="1.8"/><circle cx="9.2" cy="12.7" r="1.8"/><circle cx="16.0" cy="10.9" r="1.8"/><circle cx="27.8" cy="17.7" r="1.8"/><circle cx="29.6" cy="24.5" r="1.8"/></g><circle cx="22.8" cy="12.7" r="2.6" fill="#f5d443"/></svg>';
const NAV = [['oversikt', 'Forsiden'], ['kart', 'Kartet'], ['folk', 'Folk med makt'], ['naeringsliv', 'Næringslivet'], ['statspenger', 'Statens penger'], ['forsta', 'Forstå politikken'], ['pro', 'Pro']];
/** Topp og bunn på sidene uten JavaScript. pre er veien til forsiden, f.eks. «../../». */
export const topp = pre => `<header class="top"><div class="bar"><a class="brand" href="${pre}">${LOGO}Maktkartet</a><a class="sopen" href="${pre}#sok">Søk i Maktkartet</a></div>
<nav aria-label="Hovedmeny" id="mainnav">${NAV.map(([h, l]) => `<a href="${pre}#${h}">${l}</a>`).join('')}</nav></header>`;
const FOT = [['Utforsk', [['#kart', 'Kartet'], ['#folk', 'Folk med makt'], ['#naeringsliv', 'Næringslivet'], ['#statspenger', 'Statens penger'], ['#forsta', 'Forstå politikken']]], ['Følg med', [['#nytt', 'Siste hendelser'], ['#vakt', 'Vaktlisten'], ['#frister', 'Frister på Stortinget'], ['feed.xml', 'RSS']]], ['Om Maktkartet', [['#om', 'Kilder og metode'], ['#ansvar', 'Ansvar og retting'], ['rettelser/', 'Rettelser'], ['#personvern', 'Personvern'], ['alle/', 'Alle sider']]]];
export const bunn = pre => `<footer><div class="fwrap"><div><div class="fbrand">${LOGO}Maktkartet</div><p>Makt og penger i Norge, fra offentlige kilder.</p></div>${FOT.map(([t, L]) => `<nav aria-label="${t}" class="fcol"><h2>${t}</h2>${L.map(([h, l]) => `<a href="${pre}${h}">${l}</a>`).join('')}</nav>`).join('')}</div></footer>`;

/** Lager alle de statiske sidene. Returnerer { lenker: { '#hash': 'sti/' }, urls: [...] } til sitemap og deling. */
export async function buildStatic({ data, out, site, csp, cssName, favicon, kontakt, now = new Date() }) {
  const pages = [], used = new Set(), lenker = {};
  const take = (dir, s) => { let p = `${dir}/${s || 'side'}/`, i = 2; while (used.has(p)) p = `${dir}/${s}-${i++}/`; used.add(p); return p; };
  const add = (dir, name, hash, build, label = name) => { const p = take(dir, slug(name)); if (hash) lenker[hash] = p; pages.push({ p, hash, build, label }); return p; };
  const pname = p => data.parti?.[p] || p;

  // ---------- byggesteiner ----------
  const layout = ({ p, hash, title, desc, h1, kicker, body, type = 'article', ld, crumbs = [], foto }) => {
    const pre = '../'.repeat(p.split('/').filter(Boolean).length), url = site + '/' + p, app = pre + (hash || '#oversikt');
    const meld = kontakt?.epost ? `mailto:${kontakt.epost}?subject=${encodeURIComponent('Feil på Maktkartet: ' + h1)}&body=${encodeURIComponent(`Side: ${url}\n\nHva er feil, og hva burde det stått?\n\n\nKilde, hvis du har en:\n`)}` : pre + '#ansvar';
    const ldAll = [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Maktkartet', site + '/'], ...crumbs, [h1, url]].map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) }, ...(ld ? [ld] : [])];
    return `<!DOCTYPE html>
<html lang="nb" data-tema="avis" data-farge="seksjon" data-sek="${hash ? ({ rep: 'st', statsrad: 'rg', parti: 'pa', aksje: 'ei', org: 'ei', dommer: 'do' }[hash.slice(1).split('-')[0]] || { '#staten': 'of', '#folketrygdfondet': 'of', '#oljefondet': 'of', '#mediene': 'ei', '#svingdora': 'rg', '#stortinget': 'st', '#regjeringen': 'rg', '#partier': 'pa', '#borsselskaper': 'ei', '#dommere': 'do' }[hash] || 'ov') : 'ov'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="icon" href="${favicon}">
<meta name="theme-color" content="#0e141c">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="Maktkartet">
<meta property="og:locale" content="nb_NO">
<meta property="og:type" content="${type === 'profile' ? 'profile' : 'article'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(site)}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${pre}${cssName}">
${ldAll.map(x => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="static">
${topp(pre)}
<main id="main">
<div class="crumbs" role="navigation" aria-label="Brødsmuler"><a href="${pre}">Maktkartet</a>${crumbs.map(([n, u]) => ` › <a href="${pre}${u.slice(site.length + 1)}">${esc(n)}</a>`).join('')}</div>
<div class="shead">${foto?.foto ? `<figure><img src="${pre}${esc(foto.foto)}" alt="${esc(h1)}" width="120" height="150"><figcaption>Foto: ${esc(foto.fotoKilde || '')}</figcaption></figure>` : ''}<div>${kicker ? `<p class="kicker">${kicker}</p>` : ''}<h1>${esc(h1)}</h1></div></div>
${body}
<p class="cta"><a class="btn" href="${app}">Se hele siden i Maktkartet</a></p>
<p class="meta">Alle opplysninger er hentet fra offentlige registre, sist ${date(data.hentet)}. Ser du noe som er feil? <a href="${esc(meld)}">Meld feil</a>${kontakt?.epost ? ` til ${esc(kontakt.epost)}` : ''}. Se også <a href="${pre}rettelser/">rettelser</a>.</p>
</main>
${bunn(pre)}
</body>
</html>
`;
  };
  const facts = rows => { rows = rows.filter(r => r && r[1] != null && r[1] !== ''); return rows.length ? `<dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''; };
  const block = (title, html) => html ? `<section class="block"><div class="bh"><h2>${esc(title)}</h2></div>${html}</section>` : '';
  const ul = items => items.length ? `<ul class="feed">${items.join('')}</ul>` : '';
  const li = (main, meta = '', right = '') => `<li><div class="grow">${main}${meta ? `<div class="meta">${meta}</div>` : ''}</div>${right ? `<b class="n">${right}</b>` : ''}</li>`;
  const link = (from, to, text) => `<a href="${'../'.repeat(from.split('/').filter(Boolean).length)}${to}">${esc(text)}</a>`;

  // ---------- data som brukes på tvers ----------
  const reps = data.reps || [], byId = Object.fromEntries(reps.map(r => [r.id, r]));
  const govs = data.pep?.regjering || [];
  const trades = [...(data.trades || []).map(t => ({ ...t, who: byId[t.rep]?.navn, hash: byId[t.rep] && '#rep-' + hid(t.rep) })), ...(data.pep?.trades || []).map(t => ({ ...t, who: govs.find(g => g.id === t.pep)?.navn, hash: '#statsrad-' + hid(t.pep) }))].filter(t => t.who).sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const coKey = s => String(s || '').toLowerCase().replace(/\((publ)\)|\b(asa|as|ab|ltd|limited|plc|sa|se|n\.v\.|inc|corp|holdings?|group)\b\.?/g, '').replace(/[^a-zæøåäö0-9]/g, '');
  const cosFor = id => (data.cos || []).filter(c => (c.decl || []).includes(id) || c.roles?.[id]);
  const tradeList = (p, list) => ul(list.slice(0, 15).map(t => li(`<b>${t.k === 'S' ? 'Solgte' : 'Kjøpte'}</b> ${esc(t.sel)}`, `${date(t.d)}${t.ant ? ` · ${nf(t.ant)} aksjer` : ''}`, t.ver ? kr(t.ver) : '')));

  // ---------- Stortinget ----------
  const repPath = {};
  for (const r of reps) repPath[r.id] = add('stortinget', r.navn, '#rep-' + hid(r.id), p => {
    const bio = data.bio?.[r.id], tr = trades.filter(t => t.rep === r.id), cs = cosFor(r.id);
    const rolle = r.vara ? 'Vararepresentant' : 'Stortingsrepresentant';
    const reg = Object.entries(r.reg || {}).filter(([, v]) => typeof v === 'string' && v && !/^(nei|ingen)\b/i.test(v));
    const desc = cut(`${r.navn} (${pname(r.parti)}) er ${rolle.toLowerCase()} fra ${r.fylke}. Se verv, eierinteresser${tr.length ? `, ${tr.length} aksjehandler` : ''} og spørsmål til regjeringen, rett fra Stortingets registre.`);
    return layout({ p, hash: '#rep-' + hid(r.id), type: 'profile', title: `${r.navn} (${r.parti}) – verv, aksjer og interesser | Maktkartet`, desc, h1: r.navn,
      kicker: `${esc(rolle)} · ${link(p, partyPath[r.parti] || '', pname(r.parti))} · ${esc(r.fylke)}`,
      crumbs: [['Stortinget', site + '/stortinget/']], foto: data.profiler?.['rep:' + r.id],
      ld: { '@context': 'https://schema.org', '@type': 'Person', name: r.navn, jobTitle: rolle, affiliation: { '@type': 'Organization', name: pname(r.parti) }, memberOf: { '@type': 'GovernmentOrganization', name: 'Stortinget' } },
      body: facts([['Parti', esc(pname(r.parti))], ['Valgkrets', esc(r.fylke)], ['Komiteer', esc((r.kom || []).map(k => data.kom?.[k] || k).join(', '))], ['Yrke', esc(r.yrke)], ['Utdanning', esc(r.utd)], ['Spørsmål til regjeringen', r.q ? nf(r.q) : null], ['Første gang på Stortinget', r.forst]])
        + block('Fra interesseregisteret', reg.length ? reg.map(([k, v]) => `<h3>${esc(PARA[k] || '§ ' + k)}</h3>${registerDeler(v, r.regBr?.[k]).map(x => `<p>${esc(x)}</p>`).join('')}`).join('') + `<p class="meta">Gjengitt ordrett fra <a href="https://www.stortinget.no/no/Representanter-og-komiteer/Representantene/Okonomiske-interesser/" rel="noopener">Stortingets register over økonomiske interesser</a>, ${date(data.regDato)}.</p>` : `<p>${r.reg?.ingen ? 'Har ingen registreringspliktige interesser.' : 'Ingen registrerte interesser.'}</p>`)
        + block('Aksjehandler', tradeList(p, tr))
        + block('Selskaper', ul(cs.map(c => li(link(p, `selskap/${c.nr}/`, c.navn), esc([c.roles?.[r.id]?.join(', '), c.kommune].filter(Boolean).join(' · '))))))
        + (bio?.verv?.length ? block('Verv', ul(bio.verv.slice(0, 12).map(v => li(esc(`${v[3] ? v[3] + ', ' : ''}${v[1]}${v[2] ? ' ' + v[2] : ''}`), esc(`${v[4] || ''}–${v[5] || ''}`))))) : ''),
    });
  });

  // ---------- regjeringen ----------
  for (const g of govs) add('regjeringen', g.navn, '#statsrad-' + hid(g.id), p => {
    const tr = trades.filter(t => t.pep === g.id), reg = Object.entries(g.reg || {}).filter(([, v]) => typeof v === 'string' && v && !/^(nei|ingen)\b/i.test(v));
    return layout({ p, hash: '#statsrad-' + hid(g.id), type: 'profile', title: `${g.navn}, ${String(g.tittel).toLowerCase()} – verv og aksjer | Maktkartet`,
      desc: cut(`${g.navn} (${pname(g.parti)}) er ${String(g.tittel).toLowerCase()}. Verv, eierinteresser og aksjehandler fra regjeringens interesseregister.`), h1: g.navn,
      kicker: `${esc(g.tittel)} · ${esc(pname(g.parti))}`, crumbs: [['Regjeringen', site + '/regjeringen/']], foto: data.profiler?.['gov:' + g.id],
      ld: { '@context': 'https://schema.org', '@type': 'Person', name: g.navn, jobTitle: g.tittel, affiliation: { '@type': 'Organization', name: pname(g.parti) } },
      body: facts([['Departement', esc(g.dep)], ['Parti', esc(pname(g.parti))]])
        + block('Fra interesseregisteret', reg.length ? reg.map(([k, v]) => `<h3>${esc(PARA[k] || '§ ' + k)}</h3>${registerDeler(v, g.regBr?.[k]).map(x => `<p>${esc(x)}</p>`).join('')}`).join('') : `<p>${g.reg?.ingen ? 'Har ingen registreringspliktige interesser.' : 'Opplysningene er ikke registrert eller ikke hentet ennå.'}</p>`)
        + block('Aksjehandler', tradeList(p, tr)),
    });
  });

  // ---------- partier ----------
  const partyPath = {};
  for (const [k, navn] of Object.entries(data.parti || {})) partyPath[k] = add('partier', navn, '#parti-' + hid(k), p => {
    const P = data.partier?.partier?.[k] || {}, ms = reps.filter(r => r.parti === k && !r.vara), pf = data.partifin?.partier?.[k];
    return layout({ p, hash: '#parti-' + hid(k), title: `${navn} – representanter, saker og penger | Maktkartet`,
      desc: cut(`${navn}${P.leder ? ', ledet av ' + P.leder : ''}. ${P.om || ''} ${ms.length} representanter på Stortinget.`), h1: navn,
      kicker: esc(P.rolle || 'Parti'), crumbs: [['Partier', site + '/partier/']],
      ld: { '@context': 'https://schema.org', '@type': 'PoliticalParty', name: navn, ...(P.leder ? { member: { '@type': 'Person', name: P.leder, jobTitle: 'Partileder' } } : {}) },
      body: (P.om ? `<p class="lede">${esc(P.om)}</p>` : '') + facts([['Leder', esc(P.leder)], ['Representanter på Stortinget', ms.length || null]])
        + block('Sakene', ul((P.saker || []).map(s => li(`<b>${esc(s.tittel)}</b>`, esc(cut(s.standpunkt, 240))))))
        + (pf ? block('Penger til partiet', `<p>Se bidrag til partiet fra organisasjoner og bedrifter, fra <a href="https://www.partifinansiering.no/" rel="noopener">partifinansiering.no</a>, i ${link(p, 'partier/', 'oversikten')}.</p>`) : '')
        + block('Representantene', ul(ms.map(r => li(link(p, repPath[r.id], r.navn), esc(r.fylke))))),
    });
  });

  // ---------- selskaper med politikere ----------
  for (const c of data.cos || []) {
    const p = `selskap/${c.nr}/`; used.add(p); lenker['#org-' + c.nr] = p;
    pages.push({ p, hash: '#org-' + c.nr, label: c.navn, build: p => {
      const ids = [...new Set([...(c.decl || []), ...Object.keys(c.roles || {})])].filter(i => byId[i]), rg = data.regnskap?.[c.nr];
      return layout({ p, hash: '#org-' + c.nr, title: `${c.navn} (${c.nr}) – politikere med roller og eierskap | Maktkartet`,
        desc: cut(`${c.navn}, org.nr. ${c.nr}${c.kommune ? ', ' + c.kommune : ''}. ${ids.length} ${ids.length === 1 ? 'politiker har' : 'politikere har'} rolle i eller eierskap i selskapet.${rg?.inntekter != null ? ' Driftsinntekter ' + kr(rg.inntekter) + '.' : ''}`),
        h1: c.navn, kicker: `Selskap · org.nr. ${esc(c.nr)}`, crumbs: [['Selskaper', site + '/alle/']],
        ld: { '@context': 'https://schema.org', '@type': 'Organization', name: c.navn, taxID: c.nr, ...(c.hjemmeside ? { url: /^https?:/.test(c.hjemmeside) ? c.hjemmeside : 'https://' + c.hjemmeside } : {}) },
        body: facts([['Organisasjonsform', esc(c.formNavn || c.form)], ['Kommune', esc(c.kommune)], ['Bransje', esc(c.nar)], ['Registrert', esc(c.ar)], ['Ansatte', c.ans > 0 ? nf(c.ans) : null], ['Driftsinntekter', rg?.inntekter != null ? kr(rg.inntekter) + (rg.aar ? ` (${rg.aar})` : '') : null], ['Resultat', rg?.resultat != null ? kr(rg.resultat) : null]])
          + block('Politikere', ul(ids.map(i => li(link(p, repPath[i], byId[i].navn), esc([pname(byId[i].parti), c.roles?.[i]?.join(', ') || 'Oppgitt i interesseregisteret'].join(' · '))))))
          + `<p class="meta">Kilde: <a href="https://data.brreg.no/enhetsregisteret/oppslag/enheter/${esc(c.nr)}" rel="noopener">Enhetsregisteret</a> og Stortingets interesseregister.</p>`,
      });
    } });
  }

  // ---------- børsselskaper ----------
  const shortBy = Object.fromEntries((data.short?.liste || []).map(s => [coKey(s.navn), s]));
  const seen = new Set();
  for (const a of Object.values(data.aksjer || {})) {
    if (!a?.navn || !a.notert) continue; const k = slug(a.tick || a.navn); if (seen.has(k)) continue; seen.add(k);
    add('aksjer', a.navn, '#aksje-' + k, p => {
      const ins = (data.innside || []).filter(x => coKey(x.sel) === coKey(a.navn)), fl = (data.flagging || []).filter(x => coKey(x.sel) === coKey(a.navn) || (a.tick && x.tick === a.tick));
      const pol = trades.filter(t => coKey(t.sel) === coKey(a.navn)), sh = shortBy[coKey(a.navn)];
      const om = a.wdesc || a.om || '';
      return layout({ p, hash: '#aksje-' + k, title: `${a.navn}${a.tick ? ` (${a.tick})` : ''} – innsidehandel, store eiere og politikere | Maktkartet`,
        desc: cut(`${a.navn} er notert på ${a.marked || 'Oslo Børs'}. Innsidehandler, flaggemeldinger, shortposisjoner og politikere som har handlet aksjen.${om ? ' ' + om : ''}`),
        h1: a.navn, kicker: `Børsselskap${a.tick ? ' · ' + esc(a.tick) : ''} · ${esc(a.marked || 'Oslo Børs')}`, crumbs: [['Børsselskaper', site + '/aksjer/']],
        ld: { '@context': 'https://schema.org', '@type': 'Corporation', name: a.navn, ...(a.tick ? { tickerSymbol: a.tick } : {}), ...(a.web ? { url: a.web } : {}), ...(a.stiftet ? { foundingDate: String(a.stiftet) } : {}) },
        body: (om ? `<p class="lede">${esc(cut(om, 600))}</p>` : '') + facts([['Marked', esc(a.marked)], ['Ticker', esc(a.tick)], ['Bransje', esc(a.bransje)], ['Stiftet', esc(a.stiftet)], ['Nettsted', a.web && /^https?:\/\//.test(a.web) ? `<a href="${esc(a.web)}" rel="noopener nofollow">${esc(a.web.replace(/^https?:\/\/(www\.)?/, ''))}</a>` : null], ['Shortet', sh?.pst ? `${String(sh.pst).replace('.', ',')} % av aksjene` : null], ['Innsidehandler siste 60 dager', ins.length || null]])
          + block('Politikere som har handlet aksjen', ul(pol.slice(0, 15).map(t => li(`${esc(t.who)} <b>${t.k === 'S' ? 'solgte' : 'kjøpte'}</b>`, date(t.d), t.ver ? kr(t.ver) : ''))))
          + block('Store eiere (flaggemeldinger)', ul(fl.filter(f => ORG.test(f.eier || '') || isOwnerName(f.eier)).slice(0, 10).map(f => li(esc(f.eier), date(f.d), f.pst != null ? String(f.pst).replace('.', ',') + ' %' : '')))),
      });
    });
  }

  // ---------- dommere ----------
  const aktiv = x => !x.slutt;
  for (const j of data.dommere?.liste || []) {
    if (!j.navn || !j.id || !(j.inv || j.selskap || j.forening || j.offentlig || j.virksomhet || j.politisk)) continue;
    add('dommere', `${j.navn}-${j.id}`, '#dommer-' + j.id, p => {
      const inv = (j.inv || []).filter(aktiv), sel = (j.selskap || []).filter(aktiv), andre = [...(j.forening || []), ...(j.offentlig || []), ...(j.politisk || [])].filter(aktiv);
      return layout({ p, hash: '#dommer-' + j.id, type: 'profile', title: `${j.navn}, ${j.tittel || 'dommer'} – verv og investeringer | Maktkartet`,
        desc: cut(`${j.navn} er ${j.tittel || 'dommer'}${j.domstol ? ' i ' + j.domstol : ''}. ${inv.length} registrerte investeringer og ${sel.length} selskapsverv, fra Sidegjøremålsregisteret for dommere.`),
        h1: j.navn, kicker: esc([j.tittel, j.domstol].filter(Boolean).join(' · ')), crumbs: [['Dommere', site + '/dommere/']],
        ld: { '@context': 'https://schema.org', '@type': 'Person', name: j.navn, jobTitle: j.tittel || 'Dommer', ...(j.domstol ? { worksFor: { '@type': 'GovernmentOrganization', name: j.domstol } } : {}) },
        body: block('Investeringer i enkeltselskaper', ul(inv.map(x => li(esc(x.navn), esc(x.type || '')))))
          + block('Verv i selskaper', ul(sel.map(x => li(esc(x.navn), esc([x.verv, x.fra && 'fra ' + String(x.fra).slice(0, 4)].filter(Boolean).join(' · '))))))
          + block('Andre verv og oppdrag', ul(andre.slice(0, 20).map(x => li(esc(x.navn || x.organ || x.tekst || ''), esc(x.verv || x.rolle || '')))))
          + `<p class="meta">Kilde: <a href="https://sidegjoremal.domstol.no/" rel="noopener">Sidegjøremålsregisteret</a> (Domstoladministrasjonen). Størrelsen på investeringene registreres ikke.</p>`,
      });
    }, j.navn);
  }

  // ---------- bistand: én side per land ----------
  const BI = data.bistand?.rader?.length ? data.bistand : null, dn = new Intl.DisplayNames(['nb'], { type: 'region' }), landN = c => ({ PS: 'Palestina', CD: 'DR Kongo', XK: 'Kosovo', BY: 'Belarus' }[c] || dn.of(c));
  const biL = new Map(); if (BI) for (const r of BI.rader) if (/^[A-Z]{2}$/.test(r[2])) { if (!biL.has(r[2])) biL.set(r[2], []); biL.get(r[2]).push(r); }
  const biS = BI ? BI.aar.length - 1 : 0, biY = BI?.aar[biS], bSum = (R, i = biS) => R.reduce((a, r) => a + (r[8][i] || 0), 0), kr1 = t => t >= 1e6 ? `${(t / 1e6).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mrd. kr` : t >= 1e3 ? `${(t / 1e3).toLocaleString('nb-NO', { maximumFractionDigits: 1 })} mill. kr` : `${nf(t * 1000)} kr`;
  const bTop = (R, f) => { const m = new Map(); for (const r of R) { const b = r[8][biS] || 0; if (b) m.set(f(r), (m.get(f(r)) || 0) + b); } return [...m].filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]); };
  for (const [c, R] of biL) { const s = bSum(R), S6 = BI.fast?.siden1960?.land?.[c]; if (!(s > 0)) continue; const F = bTop(R, r => r[4]), M = bTop(R, r => r[5]).filter(([i]) => i >= 0);
    add('bistand', landN(c), '#land-' + c, p => layout({ p, hash: '#land-' + c, title: `Norsk bistand til ${landN(c)} | Maktkartet`, desc: cut(`Norge ga ${kr1(s)} i bistand til ${landN(c)} i ${biY}. Se hva pengene gikk til, hvem som fikk dem og hver enkelt avtale.`), h1: `Norsk bistand til ${landN(c)}`, kicker: 'Bistand', crumbs: [['Bistand', site + '/bistand/']],
      body: facts([...BI.aar.map((y, i) => [String(y), kr1(Math.max(0, bSum(R, i)))]), ['Siden 1960', S6 ? kr1(S6 * 1000) : null]]) + block('Hva pengene går til', ul(F.slice(0, 10).map(([f, b]) => li(esc(BI.formal[f][1]), '', kr1(b))))) + block('Hvem som får pengene', ul(M.slice(0, 10).map(([i, b]) => li(esc(BI.part[i][0]), '', kr1(b)))))
        + block('De største avtalene', ul([...R].filter(r => r[8][biS] > 0).sort((a, b) => b[8][biS] - a[8][biS]).slice(0, 12).map(r => li(esc(BI.fast?.titler?.[r[1]] || r[1]), esc(BI.formal[r[4]][1]), kr1(r[8][biS]))))) + '<p class="meta">Kilde: <a href="https://resultater.norad.no/" rel="noopener">Norad</a> (NLOD). De fleste titlene er skrevet av Norad, på engelsk.</p>' }), landN(c)); }

  // ---------- oversiktssider (gir søkemotorene en vei inn til alt) ----------
  const listPage = (dir, hash, h1, desc, lede, items, crumbs = []) => { const p = dir + '/'; used.add(p); lenker[hash] ??= p; pages.push({ p, hash, build: p => layout({ p, hash, title: `${h1} | Maktkartet`, desc, h1, crumbs, body: `<p class="lede">${esc(lede)}</p>${items(p)}` }) }); return p; };
  const byPage = dir => pages.filter(x => x.p.startsWith(dir + '/') && x.p !== dir + '/');
  listPage('stortinget', '#stortinget', 'Stortingsrepresentantene', `Alle ${reps.length} på Stortinget med verv, eierinteresser og aksjehandler.`, 'Alle representantene, med verv, eierinteresser, aksjehandler og spørsmål til regjeringen.',
    p => Object.entries(data.parti || {}).map(([k, n]) => block(n, ul(reps.filter(r => r.parti === k).map(r => li(link(p, repPath[r.id], r.navn), esc(r.fylke + (r.vara ? ' · vara' : ''))))))).join(''));
  listPage('regjeringen', '#regjeringen', 'Regjeringen', 'Statsrådene med verv, eierinteresser og aksjehandler.', 'Alle statsrådene, med verv, eierinteresser og aksjehandler fra regjeringens interesseregister.',
    p => ul(govs.map(g => li(link(p, lenker['#statsrad-' + hid(g.id)], g.navn), esc(g.tittel)))));
  listPage('partier', '#partier', 'Partiene', 'Partiene på Stortinget: saker, representanter og penger.', 'Partiene på Stortinget, hva de mener, hvem som representerer dem og hvem som gir dem penger.',
    p => ul(Object.entries(data.parti || {}).map(([k, n]) => li(link(p, partyPath[k], n), esc(data.partier?.partier?.[k]?.rolle || '')))));
  listPage('aksjer', '#borsselskaper', 'Børsselskapene', 'Alle aksjeselskaper på Oslo Børs, Euronext Expand og Growth.', 'Alle aksjeselskapene på Oslo Børs, Euronext Expand og Euronext Growth, med innsidehandel, store eiere og shortsalg.',
    p => ul(byPage('aksjer').map(x => li(link(p, x.p, x.label)))));
  if (data.dommere?.liste?.length) listPage('dommere', '#dommere', 'Dommerne', 'Dommeres verv og investeringer fra Sidegjøremålsregisteret.', 'Dommere må registrere verv og investeringer i enkeltselskaper. Her er alle som er lest inn.',
    p => { const J = Object.fromEntries(data.dommere.liste.map(j => ['#dommer-' + j.id, j])); return ul(byPage('dommere').map(x => li(link(p, x.p, x.label), esc([J[x.hash]?.tittel, J[x.hash]?.domstol].filter(Boolean).join(', '))))); });
  if (data.oljefondet) { const o = data.oljefondet, v = o.historikk?.verdi?.slice(-1)[0];
    listPage('oljefondet', '#oljefondet', 'Oljefondet', cut(`Hvordan oljefondet forvaltes: ${v ? nf(v[1]) + ' milliarder kroner, ' : ''}investert i ${o.beholdning?.antall?.aksjer ? nf(o.beholdning.antall.aksjer) + ' selskaper' : 'tusenvis av selskaper'} i utlandet. Avkastning, handlingsregelen og utelukkede selskaper.`),
      'Statens pensjonsfond utland er Norges sparekonto for inntektene fra olje og gass. Pengene er investert i utlandet, og politikerne skal over tid bare bruke avkastningen.',
      () => facts([['Markedsverdi', v ? nf(v[1]) + ' mrd. kr' : null], ['Selskaper med aksjer', o.beholdning?.antall?.aksjer ? nf(o.beholdning.antall.aksjer) : null], ['Utelukkede selskaper', o.utelukket?.length || null], [`Bruk av fondsmidler ${o.budsjett?.budsjettaar || ''}`.trim(), o.budsjett ? `${String(o.budsjett.bruk).replace('.', ',')} mrd. kr` : null]])
        + block('Største aksjeposter', ul((o.beholdning?.aksjer || []).slice(0, 20).map(x => li(esc(x[0]), '', nf(Math.round(x[2] / 1e9)) + ' mrd.'))))); }

  if (data.statsbudsjett) { const B = data.statsbudsjett, m = x => (x / 1e6).toLocaleString('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mrd. kr';
    listPage('statsbudsjettet', '#statsbudsjettet', `Statsbudsjettet ${B.aar}`, cut(`Statsbudsjettet ${B.aar}: rammene Stortinget vedtok, hva som ble endret fra regjeringens forslag, og partienes alternative budsjetter.`), 'Hva Stortinget vedtok, sammenlignet med regjeringens forslag. Beløpene er netto: inntekter på området er trukket fra.',
      () => block('Vedtatte rammer', ul(B.rammer.map(r => li(Object.entries(data.budsjettForklart?.sider || {}).filter(([, x]) => x.type === 'ramme' && x.ref === r.nr).map(([k, x]) => `<a href="${k}/">${esc(x.navn)}</a>`)[0] || esc(r.navn), `forslag ${m(r.forslag)}`, m(r.vedtatt))))) + `<p>Kilde: <a href="${esc(B.kilder.vedtak.url)}" rel="noopener">${esc(B.kilder.vedtak.navn)}</a>.</p>`);
    const F = data.budsjettForklart, pk = L => `<ul class="blist">${L.map(x => `<li>${esc(x.t)}${x.k && F.kilder[x.k] ? ` <span class="meta">(<a href="${esc(F.kilder[x.k].url)}" rel="noopener">${esc(F.kilder[x.k].navn)}</a>)</span>` : ''}</li>`).join('')}</ul>`;
    for (const [k, x] of Object.entries(F?.sider || {})) { const p = `statsbudsjettet/${k}/`, hash = '#budsjett-' + k; used.add(p); lenker[hash] = p;
      pages.push({ p, hash, build: p => layout({ p, hash, title: `${x.navn} i statsbudsjettet ${B.aar} | Maktkartet`, desc: cut(x.hva), h1: x.navn, kicker: `Statsbudsjettet ${B.aar}`, crumbs: [['Statsbudsjettet', site + '/statsbudsjettet/']],
        body: `<p class="lede">${esc(x.hva)}</p>${block('For vanlige folk', pk(x.folk))}${block('For dem med makt', pk(x.makt))}` }) }); } }

  if (BI) listPage('bistand', '#bistand', 'Hvor går bistanden?', `Norge ga ${kr1(BI.tot[biY])} i bistand i ${biY}. Se hva hvert land fikk, hvem pengene gikk gjennom og hva de skulle brukes til.`, `Norge ga ${kr1(BI.tot[biY])} i bistand i ${biY}. Her er beløpet for hvert land.`,
    p => ul([...biL].map(([c, R]) => [c, bSum(R)]).filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]).map(([c, b]) => li(link(p, lenker['#land-' + c], landN(c)), '', kr1(b)))) + block('Hva pengene går til', ul(bTop(BI.rader, r => r[4]).map(([f, b]) => li(esc(BI.formal[f][1]), esc(BI.formal[f][2]), kr1(b))))));
  if (data.staten?.eierskap) { const E = data.staten.eierskap;
    listPage('staten', '#staten', 'Statens selskaper', cut(`Staten eier ${E.selskaper.length} selskaper direkte, blant dem Equinor, DNB, Telenor, Statkraft og NRK. Se statens andel, departement og ledelse.`), `Staten eier ${E.selskaper.length} selskaper direkte. Her er statens andel, hvilket departement som forvalter eierskapet, og hvem som leder selskapet.`,
      p => ul(E.selskaper.map(s => li(used.has(`selskap/${s.nr}/`) ? link(p, `selskap/${s.nr}/`, s.navn) : `<a href="../#org-${esc(s.nr)}">${esc(s.navn)}</a>`, esc(s.dep + (s.ledere?.length ? ' · ' + s.ledere.map(l => `${l.navn} (${l.rolle.toLowerCase()})`).join(', ') : '')), String(s.andel).replace('.', ',') + ' %')))); }
  if (data.staten?.ftf) { const F = data.staten.ftf;
    listPage('folketrygdfondet', '#folketrygdfondet', 'Folketrygdfondet', cut(`Alle aksjene Folketrygdfondet (Statens pensjonsfond Norge) eier, med eierandel og verdi per ${F.dato}.`), 'Statens pensjonsfond Norge forvaltes av Folketrygdfondet og er en av de største eierne på Oslo Børs.',
      () => ul(F.aksjer.slice(0, 120).map(x => li(esc(x.navn), esc(`${x.land} · eier ${String(x.eier).replace('.', ',')} %`), nf(x.verdi) + ' mill. kr')))); }
  if (data.staten?.karantene) { const K = data.staten.karantene;
    listPage('svingdora', '#svingdora', 'Svingdøra: Karantenenemndas vedtak', 'Politikere og statssekretærer som har gått til nye jobber, og om de fikk karantene eller saksforbud.', K.om,
      () => ul(K.vedtak.filter(v => !v.merknad).slice(0, 150).map(v => li(`<b>${esc(v.navn)}</b>${v.til ? ' → ' + esc(v.til) : ''}`, `${date(v.d)}${v.fra ? ' · ' + esc(v.fra) : ''}`, `<a href="${esc(v.url)}" rel="noopener">vedtaket</a>`)))); }

  if (data.medier) { const M = data.medier, PS = M.pressestotte;
    listPage('mediene', '#mediene', 'Hvem eier mediene', 'De store mediehusene, hvem som eier dem, og hvilke aviser som får pressestøtte fra staten.', 'Hvem eier avisene og kanalene, og hvilke medier får penger fra staten?',
      () => block('De store mediehusene', ul((M.konsern || []).map(k => li(`<b>${esc(k.navn)}</b>`, esc(`Eies av ${k.eier}. ${k.om}`)))))
        + (PS ? block(`Pressestøtte ${PS.aar}`, ul(PS.mottakere.map(x => li(esc(x.navn), esc(x.kategori), nf(x.belop) + ' kr')))) : '')); }

  // Rettelser
  const rett = kontakt?.rettelser || [];
  { const p = 'rettelser/'; used.add(p); pages.push({ p, hash: '#om', build: p => layout({ p, hash: '#om', title: 'Rettelser | Maktkartet', desc: 'Feil vi har rettet på Maktkartet, med dato.', h1: 'Rettelser',
    body: `<p class="lede">Vi retter feil så raskt vi kan og noterer det her. Feil som ligger i selve registeret, må rettes hos den som eier registeret; da sier vi fra til dem og lenker til kilden.</p>${rett.length ? ul(rett.map(r => li(esc(r.tekst), date(r.d)))) : '<p>Ingen rettelser ennå.</p>'}` }) }); }

  // Alle sider
  { const p = 'alle/'; used.add(p); pages.push({ p, build: p => layout({ p, title: 'Alle sider | Maktkartet', desc: 'Oversikt over alle politikere, partier, selskaper og dommere på Maktkartet.', h1: 'Alle sider',
    body: [['stortinget', 'Stortinget'], ['regjeringen', 'Regjeringen'], ['partier', 'Partier'], ['aksjer', 'Børsselskaper'], ['selskap', 'Selskaper med politikere'], ['dommere', 'Dommere'], ['bistand', 'Bistand til land']].map(([d, t]) => { const L = pages.filter(x => x.p.startsWith(d + '/') && x.p !== d + '/').map(x => [x.label || x.p, x.p]).sort((a, b) => a[0].localeCompare(b[0], 'nb')); return L.length ? `<details class="kd1 alle"><summary>${esc(t)} <span class="meta">${nf(L.length)}</span></summary><ul>${L.map(([n, u]) => `<li>${link(p, u, n)}</li>`).join('')}</ul></details>` : ''; }).join('')
      + block('Temasidene', ul(['stortinget', 'regjeringen', 'partier', 'aksjer', 'dommere', 'bistand', 'statsbudsjettet', 'oljefondet', 'staten', 'folketrygdfondet', 'svingdora', 'mediene', 'rettelser'].filter(d => used.has(d + '/')).map(d => li(link(p, d + '/', d[0].toUpperCase() + d.slice(1)))))) }) }); }

  // Skriv alt
  for (const x of pages) { await fs.mkdir(path.join(out, x.p), { recursive: true }); await fs.writeFile(path.join(out, x.p, 'index.html'), x.build(x.p)); }
  const urls = ['', ...pages.map(x => x.p)];
  const day = now.toISOString().slice(0, 10);
  await fs.writeFile(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(site + '/' + u)}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  return { lenker, antall: pages.length };
}
