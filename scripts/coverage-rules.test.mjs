/** Coverage and branches security rules. Needs the emulators running and seeded:  npm run seed:emulator && node scripts/coverage-rules.test.mjs */
import { TEST_USERS } from './seed-emulator.mjs'

const DOCS = 'http://127.0.0.1:8080/v1/projects/demo-jt-express/databases/(default)/documents'
const NAME = 'projects/demo-jt-express/databases/(default)/documents'
const signIn = async (u) => {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...u, returnSecureToken: true }) })
  return (await r.json()).idToken
}
const value = (v) => (typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v })
const fields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, value(v)]))
const who = { visitor: null, agent: await signIn(TEST_USERS.agent), admin: await signIn(TEST_USERS.admin) }
const call = async (user, path, init = {}) => (await fetch(`${DOCS}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(who[user] && { Authorization: `Bearer ${who[user]}` }) } })).status
const commit = (user, docs) => call(user, ':commit', { method: 'POST', body: JSON.stringify({ writes: Object.entries(docs).map(([p, d]) => (d ? { update: { name: `${NAME}/${p}`, fields: fields(d) } } : { delete: `${NAME}/${p}` })) }) })

const id = `rules-${Date.now()}`
const meta = { versionId: id, revision: 1, label: 'test', rowCount: 1, chunkCount: 1 }
const publish = { [`coverageVersions/${id}`]: meta, [`coverageVersions/${id}/chunks/0`]: { revision: 1, rows: '[]' } }
let failed = 0
const expect = async (label, got, want) => {
  const ok = (await got) === want
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` (got ${await got}, want ${want})`}`)
}
// The live pointer isn't touched by a successful write here, so this is safe to run beside a manual test.
await expect('visitor cannot publish', commit('visitor', publish), 403)
await expect('signed-in non-admin cannot publish', commit('agent', publish), 403)
await expect('non-admin cannot move the pointer', commit('agent', { 'coverage/current': meta }), 403)
await expect('admin can write a version', commit('admin', publish), 200)
await expect('pointer cannot name a missing version', commit('admin', { 'coverage/current': { ...meta, versionId: 'nope' } }), 403)
await expect('pointer cannot announce an empty list', commit('admin', { 'coverage/current': { ...meta, rowCount: 0 } }), 403)
await expect('nobody deletes the pointer', commit('admin', { 'coverage/current': null }), 403)
await expect('visitor reads a chunk', call('visitor', `/coverageVersions/${id}/chunks/0`), 200)
await expect('visitor cannot read history', call('visitor', `/coverageVersions/${id}`), 403)
await expect('non-admin cannot list history', call('agent', '/coverageVersions'), 403)
await expect('admin lists history', call('admin', '/coverageVersions'), 200)
await expect('visitor cannot overwrite a chunk', commit('visitor', { [`coverageVersions/${id}/chunks/0`]: { revision: 2, rows: '[]' } }), 403)

const sheet = { info: '[]', staff: '{}', sourceFile: 'test.xlsx', count: 1 }
await expect('visitor cannot publish branches', commit('visitor', { 'branches/current': sheet }), 403)
await expect('non-admin cannot publish branches', commit('agent', { 'branches/current': sheet }), 403)
await expect('admin cannot publish an empty branches sheet', commit('admin', { 'branches/current': { ...sheet, count: 0 } }), 403)
await expect('admin publishes branches', commit('admin', { 'branches/current': sheet }), 200)
await expect('visitor reads branches', call('visitor', '/branches/current'), 200)
await expect('nobody deletes branches', commit('admin', { 'branches/current': null }), 403)
await expect('other branch documents stay locked', call('admin', '/branches/other'), 403)
await fetch(`${DOCS}/branches/current`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } })

await commit('admin', { [`coverageVersions/${id}/chunks/0`]: null })
await fetch(`${DOCS}/coverageVersions/${id}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } })
process.exit(failed ? 1 : 0)
