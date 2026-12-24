// Temasøk for ukesbrevet. Samme regel som `temaRe` i public/app.js (en test passer på at de er like):
// ord med minst fire tegn treffer også inne i sammensatte ord, korte ord bare alene.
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
export function ukesbrev({ arkiv, temaer, navn = {}, fra, site }) {
  const L = temaer.map(t => ({ t, ...temaUke(arkiv, t.ord, fra) })).filter(x => x.saker.length || x.sp.length); if (!L.length) return null;
  const sak = s => `<li><a href="https://www.stortinget.no/no/Saker-og-publikasjoner/Saker/Sak/?p=${encodeURIComponent(s.id)}">${esc(s.t)}</a><br>${esc([s.s ? 'Avgjort' : 'Til behandling', s.k].filter(Boolean).join(', '))}</li>`;
  const html = L.map(x => `<h2><a href="${esc(site)}#sak-${encodeURIComponent(x.t.tema)}">${esc(x.t.tema.charAt(0).toUpperCase() + x.t.tema.slice(1))}</a></h2>${x.saker.length ? `<ul>${x.saker.slice(0, 8).map(sak).join('')}</ul>` : ''}${x.sp.length ? `<p>${x.sp.length} ${x.sp.length === 1 ? 'nytt spørsmål' : 'nye spørsmål'} til regjeringen:</p><ul>${x.sp.slice(0, 5).map(q => `<li>${esc(navn[q[0]] || 'En representant')}: ${esc(q[5].length > 200 ? q[5].slice(0, 197) + '…' : q[5])}</li>`).join('')}</ul>` : ''}`).join('');
  return { emne: `Uken på Stortinget: ${L.slice(0, 3).map(x => x.t.tema).join(', ')}`.slice(0, 140), html: `<p>Dette har skjedd den siste uken med temaene du følger.</p>${html}<p>Du får brevet fordi du har slått det på. <a href="${esc(site)}#konto">Slå det av på Min side</a>.</p>` };
}
