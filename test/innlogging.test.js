import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const kode = src.slice(src.indexOf('async function kontoInit()'), src.indexOf('\n}', src.indexOf('async function kontoInit()')) + 2);
/** Kjører kontoInit med en gitt adresse, nøkkel i fanen og lagret økt. */
async function kjor(search, { nokkel = null, lagret = null, feil = false } = {}) {
  const KO = { s: null, melding: '' }, kall = [], url = [], ss = new Map(nokkel ? [['eye-pkce', nokkel]] : []);
  const omgivelser = { AUTH: {}, $: () => ({}), location: { search, pathname: '/eye/' }, sessionStorage: { getItem: k => ss.get(k) ?? null, removeItem: k => ss.delete(k) }, history: { replaceState: (a, b, u) => url.push(u) },
    KO, store: { get: () => lagret }, authPost: async (p, b) => { kall.push(b); if (feil || !b.auth_code) throw new Error('nei'); return { access_token: 'ny' }; }, saveSession: s => { KO.s = s; }, loadMine: async () => { }, renderKonto: () => { }, kontoView: () => { } };
  await new Function(...Object.keys(omgivelser), `${kode}; return kontoInit();`)(...Object.values(omgivelser)).catch(e => { if (!/is not defined/.test(e.message)) throw e; });
  return { KO, kall, url, nokkelIgjen: ss.size };
}
test('innlogging: en kode i adressen gjør ingenting uten nøkkelen fra samme fane', async () => {
  const x = await kjor('?code=fremmed', { lagret: { access_token: 'min' } });
  assert.equal(x.kall.length, 0); assert.equal(x.KO.s.access_token, 'min'); assert.deepEqual(x.url, ['/eye/#konto']);
});
test('innlogging: kode og nøkkel gir ny økt, og nøkkelen brukes bare én gang', async () => {
  const x = await kjor('?code=abc', { nokkel: 'v' });
  assert.deepEqual(x.kall, [{ auth_code: 'abc', code_verifier: 'v' }]); assert.equal(x.KO.s.access_token, 'ny'); assert.equal(x.nokkelIgjen, 0); assert.equal(x.KO.melding, '');
});
test('innlogging: feil og avbrudd gir melding, ikke økt', async () => {
  assert.match((await kjor('?code=abc', { nokkel: 'v', feil: true })).KO.melding, /feilet/);
  assert.match((await kjor('?error_description=nei', { nokkel: 'v' })).KO.melding, /avbrutt/);
  assert.equal((await kjor('')).kall.length, 0);
});
