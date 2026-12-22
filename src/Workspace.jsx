import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Server, ArrowRight, Copy, UserPlus, History } from 'lucide-react'
import { Avatar, Modal, Empty, useWorkspace, useSubmit, stamp } from './ui'
import { api } from './api'
import { active, incidentKey } from '../shared/workflow'

export function ServiceForm({ close }) {
  const { refresh, notify } = useWorkspace()
  const { submit, busy, error } = useSubmit()
  function save(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    submit(async () => {
      await api('/services', data)
      await refresh()
      close()
      notify('Service added')
    })
  }
  return (
    <Modal title="Add service" close={close}>
      <form onSubmit={save}>
        <label>
          Service name
          <input name="name" required autoFocus maxLength={60} placeholder="Payments API" />
        </label>
        <label>
          Description
          <textarea
            name="description"
            rows={3}
            maxLength={300}
            placeholder="What does this service do?"
          />
        </label>
        {error}
        <button className="primary" disabled={busy}>
          Save service
        </button>
      </form>
    </Modal>
  )
}

export function Services() {
  const { services, incidents, admin } = useWorkspace()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="pagehead">
        <h1>Services</h1>
        {admin && (
          <button className="primary" onClick={() => setAdding(true)}>
            <Plus />
            Add service
          </button>
        )}
      </div>
      <div className="tilegrid">
        {services.map((s) => {
          const open = incidents.filter((i) => active(i) && i.service === s._id)
          return (
            <article className="card tile" key={s._id}>
              <div className="row">
                <span className="tile-icon">
                  <Server />
                </span>
                <h2>{s.name}</h2>
              </div>
              <p>{s.description || 'No description provided.'}</p>
              <Link to={'/incidents?view=Active&service=' + s._id} className="row spread">
                <span className={open.length ? 'impact' : 'clear'}>
                  {open.length
                    ? open.length + ' active incident' + (open.length > 1 ? 's' : '')
                    : 'No active incidents'}
                </span>
                <ArrowRight size={16} />
              </Link>
            </article>
          )
        })}
      </div>
      {!services.length && <Empty title="No services yet" icon={Server} />}
      {adding && <ServiceForm close={() => setAdding(false)} />}
    </>
  )
}

export function Team() {
  const { workspace, members, incidents, me, admin } = useWorkspace()
  const [url, setUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const { submit, busy, error } = useSubmit()
  const invite = () =>
    submit(async () => {
      const data = await api('/invitations', {})
      setUrl(location.origin + '/#invite=' + data.invitation)
      setCopied(false)
    })
  return (
    <>
      <div className="pagehead">
        <h1>Team</h1>
        {admin && !workspace.expiresAt && (
          <button className="primary" onClick={invite} disabled={busy}>
            <UserPlus />
            Invite member
          </button>
        )}
      </div>
      {error}
      {workspace.expiresAt && (
        <p className="notice">
          This demo uses sample team members. Invitations are available in permanent workspaces.
        </p>
      )}
      <div className="card members">
        {members.map((m) => (
          <div className="member" key={m._id}>
            <Avatar size={38} member={m} />
            <div>
              <strong>
                {m.name}
                {m._id === me._id ? ' (you)' : ''}
              </strong>
              {!workspace.expiresAt && <small>{m.email}</small>}
            </div>
            <span>{m.role}</span>
            <Link className="link" to={'/incidents?view=Active&assignee=' + m._id}>
              {incidents.filter((i) => active(i) && i.assignee === m._id).length} active{' '}
              <ArrowRight />
            </Link>
          </div>
        ))}
      </div>
      {url && (
        <Modal title="Invite a responder" close={() => setUrl('')}>
          <div className="stack">
            <p>
              Share this private link with one teammate. It expires in 24 hours or after one use.
            </p>
            <input
              aria-label="Invitation link"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button
              className="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  setCopied(true)
                } catch {
                  document.querySelector('[aria-label="Invitation link"]').select()
                }
              }}
            >
              <Copy />
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

export function ActivityLog() {
  const { events, people } = useWorkspace()
  const [limit, setLimit] = useState(25)
  return (
    <>
      <div className="pagehead">
        <h1>Activity log</h1>
      </div>
      <div className="card log">
        {events.slice(0, limit).map((e, i) => (
          <Link to={'/incidents/' + e.item.number} key={i}>
            <Avatar member={people[e.actor]} size={34} />
            <div>
              <strong>{people[e.actor]?.name}</strong> {e.action}
              <small>
                {incidentKey(e.item)} · {e.item.title}
              </small>
            </div>
            <time>{stamp(e.at)}</time>
          </Link>
        ))}
        {events.length > limit && (
          <button className="link" onClick={() => setLimit(limit + 25)}>
            Show more
          </button>
        )}
        {!events.length && <Empty title="No activity yet" icon={History} />}
      </div>
    </>
  )
}
