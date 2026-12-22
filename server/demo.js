import { Workspace, User, Incident, Service } from './models.js'
import { stages } from '../shared/workflow.js'

const names = ['Alex Morgan', 'Priya Shah', 'Noah Kim', 'Maya Chen', 'Eli Davis', 'Sofia Reyes']
const catalog = [
  ['Payments API', 'Card authorization, payment capture and refunds'],
  ['Identity', 'Sign-in, session management and single sign-on'],
  ['Web app', 'Customer dashboard and storefront'],
  ['Data pipeline', 'Stream processing and warehouse ingestion'],
  ['Notifications', 'Transactional email and push delivery'],
  ['Core database', 'Primary cluster and regional read replicas'],
  ['Edge network', 'Traffic routing, DNS and content delivery'],
  ['Search', 'Catalog queries and indexing'],
]
const examples = [
  [
    'Elevated latency on checkout requests',
    0,
    'Card authorization requests are taking over three seconds at p95. Checkout completion has dropped for customers in the EU region.',
  ],
  [
    'Intermittent login failures',
    1,
    'Some single sign-on callbacks are returning a 502. Password login is unaffected.',
  ],
  [
    'Delayed webhook delivery',
    4,
    'Outbound deliveries to partner endpoints have fallen behind the scheduled delivery time.',
  ],
  [
    'Read replica lag above threshold',
    5,
    'Read-after-write checks are failing on the secondary cluster.',
  ],
  [
    'Search index out of sync',
    7,
    'New products take several minutes to appear in catalog searches.',
  ],
  ['Dashboard assets failing to load', 2, 'Some users see missing icons after a deployment.'],
  [
    'Ingestion queue backing up',
    3,
    'Consumer lag has crossed the alert threshold on the events topic.',
  ],
  ['Cache misses in Asia Pacific', 6, 'The cache hit ratio dropped after a configuration change.'],
  [
    'Increased rate of declined refunds',
    0,
    'Refund requests time out waiting for the payment provider.',
  ],
  ['Slow profile updates', 1, 'Changes to user metadata take longer than usual to appear.'],
  ['Analytics export stalled', 3, 'Daily exports are waiting on the final aggregation job.'],
  ['Spike in email bounces', 4, 'Delivery monitoring reports an increase in soft bounces.'],
  ['Connection pool saturation', 5, 'Long-running queries are exhausting available connections.'],
  [
    'Stale content on product pages',
    6,
    'Several edge locations still serve an older catalog snapshot.',
  ],
  ['Delayed invoice generation', 0, 'Background workers are retrying PDF generation.'],
  ['Missing chart data on mobile', 2, 'The activity view is blank on narrow screens.'],
  ['Slow autocomplete responses', 7, 'Suggestion latency is above the client timeout.'],
  ['Unexpected session expiry', 1, 'A subset of mobile sessions needs frequent reauthentication.'],
]
const minute = 60000,
  day = 1440 * minute

export async function createDemo() {
  const now = Date.now()
  const expiresAt = new Date(now + day)
  const workspace = await Workspace.create({ name: 'Orbit Labs', expiresAt })
  const common = { workspace: workspace._id, expiresAt }
  const people = await User.insertMany(
    names.map((name, i) => ({
      ...common,
      name,
      email: 'member' + i + '-' + workspace.id + '@example.invalid',
      role: i ? 'Responder' : 'Admin',
      lastRead: new Date(now - 60 * minute),
    })),
  )
  const services = await Service.insertMany(
    catalog.map(([name, description]) => ({
      ...common,
      name,
      description,
      key: name.toLowerCase(),
    })),
  )
  const midnight = new Date(now).setUTCHours(0, 0, 0, 0)
  const items = []
  const recent = [6, 10, 7, 12, 8, 11, 6]
  const pending = [1, 2, 1, 2, 1, 2, 3]
  let activeIndex = 0
  for (let d = 0; d < 30; d++) {
    const total = recent[6 - d] ?? 3 + ((d * 7) % 9)
    for (let j = 0; j < total; j++) {
      const open = j < (pending[6 - d] || 0)
      const n = items.length
      const [title, service, description] = examples[n % examples.length]
      const at = midnight - d * day
      const start =
        d === 0
          ? Math.max(midnight, now - [26, 53, 87, 126, 198, 291][j] * minute)
          : at + (20 - j * 1.4) * 60 * minute
      const end =
        d === 0
          ? Math.max(start, now - [2, 12, 25, 39, 65, 127][j] * minute)
          : start + (24 + ((n * 53) % 178)) * minute
      const severity = open ? [1, 2, 3, 1, 2, 3, 4, 3, 2, 4, 3, 4][activeIndex++] : (n % 4) + 1
      const status = open ? stages[n % 3] : 'Resolved'
      const actor = people[[3, 1, 0, 2, 5, 4][n % 6]]._id
      const events = [{ actor, action: 'declared the incident', at: new Date(start) }]
      if (status !== 'Investigating')
        events.push({
          actor,
          action: 'changed status to Identified',
          note: 'We isolated the affected path and are rolling out a fix.',
          at: new Date((start + end) / 2),
        })
      events.push({
        actor,
        action:
          open && status !== 'Monitoring' ? 'posted an update' : 'changed status to ' + status,
        note: open
          ? [
              'Checking upstream response times and tracing slow requests.',
              'A mitigation is rolling out to the affected region.',
              'The fix is live. We are monitoring recovery.',
            ][n % 3]
          : 'Service metrics have returned to baseline. All checks are passing.',
        at: new Date(end),
      })
      items.push({
        ...common,
        title,
        service: services[service]._id,
        description,
        events,
        assignee: actor,
        severity,
        status,
        createdAt: new Date(start),
        updatedAt: new Date(end),
        resolvedAt: open ? null : new Date(end),
      })
    }
  }
  workspace.counter += items.length
  await workspace.save()
  await Incident.insertMany(items.map((item, i) => ({ ...item, number: workspace.counter - i })))
  return people[0]
}
