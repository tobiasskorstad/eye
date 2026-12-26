// Temasøk for ukesbrevet. Samme regel som `temaRe` i public/app.js (en test passer på at de er like):
// ord med minst fire tegn treffer også inne i sammensatte ord, korte ord bare alene.
import { frister, FTXT } from './paavirkning.js';
export function ordRe(ord) {
  const L = (Array.isArray(ord) ? ord : String(ord || '').split(/[,;]+/)).map(s => s.trim()).filter(s => s.length > 1).map(w => { const e = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); return w.length >= 4 ? e : `(?<![\\p{L}\\d])${e}(?![\\p{L}\\d])`; });
  return L.length ? new RegExp(L.join('|'), 'iu') : null;
}
/** Hva som har skjedd om temaet siden en dato: saker som er nye eller endret, og spørsmål til regjeringen. */
export function temaUke(arkiv, ord, fra) {
  const re = ordRe(ord); if (!re || !arkiv) return { saker: [], sp: [] };
  return {
    saker: (arkiv.saker || []).filter(s => s.d >= fra && !/spørretime|^interpellasjon/i.test(s.t) && (re.test(s.t) || (s.l && re.test(s.l)) || (s.e || []).some(e => re.test(e)))).sort((a, b) => a.s - b.s || b.d.localeCompare(a.d)),
    sp: (arkiv.sp || []).filter(x => x[1] >= fra && re.test(x[5])).sort((a, b) => b[1].localeCompare(a[1])),
  };
}
/** Ukenummer etter ISO 8601, så samme uke aldri får to brev. */
export function isoUke(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return `${t.getUTCFullYear()}-${String(Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Ukesbrevet som HTML, eller null når det ikke har skjedd noe om temaene. */
export function ukesbrev({ arkiv, temaer, navn = {}, fra, site, paavirkning = null, naa = new Date().toISOString().slice(0, 16) }) {
  // Frister de neste tre ukene i høringer om temaet: samme sak, eller ordet står i tittelen
  const til = new Date(Date.parse(naa + 'Z') + 21 * 864e5).toISOString().slice(0, 16), alle = frister(paavirkning, naa).filter(f => f.d <= til && f.type !== 'horing');
  const fr = ord => { const re = ordRe(ord); if (!re || !alle.length) return []; const ids = new Set((arkiv?.saker || []).filter(s => re.test(s.t) || (s.l && re.test(s.l)) || (s.e || []).some(e => re.test(e))).map(s => String(s.id))); return alle.filter(f => re.test(f.h.t) || f.h.saker.some(i => ids.has(String(i)))); };
  const L = temaer.map(t => ({ t, ...temaUke(arkiv, t.ord, fra), fr: fr(t.ord) })).filter(x => x.saker.length || x.sp.length || x.fr.length); if (!L.length) return null;
  const sak = s => `<li><a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(s.id)}">${esc(s.t)}</a><br>${esc([s.s ? 'Avgjort' : 'Til behandling', s.k].filter(Boolean).join(', '))}</li>`;
  const html = L.map(x => `<h2><a href="${esc(site)}#sak-${encodeURIComponent(x.t.tema)}">${esc(x.t.tema.charAt(0).toUpperCase() + x.t.tema.slice(1))}</a></h2>${x.fr.length ? `<p>Frister du må rekke:</p><ul>${x.fr.slice(0, 5).map(f => `<li>${esc(f.d.slice(8, 10) + '.' + f.d.slice(5, 7) + '. kl. ' + f.d.slice(11).replace(':', '.'))}: <a href="${esc(site)}#innspill-${encodeURIComponent(f.h.id)}">${esc(f.h.t)}</a><br>${esc(FTXT[f.type])}, ${esc(f.h.k)}</li>`).join('')}</ul>` : ''}${x.saker.length ? `<ul>${x.saker.slice(0, 8).map(sak).join('')}</ul>` : ''}${x.sp.length ? `<p>${x.sp.length} ${x.sp.length === 1 ? 'nytt spørsmål' : 'nye spørsmål'} til regjeringen:</p><ul>${x.sp.slice(0, 5).map(q => `<li>${esc(navn[q[0]] || 'En representant')}: ${esc(q[5].length > 200 ? q[5].slice(0, 197) + '…' : q[5])}</li>`).join('')}</ul>` : ''}`).join('');
  return { emne: `Uken på Stortinget: ${L.slice(0, 3).map(x => x.t.tema).join(', ')}`.slice(0, 140), html: `<p>Dette har skjedd den siste uken med temaene du følger.</p>${html}<p>Du får brevet fordi du har slått det på. <a href="${esc(site)}#konto">Slå det av på Min side</a>.</p>` };
}
