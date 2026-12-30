// Checks rules.json against Google's own database emulator (Java):
//   curl -O https://storage.googleapis.com/firebase-preview-drop/emulator/firebase-database-emulator-v4.11.2.jar
//   java -jar firebase-database-emulator-v4.11.2.jar --host 127.0.0.1 --port 9000 &   node tools/firebase/check-rules.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const at = 'http://127.0.0.1:9000', ns = 'ns=test-default-rtdb', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const pass = (uid, email, ok = true) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: uid, user_id: uid, uid, email, email_verified: ok, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, aud: 'test', iss: 'https://securetoken.google.com/test', firebase: { sign_in_provider: 'google.com', identities: {} } })}.`;
const ask = async (who, method, path, body) => { const r = await fetch(`${at}/${path}.json?${ns}${who ? `&auth=${who}` : ''}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }); return r.ok ? await r.json() : r.status; };
const admin = (method, path, body) => fetch(`${at}/${path}.json?${ns}`, { method, headers: { Authorization: 'Bearer owner' }, body: typeof body === 'string' ? body : JSON.stringify(body) }).then(async (r) => assert.ok(r.ok, await r.text()));
const no = async (what, answer) => assert.equal(await answer, 401, what), yes = async (what, answer) => { const a = await answer; assert.notEqual(typeof a, 'number', `${what}: ${a}`); return a; };

await admin('PUT', '.settings/rules', readFileSync(new URL('rules.json', import.meta.url), 'utf8')); await admin('PUT', '', null);
const owner = pass('u0', 'you@gmail.com'), ana = pass('u1', 'ana@gmail.com'), ben = pass('u2', 'ben@gmail.com'), now = { '.sv': 'timestamp' };
const take = (who, uid, email, code, by = {}) => ask(who, 'PATCH', 'access', { [`codes/${code}/by`]: { uid, email, name: 'N', at: now, ...by }, [`people/${uid}`]: code });

await yes('the owner makes codes', ask(owner, 'PATCH', 'access/codes', { A: { made: 1 }, B: { made: 1 }, C: { made: 1, off: true } }));
await no('someone else makes a code', ask(ana, 'PATCH', 'access/codes', { X: { made: 1 } }));
await no('someone with the owner’s address, not confirmed', ask(pass('u9', 'you@gmail.com', false), 'GET', 'access/codes'));
await no('reading the list', ask(ana, 'GET', 'access/codes')); await no('reading without signing in', ask('', 'GET', 'access/codes/A')); await no('reading a free code', ask(ana, 'GET', 'access/codes/A'));
await no('a code that was never made', take(ana, 'u1', 'ana@gmail.com', 'NOPE')); await no('a cancelled code', take(ana, 'u1', 'ana@gmail.com', 'C'));
await no('under another address', take(ana, 'u1', 'ben@gmail.com', 'A')); await no('for another account', take(ana, 'u2', 'ana@gmail.com', 'A')); await no('with another date', take(ana, 'u1', 'ana@gmail.com', 'A', { at: 5 }));
await no('saying a code is yours without taking it', ask(ana, 'PUT', 'access/people/u1', 'A'));
await yes('Ana takes A', take(ana, 'u1', 'ana@gmail.com', 'A'));
await no('Ben takes A too', take(ben, 'u2', 'ben@gmail.com', 'A')); await no('Ben says A is his', ask(ben, 'PUT', 'access/people/u2', 'A')); await no('Ben reads A', ask(ben, 'GET', 'access/codes/A')); await no('Ben reads who Ana is', ask(ben, 'GET', 'access/people/u1'));
assert.equal(await ask(ana, 'GET', 'access/people/u1'), 'A'); assert.equal((await ask(ana, 'GET', 'access/codes/A')).by.email, 'ana@gmail.com'); assert.equal(await ask(ben, 'GET', 'access/people/u2'), null);
await yes('the owner cancels A', ask(owner, 'PUT', 'access/codes/A/off', true)); assert.equal((await ask(ana, 'GET', 'access/codes/A')).off, true);
await no('Ana switches it on again', ask(ana, 'DELETE', 'access/codes/A/off')); await no('Ana wipes her name off', ask(ana, 'DELETE', 'access/codes/A/by'));
await yes('Ana gets another code', take(ana, 'u1', 'ana@gmail.com', 'B')); assert.equal(await ask(ana, 'GET', 'access/people/u1'), 'B');
await yes('the owner sends live', ask(owner, 'PUT', 'rooms/r', { at: 1 })); await no('Ana sends live', ask(ana, 'PUT', 'rooms/r', { at: 1 })); await yes('a client watches', ask('', 'GET', 'rooms/r'));
await yes('Ana keeps her shortcuts', ask(ana, 'PUT', 'users/u1/keys', '{"move":["r"]}')); assert.equal(await ask(ana, 'GET', 'users/u1/keys'), '{"move":["r"]}');
await no('Ben reads them', ask(ben, 'GET', 'users/u1/keys')); await no('Ben changes them', ask(ben, 'PUT', 'users/u1/keys', '{}')); await no('without signing in', ask('', 'GET', 'users/u1/keys'));
await no('something else than shortcuts', ask(ana, 'PUT', 'users/u1/more', 'x')); await no('too much', ask(ana, 'PUT', 'users/u1/keys', 'x'.repeat(8001))); await no('all people at once', ask(ana, 'GET', 'users'));
// the views of a share: a client without an account may only add one, now, to a share the owner switched on
const seen = (share, id, by = {}, who = '') => ask(who, 'PATCH', `views/${share}`, { last: { at: now, id }, [`times/${id}`]: now, ...by }), wait = () => new Promise((r) => setTimeout(r, 2200));
await no('a view of a share nobody made', seen('s', 'a')); await no('a client switches counting on', ask('', 'PUT', 'views/s/on', true)); await no('Ana switches it on', ask(ana, 'PUT', 'views/s/on', true));
await yes('the owner switches it on', ask(owner, 'PUT', 'views/s/on', true)); await yes('a view', seen('s', 'a')); await no('another at once', seen('s', 'b')); await wait();
await no('two in one go', seen('s', 'b', { 'times/c': now })); await no('with a time of its own', seen('s', 'b', { 'times/b': 5 })); await no('without the mark', ask('', 'PUT', 'views/s/times/b', now)); await no('something more', seen('s', 'b', { name: 'x' })); await no('a text in the mark', seen('s', 'b', { last: { at: now, id: 'b', more: 'x' } }));
await no('an old one again', seen('s', 'a')); await yes('a second view', seen('s', 'b')); await wait();
await no('a client takes a view away', ask('', 'DELETE', 'views/s/times/a')); await no('wipes the share', ask('', 'DELETE', 'views/s')); await no('wipes the mark', ask('', 'DELETE', 'views/s/last')); await no('reads the views', ask('', 'GET', 'views/s')); await no('Ana reads them', ask(ana, 'GET', 'views/s')); await no('all shares at once', ask(owner, 'GET', 'views'));
assert.equal(Object.keys((await ask(owner, 'GET', 'views/s')).times).length, 2);
console.log('All rules hold.');
