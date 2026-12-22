import express from 'express'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import mongoose from 'mongoose'
import { Workspace, User, Session, Invitation, Service, Incident } from './models.js'
import { hashPassword, matches, token, digest, signIn, cookie, cookieOpts } from './security.js'
import { stages, transitions } from '../shared/workflow.js'
import { createDemo } from './demo.js'

const text = (max) => z.string().trim().min(1).max(max)
const id = z.string().regex(/^[a-f0-9]{24}$/, 'Invalid identifier')
const email = z.string().trim().toLowerCase().email().max(254)
const credentials = z.object({ email, password: z.string().min(1).max(128) })
const registration = credentials.extend({
  password: z.string().min(10).max(128),
  name: text(60),
  workspace: text(60).optional(),
  invitation: z.string().length(64).optional(),
})
const fields = {
  title: text(120),
  description: z.string().trim().max(3000).default(''),
  severity: z.number().int().min(1).max(4),
  service: id,
  assignee: id.nullable().default(null),
}
const changes = z
  .object({
    title: fields.title.optional(),
    description: z.string().trim().max(3000).optional(),
    severity: fields.severity.optional(),
    service: id.optional(),
    assignee: id.nullable().optional(),
    version: z.number().int().nonnegative(),
    status: z.enum(stages).optional(),
    note: z.string().trim().max(2000).default(''),
    archived: z.boolean().optional(),
  })
  .strict()

function requireThat(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message), { status, expose: true })
}
function admin(req) {
  requireThat(req.me.role === 'Admin', 403, 'Only workspace admins can do that.')
}
async function validRefs(workspace, { assignee, service }) {
  if (assignee)
    requireThat(
      await User.exists({ _id: assignee, workspace }),
      400,
      'Choose a member of your workspace.',
    )
  if (service)
    requireThat(
      await Service.exists({ _id: service, workspace }),
      400,
      'Choose a service in your workspace.',
    )
}
const publicUser = '_id name email role lastRead'
const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please try again in 15 minutes.' },
  })
export function createApp({
  demo = process.env.ENABLE_DEMO === 'true' ||
    (process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO !== 'false'),
} = {}) {
  const app = express()
  if (Number(process.env.TRUST_PROXY_HOPS) > 0)
    app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS))
  app.disable('x-powered-by')
  app.use(
    helmet({
      strictTransportSecurity: process.env.NODE_ENV === 'production',
      contentSecurityPolicy: {
        directives: {
          'upgrade-insecure-requests': process.env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  )
  const api = express.Router()
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD'].includes(req.method)) {
      requireThat(
        req.get('X-IncidentFlow') === '1' && req.is('application/json'),
        403,
        'Use the IncidentFlow client for this request.',
      )
    }
    next()
  })
  api.use(express.json({ limit: '24kb' }), cookieParser())
  api.get('/health', (_req, res) => {
    const ok = mongoose.connection.readyState === 1
    res.status(ok ? 200 : 503).json({ ok, demo })
  })
  api.post('/auth/register', limiter(20), async (req, res) => {
    const data = registration.parse(req.body)
    const { name, email, invitation } = data
    requireThat(invitation || data.workspace, 400, 'Enter a workspace name or use an invitation.')
    const password = await hashPassword(data.password)
    let workspace
    if (invitation) {
      const invite = await Invitation.findOne({
        digest: digest(invitation),
        expiresAt: { $gt: new Date() },
      })
      requireThat(invite, 400, 'This invitation has expired or was already used.')
      workspace = await Workspace.findById(invite.workspace)
      requireThat(workspace && !workspace.expiresAt, 400, 'Workspace unavailable.')
    } else {
      workspace = await Workspace.create({ name: data.workspace })
    }
    let user
    try {
      user = await User.create({
        name,
        email,
        password,
        workspace: workspace._id,
        role: invitation ? 'Responder' : 'Admin',
        invitation: invitation ? digest(invitation) : undefined,
      })
    } catch (error) {
      if (!invitation) await Workspace.deleteOne({ _id: workspace._id })
      throw error
    }
    if (invitation) await Invitation.deleteOne({ digest: digest(invitation) })
    await signIn(req, res, user)
  })
  api.post('/auth/login', limiter(30), async (req, res) => {
    const data = credentials.parse(req.body)
    const user = await User.findOne({ email: data.email }).select('+password')
    requireThat(
      await matches(data.password, user?.password),
      401,
      'Email or password is incorrect.',
    )
    await signIn(req, res, user)
  })
  api.post('/auth/demo', limiter(12), async (req, res) => {
    requireThat(demo, 403, 'Demo mode is disabled.')
    await signIn(req, res, await createDemo())
  })
  api.post('/auth/logout', async (req, res) => {
    if (req.cookies[cookie]) await Session.deleteOne({ digest: digest(req.cookies[cookie]) })
    res.clearCookie(cookie, cookieOpts).status(204).end()
  })
  api.use(async (req, _res, next) => {
    const sid = req.cookies[cookie]
    const session =
      sid && (await Session.findOne({ digest: digest(sid), expiresAt: { $gt: new Date() } }))
    const me = session && (await User.findById(session.user))
    const workspace = me && (await Workspace.findById(me.workspace))
    requireThat(
      workspace && (!workspace.expiresAt || workspace.expiresAt > Date.now()),
      401,
      'Please sign in to continue.',
    )
    req.me = me
    req.workspace = workspace
    req.scope = { workspace: workspace._id }
    next()
  })
  api.get('/workspace', async (req, res) => {
    const { scope, me, workspace } = req
    const [members, services, incidents] = await Promise.all([
      User.find(scope).select(publicUser).sort({ name: 1 }).lean(),
      Service.find(scope).select('name description').sort({ name: 1 }).lean(),
      Incident.find(scope).select('-workspace -expiresAt').sort({ updatedAt: -1 }).lean(),
    ])
    res.json({
      userId: me._id,
      workspace: { name: workspace.name, expiresAt: workspace.expiresAt },
      members,
      services,
      incidents,
    })
  })
  api.post('/read', async (req, res) => {
    await User.updateOne({ _id: req.me._id }, { $set: { lastRead: new Date() } })
    res.status(204).end()
  })
  api.post('/invitations', limiter(40), async (req, res) => {
    admin(req)
    requireThat(!req.workspace.expiresAt, 403, 'Create a permanent workspace to invite teammates.')
    const invitation = token()
    await Invitation.create({
      ...req.scope,
      digest: digest(invitation),
      expiresAt: new Date(Date.now() + 86400000),
    })
    res.status(201).json({ invitation })
  })
  api.post('/services', async (req, res) => {
    admin(req)
    const { name, description } = z
      .object({ name: text(60), description: z.string().trim().max(300).default('') })
      .parse(req.body)
    const service = await Service.create({
      ...req.scope,
      name,
      description,
      key: name.toLowerCase(),
      expiresAt: req.workspace.expiresAt,
    })
    res.status(201).json(service)
  })
  api.post('/incidents', async (req, res) => {
    const data = z.object(fields).strict().parse(req.body)
    await validRefs(req.workspace._id, data)
    const workspace = await Workspace.findOneAndUpdate(
      { _id: req.workspace._id },
      { $inc: { counter: 1 } },
      { returnDocument: 'after' },
    )
    const item = await Incident.create({
      ...data,
      ...req.scope,
      number: workspace.counter,
      expiresAt: workspace.expiresAt,
      events: [{ actor: req.me._id, action: 'declared the incident' }],
    })
    res.status(201).json(item)
  })
  api.patch('/incidents/:number', async (req, res) => {
    const number = z.coerce.number().int().positive().parse(req.params.number)
    const data = changes.parse(req.body)
    const item = await Incident.findOne({ ...req.scope, number })
    requireThat(item, 404, 'Incident not found.')
    requireThat(
      item.version === data.version,
      409,
      'Another responder updated this incident. Refresh and review the latest changes.',
    )
    const actions = []
    if (data.archived !== undefined) {
      admin(req)
      requireThat(
        item.status === 'Resolved' &&
          Object.keys(req.body).every((k) => ['archived', 'version'].includes(k)),
        400,
        'Only resolved incidents can be archived or restored.',
      )
      requireThat(data.archived !== item.archived, 400, 'Archive state unchanged.')
      item.archived = data.archived
      actions.push(item.archived ? 'archived the incident' : 'restored the incident')
    } else {
      requireThat(!item.archived, 400, 'Restore this incident before editing it.')
      await validRefs(req.workspace._id, data)
      if (data.status && item.status !== data.status) {
        requireThat(transitions[item.status].includes(data.status), 400, 'Invalid status change.')
        if (data.status === 'Resolved' || item.status === 'Resolved')
          requireThat(data.note, 400, 'Add a note to explain the resolution or reopening.')
        actions.push(
          item.status === 'Resolved' ? 'reopened the incident' : 'changed status to ' + data.status,
        )
        item.status = data.status
        item.resolvedAt = data.status === 'Resolved' ? new Date() : null
      }
      for (const key of ['title', 'description', 'service', 'severity', 'assignee']) {
        if (data[key] === undefined || String(item[key]) === String(data[key])) continue
        item[key] = data[key]
        if (key === 'severity') actions.push('set severity to SEV-' + data.severity)
        else if (key === 'assignee')
          actions.push(
            data.assignee
              ? 'assigned to ' + (await User.findOne({ ...req.scope, _id: data.assignee })).name
              : 'removed the assignee',
          )
        else if (key === 'service')
          actions.push(
            'moved to ' + (await Service.findOne({ ...req.scope, _id: data.service })).name,
          )
        else actions.push('edited the ' + key)
      }
    }
    requireThat(actions.length || data.note, 400, 'Make a change or add a note first.')
    item.events.push({
      actor: req.me._id,
      action: actions.join(', ') || 'posted an update',
      note: data.note,
    })
    await item.save()
    res.json(item)
  })
  api.use((_req, res) => res.status(404).json({ message: 'API endpoint not found.' }))
  const dist = resolve('dist')
  if (existsSync(resolve(dist, 'index.html'))) {
    app.use(express.static(dist))
    app.get('/{*path}', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
  }
  app.use((err, _req, res, _next) => {
    if (err instanceof z.ZodError) {
      const issue = err.issues[0]
      return res
        .status(400)
        .json({ message: (issue.path.join('.') || 'Input') + ' — ' + issue.message })
    }
    if (err.code === 11000)
      return res
        .status(409)
        .json({
          message: err.keyPattern?.key
            ? 'This service name is already in use.'
            : 'Account already exists or invitation already used.',
        })
    if (err.name === 'VersionError')
      return res.status(409).json({ message: 'This incident changed. Refresh and try again.' })
    if (err.type === 'entity.parse.failed')
      return res.status(400).json({ message: 'Invalid JSON.' })
    if (err.expose) return res.status(err.status || 400).json({ message: err.message })
    console.error('Request error', err.name, err.code)
    res.status(500).json({ message: 'Could not complete your request. Please try again.' })
  })
  return app
}
