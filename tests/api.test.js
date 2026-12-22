import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { connect, disconnect } from '../server/database.js'
import { createApp } from '../server/app.js'
import { User, Session, Workspace } from '../server/models.js'

const app = createApp({ demo: true })
const agent = () => request.agent(app).set('X-IncidentFlow', '1')
const credentials = { email: 'sam@example.org', password: 'sample password 123' }
const account = { ...credentials, name: 'Sam', workspace: 'Team A' }
const owner = agent()
let service, person, invite, incident
const get = async (a) => (await a.get('/api/workspace').expect(200)).body
const register = async (a, body) => a.post('/api/auth/register').send(body).expect(201)
const patch = (a, changes) => a.patch('/api/incidents/1001').send(changes)

before(async () => {
  await connect({ ephemeral: true })
})
after(disconnect)
test('rejects anonymous access and cross-site form posts', async () => {
  await request(app).get('/api/workspace').expect(401)
  await request(app).post('/api/auth/register').send(account).expect(403)
  await owner
    .post('/api/auth/register')
    .send({ ...account, password: '123' })
    .expect(400)
})
test('creates a workspace and a hashed server-side session', async () => {
  const result = await register(owner, account)
  const cookie = result.headers['set-cookie'][0]
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=Lax/)
  const data = await get(owner)
  person = data.userId
  assert.equal(data.members[0].role, 'Admin')
  assert.equal(data.members[0].password, undefined)
  assert.notEqual((await User.findById(person).select('+password')).password, account.password)
  assert.ok(!cookie.includes((await Session.findOne()).digest))
  await owner.post('/api/auth/register').send(account).expect(409)
  assert.equal(await Workspace.countDocuments(), 1)
})
test('sign-in is case insensitive, revocation is immediate', async () => {
  const a = agent()
  await a
    .post('/api/auth/login')
    .send({ ...credentials, password: 'nope' })
    .expect(401)
  await a
    .post('/api/auth/login')
    .send({ ...credentials, email: credentials.email.toUpperCase() })
    .expect(201)
  assert.equal((await get(a)).userId, person)
  await a.post('/api/auth/logout').send({}).expect(204)
  await a.get('/api/workspace').expect(401)
})
test('one-use invitations create responders without admin rights', async () => {
  const member = agent()
  invite = (await owner.post('/api/invitations').send({}).expect(201)).body.invitation
  const other = { ...credentials, name: 'Avery', email: 'avery@example.org', invitation: invite }
  await register(member, other)
  assert.equal((await get(member)).members.length, 2)
  await member.post('/api/invitations').send({}).expect(403)
  await member.post('/api/services').send({ name: 'Internal' }).expect(403)
  await agent()
    .post('/api/auth/register')
    .send({ ...other, email: 'b@example.org' })
    .expect(400)
})
test('service names are unique in a workspace and incident inputs are validated', async () => {
  service = (await owner.post('/api/services').send({ name: 'Billing' }).expect(201)).body._id
  await owner.post('/api/services').send({ name: ' billing ' }).expect(409)
  incident = { title: 'High latency', severity: 1, service, assignee: person }
  await owner
    .post('/api/incidents')
    .send({ ...incident, severity: 0 })
    .expect(400)
  await owner
    .post('/api/incidents')
    .send({ ...incident, status: 'Resolved' })
    .expect(400)
  const res = await owner.post('/api/incidents').send(incident).expect(201)
  assert.equal(res.body.number, 1001)
  assert.equal(res.body.version, 0)
})
test('separate tenants cannot see or write each other’s incidents or reference members and services', async () => {
  const a = agent()
  await register(a, { ...account, email: 'other@example.org', workspace: 'Private' })
  assert.equal((await get(a)).incidents.length, 0)
  await patch(a, { version: 0, note: 'not allowed' }).expect(404)
  await a
    .post('/api/incidents')
    .send({ ...incident, assignee: null })
    .expect(400)
  const ref = (await a.post('/api/services').send({ name: 'Billing' })).body
  await a
    .post('/api/incidents')
    .send({ ...incident, service: ref._id })
    .expect(400)
})
test('only one concurrent writer succeeds on an incident version', async () => {
  const writes = await Promise.all(
    ['first', 'second'].map((note) => patch(owner, { note, version: 0 })),
  )
  assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409])
  assert.equal((await get(owner)).incidents[0].events.length, 2)
})
test('requires resolution and reopen context and preserves the timeline through archival', async () => {
  await patch(owner, { version: 1, status: 'Resolved' }).expect(400)
  await patch(owner, { version: 1, archived: true }).expect(400)
  await patch(owner, { version: 1, status: 'Monitoring', assignee: null }).expect(200)
  const done = await patch(owner, { version: 2, status: 'Resolved', note: 'Deployed fix' }).expect(
    200,
  )
  assert.ok(done.body.resolvedAt)
  await patch(owner, { version: 3, archived: true }).expect(200)
  await patch(owner, { version: 4, note: 'while archived' }).expect(400)
  await patch(owner, { version: 4, archived: false }).expect(200)
  await patch(owner, { version: 5, status: 'Monitoring', note: 'no' }).expect(400)
  await patch(owner, { version: 5, status: 'Investigating' }).expect(400)
  const result = await patch(owner, {
    version: 5,
    status: 'Investigating',
    note: 'Recurrence',
  }).expect(200)
  assert.equal(result.body.resolvedAt, null)
  assert.equal(result.body.events.length, 7)
})
test('parallel declarations have distinct incident numbers', async () => {
  const results = await Promise.all(
    Array.from({ length: 8 }, () => owner.post('/api/incidents').send(incident).expect(201)),
  )
  assert.equal(new Set(results.map((r) => r.body.number)).size, 8)
})
test('demo workspaces expire, are isolated and cannot issue invitations', async () => {
  const demo = agent()
  await demo.post('/api/auth/demo').send({}).expect(201)
  const data = await get(demo)
  assert.equal(data.services.length, 8)
  assert.equal(data.incidents.filter((i) => !i.resolvedAt).length, 12)
  assert.ok(data.workspace.expiresAt)
  assert.equal(data.incidents[0].version, 0)
  await demo.post('/api/invitations').send({}).expect(403)
  await demo.post('/api/read').send({}).expect(204)
  await request(createApp({ demo: false }))
    .post('/api/auth/demo')
    .set('X-IncidentFlow', '1')
    .send({})
    .expect(403)
})
