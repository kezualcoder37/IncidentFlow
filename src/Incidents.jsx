import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Plus,
  Search,
  ArrowLeft,
  Archive,
  RotateCcw,
  Send,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Inbox,
} from 'lucide-react'
import { active, incidentKey, levels, stages, transitions } from '../shared/workflow'
import { api } from './api'
import {
  Avatar,
  Person,
  Select,
  Status,
  Severity,
  Empty,
  Modal,
  useSubmit,
  useWorkspace,
  ago,
  stamp,
} from './ui'
import { ServiceForm } from './Workspace'

export function IncidentList({ items }) {
  const { catalog } = useWorkspace()
  const navigate = useNavigate()
  if (!items.length) return <Empty title="No incidents to show" icon={Inbox} />
  return (
    <table className="incident-list">
      <thead>
        <tr>
          {['Incident', 'Severity', 'Status', 'Assignee', 'Updated'].map((name) => (
            <th key={name}>{name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i._id} onClick={() => navigate('/incidents/' + i.number)}>
            <td>
              <Link
                className="incident-title"
                to={'/incidents/' + i.number}
                onClick={(e) => e.stopPropagation()}
              >
                {i.title}
              </Link>
              <small>
                {incidentKey(i)} <span>·</span> {catalog[i.service]?.name}
              </small>
            </td>
            <td>
              <Severity level={i.severity} />
            </td>
            <td>
              <Status value={i.status} />
            </td>
            <td>
              <Person id={i.assignee} />
            </td>
            <td title={stamp(i.updatedAt)}>{ago(i.updatedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SeverityOptions() {
  return levels.map((level, i) => (
    <option key={level} value={i + 1}>
      SEV-{i + 1} · {level}
    </option>
  ))
}
export function IncidentForm({ item, close }) {
  const { services, members, me, admin, refresh, notify } = useWorkspace()
  const { submit, busy, error } = useSubmit()
  const navigate = useNavigate()
  const [start, setStart] = useState(false)
  if (start) return <ServiceForm close={() => setStart(false)} />
  async function save(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    data.severity = Number(data.severity)
    data.assignee ||= null
    await submit(async () => {
      const result = item
        ? await api('/incidents/' + item.number, { ...data, version: item.version }, 'PATCH')
        : await api('/incidents', data)
      await refresh()
      close()
      notify(item ? 'Incident updated' : incidentKey(result) + ' created')
      navigate('/incidents/' + result.number)
    })
  }
  return (
    <Modal title={item ? 'Edit incident' : 'New incident'} close={close} wide>
      {services.length ? (
        <form onSubmit={save}>
          <label>
            Incident title
            <input
              name="title"
              autoFocus
              required
              maxLength={120}
              defaultValue={item?.title}
              placeholder="What’s happening?"
            />
          </label>
          <label>
            Description
            <textarea
              rows={4}
              name="description"
              defaultValue={item?.description}
              maxLength={3000}
              placeholder="Describe the impact and what you know so far…"
            />
          </label>
          <div className="formgrid">
            <label>
              Service
              <Select label="Service" name="service" required defaultValue={item?.service || ''}>
                <option value="" disabled>
                  Select a service
                </option>
                {services.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              Severity
              <Select label="Severity" name="severity" defaultValue={item?.severity ?? 2}>
                <SeverityOptions />
              </Select>
            </label>
          </div>
          <label>
            Assignee
            <Select label="Assignee" name="assignee" defaultValue={item?.assignee || ''}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name}
                  {m._id === me._id ? ' (you)' : ''}
                </option>
              ))}
            </Select>
          </label>
          {error}
          <div className="formactions">
            <button className="secondary" type="button" onClick={close}>
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              {item ? 'Save changes' : 'Create incident'}
            </button>
          </div>
        </form>
      ) : (
        <div className="stack">
          <p>
            {admin
              ? 'Add your first service before declaring an incident.'
              : 'Ask an admin to create a service first.'}
          </p>
          {admin && (
            <button className="primary" onClick={() => setStart(true)}>
              Add service
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}

export function Incidents({ mine, newIncident }) {
  const { incidents, me, services, catalog, members } = useWorkspace()
  const [params, set] = useSearchParams()
  const view = params.get('view') || (mine ? 'Active' : 'All')
  const query = params.get('q') || ''
  const severity = params.get('severity') || ''
  const service = params.get('service') || ''
  const assignee = mine ? me._id : params.get('assignee') || ''
  const list = incidents.filter(
    (i) =>
      (view === 'Archived'
        ? i.archived
        : !i.archived && (view === 'All' || (view === 'Active' ? active(i) : i.status === view))) &&
      (!assignee || (assignee === 'none' ? !i.assignee : i.assignee === assignee)) &&
      (!severity || String(i.severity) === severity) &&
      (!service || i.service === service) &&
      [i.title, incidentKey(i), catalog[i.service]?.name]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const pages = Math.max(1, Math.ceil(list.length / 12))
  const page = Math.max(1, Math.min(pages, Number.parseInt(params.get('page')) || 1))
  function change(k, v) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (v) next.set(k, v)
    else next.delete(k)
    set(next, { replace: true })
  }
  return (
    <>
      <div className="pagehead">
        <h1>{mine ? 'My queue' : 'Incidents'}</h1>
        <button className="primary" onClick={newIncident}>
          <Plus />
          New incident
        </button>
      </div>
      <section className="card tablecard">
        <div className="filters">
          <div className="finder">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search incidents…"
              aria-label="Filter incidents"
              value={query}
              onChange={(e) => change('q', e.target.value)}
            />
          </div>
          <Select
            label="Filter by status"
            value={view}
            onChange={(e) => change('view', e.target.value)}
          >
            {['All', 'Active', ...stages, 'Archived'].map((v) => (
              <option key={v} value={v}>
                {v === 'All' ? 'All statuses' : v}
              </option>
            ))}
          </Select>
          <Select
            label="Filter by severity"
            value={severity}
            onChange={(e) => change('severity', e.target.value)}
          >
            <option value="">All severities</option>
            <SeverityOptions />
          </Select>
          <Select
            label="Filter by service"
            value={service}
            onChange={(e) => change('service', e.target.value)}
          >
            <option value="">All services</option>
            {services.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </Select>
          {!mine && (
            <Select
              label="Filter by assignee"
              value={assignee}
              onChange={(e) => change('assignee', e.target.value)}
            >
              <option value="">All assignees</option>
              <option value="none">Unassigned</option>
              {members.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
          {params.size > 0 && (
            <button className="link" onClick={() => set({})}>
              Reset
            </button>
          )}
        </div>
        <IncidentList items={list.slice((page - 1) * 12, page * 12)} />
        <div className="pager row spread">
          <span>{list.length} incidents</span>
          <div className="row">
            <button
              aria-label="Previous page"
              className="icon"
              disabled={page === 1}
              onClick={() => change('page', page - 1)}
            >
              <ChevronLeft />
            </button>
            {page} / {pages}
            <button
              aria-label="Next page"
              className="icon"
              disabled={page === pages}
              onClick={() => change('page', page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </section>
    </>
  )
}

function Update({ item }) {
  const { submit, busy, error } = useSubmit()
  const { refresh, notify } = useWorkspace()
  const [choice, setChoice] = useState(null)
  const stale = choice !== null && choice.version !== item.version
  const status = stale || !choice ? item.status : choice.value
  const [note, setNote] = useState('')
  const needsNote = status !== item.status && (status === 'Resolved' || item.status === 'Resolved')
  function save(e) {
    e.preventDefault()
    submit(async () => {
      await api('/incidents/' + item.number, { status, note, version: item.version }, 'PATCH')
      await refresh()
      setNote('')
      setChoice(null)
      notify('Update posted')
    })
  }
  return (
    <form onSubmit={save}>
      <label>
        Post an update
        <textarea
          name="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          required={needsNote || status === item.status}
          placeholder={needsNote ? 'Explain what changed…' : 'Share progress with your team…'}
          maxLength={2000}
          rows={3}
        />
      </label>
      <div className="row spread">
        <Select
          label="Incident status"
          value={status}
          onChange={(e) => setChoice({ value: e.target.value, version: item.version })}
        >
          {[item.status, ...transitions[item.status]].map((s) => (
            <option value={s} key={s}>
              {item.status === 'Resolved' && s === 'Investigating' ? 'Reopen incident' : s}
            </option>
          ))}
        </Select>
        <button className="primary" disabled={busy || stale}>
          <Send />
          Post update
        </button>
      </div>
      {stale && (
        <p role="alert">
          Another responder updated this incident. Review the timeline and{' '}
          <button type="button" className="link" onClick={() => setChoice(null)}>
            use the latest status
          </button>
          .
        </p>
      )}
      {error}
    </form>
  )
}

export function Detail() {
  const { number } = useParams()
  const { incidents, people, catalog, admin, refresh, notify } = useWorkspace()
  const [editing, edit] = useState(null)
  const { submit, error, busy } = useSubmit()
  const item = incidents.find((i) => String(i.number) === number)
  if (!item)
    return (
      <Empty title="Incident unavailable">
        <Link className="link" to="/incidents">
          Back to incidents
        </Link>
      </Empty>
    )
  const archive = () =>
    submit(async () => {
      await api(
        '/incidents/' + number,
        { archived: !item.archived, version: item.version },
        'PATCH',
      )
      await refresh()
      notify(item.archived ? 'Incident restored' : 'Incident archived')
    })
  return (
    <>
      <Link className="link back" to="/incidents">
        <ArrowLeft />
        Incidents
      </Link>
      <div className="pagehead detailhead">
        <div>
          <small>
            {incidentKey(item)}
            {item.archived ? ' · ARCHIVED' : ''}
          </small>
          <h1>{item.title}</h1>
        </div>
        <div className="row">
          {admin && item.status === 'Resolved' && (
            <button className="secondary" disabled={busy} onClick={archive}>
              {item.archived ? (
                <>
                  <RotateCcw />
                  Restore
                </>
              ) : (
                <>
                  <Archive />
                  Archive
                </>
              )}
            </button>
          )}
          {!item.archived && (
            <button className="secondary" onClick={() => edit(item)}>
              <Pencil />
              Edit incident
            </button>
          )}
        </div>
      </div>
      {error}
      <div className="details">
        <div className="card report">
          <h2>Incident description</h2>
          <p>{item.description || 'No description provided.'}</p>
          {!item.archived && <Update item={item} key={item.number} />}
          <h2>Timeline</h2>
          <ol className="timeline">
            {[...item.events].reverse().map((e, index) => (
              <li key={index}>
                <Avatar member={people[e.actor]} size={32} />
                <div>
                  <strong>{people[e.actor]?.name}</strong> {e.action}
                  <time>{stamp(e.at)}</time>
                  {e.note && <p>{e.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <section className="card facts">
          <h2>Incident details</h2>
          <dl>
            <dt>Status</dt>
            <dd>
              <Status value={item.status} />
            </dd>
            <dt>Severity</dt>
            <dd>
              <Severity level={item.severity} full />
            </dd>
            <dt>Service</dt>
            <dd>{catalog[item.service]?.name}</dd>
            <dt>Assignee</dt>
            <dd>
              <Person id={item.assignee} />
            </dd>
            <dt>Reported</dt>
            <dd>{stamp(item.createdAt)}</dd>
            {item.resolvedAt && (
              <>
                <dt>Resolved</dt>
                <dd>{stamp(item.resolvedAt)}</dd>
              </>
            )}
          </dl>
        </section>
      </div>
      {editing && <IncidentForm item={editing} close={() => edit(null)} />}
    </>
  )
}
