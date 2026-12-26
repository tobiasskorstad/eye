// Sender e-post til brukere som har slått på varsler, om nye endringer for det de følger.
// Kjører bare når SUPABASE_URL, SUPABASE_SECRET_KEY, RESEND_API_KEY og EPOST_FRA er satt (GitHub-hemmeligheter).
// Hemmelig nøkkel brukes bare her i GitHub Actions – aldri i nettsiden.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ukesbrev, isoUke } from '../src/tema.js';

const { SUPABASE_URL: SB, SUPABASE_SECRET_KEY: KEY, RESEND_API_KEY: RESEND, EPOST_FRA: FRA } = process.env;
const SITE_URL = (process.env.SITE_URL || 'https://tobiasskorstad.github.io/eye').replace(/\/$/, '') + '/';
const dataDir = process.argv[2] || 'data';
// Bygget kjører hver tredje time, men e-post sendes bare én gang i døgnet (kjøringen rundt kl. 03 norsk tid).
if (process.env.GITHUB_EVENT_NAME === 'schedule' && new Date().getUTCHours() !== 2) { console.log('[varsler] sendes bare om natten'); process.exit(0); }
if (!SB || !KEY || !RESEND || !FRA) { console.log('[varsler] ikke satt opp – hopper over'); process.exit(0); }
if (!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(SB)) throw new Error('ugyldig SUPABASE_URL');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sb = async p => { const r = await fetch(SB + p, { headers: { apikey: KEY, authorization: 'Bearer ' + KEY } }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); };

const pub = JSON.parse(await fs.readFile(path.join(dataDir, 'eye.json'), 'utf8'));
const sentFile = path.join(dataDir, 'varslet.json');
let sent = new Set(); try { sent = new Set(JSON.parse(await fs.readFile(sentFile, 'utf8'))); } catch { }
const since = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
const fresh = (pub.endringer || []).filter(e => !sent.has(e.id) && e.d >= since);
const uke = 'uke-' + isoUke(), brev = new Date().getUTCDay() === 1 && !sent.has(uke) && pub.arkiv?.saker?.length;
if (!fresh.length && !brev) { console.log('[varsler] ingen nye endringer'); process.exit(0); }

const profiler = await sb('/rest/v1/profiles?select=id,epostvarsler,ukesbrev&or=(epostvarsler.eq.true,ukesbrev.eq.true)');
const ids = new Set(profiler.filter(p => p.epostvarsler).map(p => p.id)), brevIds = brev ? profiler.filter(p => p.ukesbrev).map(p => p.id) : [];
const folger = ids.size ? await sb('/rest/v1/folger?select=bruker,type,ref') : [];
const users = []; if (ids.size || brevIds.length) for (let page = 1; page < 50; page++) { const r = await sb(`/auth/v1/admin/users?page=${page}&per_page=1000`); users.push(...r.users); if (r.users.length < 1000) break; }
const email = Object.fromEntries(users.filter(u => u.email && u.email_confirmed_at).map(u => [u.id, u.email]));

let n = 0;
for (const id of ids) {
  if (!email[id]) continue;
  const mine = new Set(folger.filter(f => f.bruker === id).map(f => `${f.type}:${f.ref}`));
  const hits = fresh.filter(e => mine.has(`${e.type}:${e.ref}`) || (e.type === 'rep' && mine.has(`parti:${e.parti}`))).slice(0, 30);
  if (!hits.length) continue;
  const html = `<p>Dette er nytt for det du følger på Maktkartet:</p><ul>${hits.map(e => `<li><a href="${esc(e.lenke?.startsWith('#') ? SITE_URL + e.lenke : e.lenke)}">${esc(e.tekst)}</a></li>`).join('')}</ul><p><a href="${SITE_URL}#konto">Endre varsler eller slett kontoen</a></p>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + RESEND, 'content-type': 'application/json' },
    body: JSON.stringify({ from: FRA, to: [email[id]], subject: `Maktkartet: ${hits.length} ${hits.length === 1 ? 'nyhet' : 'nyheter'} for det du følger`, html }) });
  if (r.ok) n++; else console.log('[varsler] e-post feilet', r.status);
  await new Promise(r => setTimeout(r, 600)); // Resend: maks 2 per sekund
}
// Mandag: ukesbrev om temaene, bare til dem som har slått det på og der det har skjedd noe
let b = 0;
if (brevIds.length) {
  const temaer = await sb('/rest/v1/temaer?select=bruker,tema,ord'), navn = Object.fromEntries((pub.reps || []).map(r => [r.id, `${r.navn} (${r.parti})`])), fra = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  for (const id of brevIds) {
    const x = email[id] && ukesbrev({ arkiv: pub.arkiv, paavirkning: pub.paavirkning, temaer: temaer.filter(t => t.bruker === id), navn, fra, site: SITE_URL }); if (!x) continue;
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + RESEND, 'content-type': 'application/json' }, body: JSON.stringify({ from: FRA, to: [email[id]], subject: x.emne, html: x.html }) });
    if (r.ok) b++; else console.log('[varsler] ukesbrev feilet', r.status);
    await new Promise(r => setTimeout(r, 600));
  }
}
if (brev) sent.add(uke);
for (const e of fresh) sent.add(e.id);
await fs.writeFile(sentFile, JSON.stringify([...sent].slice(-20000)));
console.log(`[varsler] sendte ${n} e-poster og ${b} ukesbrev`);
