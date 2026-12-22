import { useEffect, useState } from 'react'
import { NavLink, Link, Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom'
import {
  LayoutDashboard,
  TriangleAlert,
  Inbox,
  Boxes,
  Users,
  History,
  PanelLeft,
  ChevronRight,
  Search,
  Bell,
  LogOut,
  BookOpen,
  Radio,
  Menu,
  Building2,
  CheckCheck,
  ArrowUpRight,
  ChevronDown,
} from 'lucide-react'
import { Brand, Avatar, Modal, Empty, Status, ago, useWorkspace } from './ui'
import { api } from './api'
import { active, incidentKey } from '../shared/workflow'
import Overview from './Overview'
import { Incidents, Detail, IncidentForm } from './Incidents'
import { Services, Team, ActivityLog } from './Workspace'

const links = [
  ['/', 'Overview', LayoutDashboard],
  ['/incidents', 'Incidents', TriangleAlert],
  ['/mine', 'My queue', Inbox],
  ['/services', 'Services', Boxes],
  ['/team', 'Team', Users],
  ['/activity', 'Activity log', History],
]

export default function Shell() {
  const { workspace, me, incidents, events, logout, offline, refresh, people, catalog, notify } =
    useWorkspace()
  const { pathname } = useLocation()
  const page =
    links.find(([path]) => pathname === path || pathname.startsWith(path + '/'))?.[1] || 'Overview'
  const navigate = useNavigate()
  const [modal, setModal] = useState('')
  const [collapsed, toggle] = useState(false)
  const [mobile, showMobile] = useState(false)
  const [query, search] = useState('')
  const unread = events.filter((e) => e.at > me.lastRead && e.actor !== me._id)
  const close = () => {
    setModal('')
    search('')
  }
  useEffect(() => {
    showMobile(false)
    setModal('')
    search('')
    window.scrollTo(0, 0)
    document.title = page + ' · IncidentFlow'
  }, [pathname, page])
  useEffect(() => {
    function keyboard(e) {
      if (e.key === 'Escape') showMobile(false)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setModal((m) => m || 'Search incidents')
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [])
  const open = incidents.filter(active)
  const newIncident = () => setModal('New incident')
  const results = incidents
    .filter((i) =>
      [incidentKey(i), i.title, i.description, catalog[i.service]?.name, people[i.assignee]?.name]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .slice(0, 10)
  return (
    <div className={'app' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobile' : '')}>
      {mobile && (
        <button
          className="backdrop"
          aria-label="Close navigation"
          onClick={() => showMobile(false)}
        />
      )}
      <aside>
        <Link
          className="brandlink"
          to="/"
          aria-label="IncidentFlow home"
          onClick={() => showMobile(false)}
        >
          <Brand />
        </Link>
        <nav>
          {links.map(([to, label, Icon], index) => (
            <div key={to}>
              {(index === 0 || index === 3) && (
                <div className="nav-label">{index === 0 ? 'Workspace' : 'Organization'}</div>
              )}
              <NavLink to={to} end={to === '/'} onClick={() => showMobile(false)} title={label}>
                <Icon />
                <span>{label}</span>
                {index === 1 && <b>{open.length}</b>}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="asidefoot">
          <button
            className="navbutton"
            title="Quick guide"
            onClick={() => {
              showMobile(false)
              setModal('Quick guide')
            }}
          >
            <BookOpen />
            <span>Quick guide</span>
          </button>
          <div className="org">
            <div>
              <Building2 size={18} />
            </div>
            <span>
              <strong>{workspace.name}</strong>
              <small>{workspace.expiresAt ? 'Demo workspace' : 'Team workspace'}</small>
            </span>
          </div>
        </div>
      </aside>
      <div className="surface">
        <header>
          <div className="row crumbs">
            <button
              className="icon desktop"
              aria-label="Toggle sidebar"
              onClick={() => toggle(!collapsed)}
            >
              <PanelLeft />
            </button>
            <button
              className="icon mobileonly"
              aria-label="Open navigation"
              onClick={() => showMobile(true)}
            >
              <Menu />
            </button>
            <i />
            <Link to="/">{workspace.name}</Link>
            <ChevronRight size={14} />
            <strong>{page}</strong>
          </div>
          <div className="row tools">
            <button
              className="global-search"
              aria-label="Search incidents"
              onClick={() => setModal('Search incidents')}
            >
              <Search size={17} />
              <span>Search incidents…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              className="icon bell"
              aria-label="Notifications"
              onClick={() => setModal('Notifications')}
            >
              <Bell />
              {unread.length > 0 && <i />}
            </button>
            <button
              className="profile"
              aria-label="Account menu"
              onClick={() => setModal('Your account')}
            >
              <Avatar member={me} size={34} />
              <ChevronDown size={15} />
            </button>
          </div>
        </header>
        <main className="content">
          {offline && (
            <div className="error row spread">
              Updates paused. Check your connection.
              <button className="link" onClick={refresh}>
                Retry
              </button>
            </div>
          )}
          <Routes>
            <Route path="/" element={<Overview newIncident={newIncident} />} />
            <Route path="/incidents" element={<Incidents key="all" newIncident={newIncident} />} />
            <Route path="/mine" element={<Incidents key="mine" mine newIncident={newIncident} />} />
            <Route path="/incidents/:number" element={<Detail />} />
            <Route path="/services" element={<Services />} />
            <Route path="/team" element={<Team />} />
            <Route path="/activity" element={<ActivityLog />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      {modal === 'New incident' && <IncidentForm close={close} />}
      {modal && modal !== 'New incident' && (
        <Modal title={modal} close={close}>
          {modal === 'Your account' && (
            <div className="stack">
              <div className="row">
                <Avatar member={me} size={44} />
                <div>
                  <strong>{me.name}</strong>
                  <p>{workspace.expiresAt ? 'Demo account' : me.email}</p>
                </div>
              </div>
              <p>
                {me.role} at {workspace.name}
              </p>
              {workspace.expiresAt && (
                <p className="notice">
                  This temporary workspace expires in 24 hours. You lose access when you sign out.
                </p>
              )}
              <button className="secondary" onClick={logout}>
                <LogOut />
                Sign out
              </button>
            </div>
          )}
          {modal === 'Quick guide' && (
            <div className="guide stack">
              <h3>1. Set up your team</h3>
              <p>
                Admins can add services and create one-use links under Team. Demo workspaces include
                sample responders.
              </p>
              <h3>2. Declare an incident</h3>
              <p>
                Choose New incident. Set the affected service, an owner and a severity from SEV-1
                (critical) to SEV-4 (low).
              </p>
              <h3>3. Document recovery</h3>
              <p>
                Open an incident to post updates, change ownership and record the resolution. Reopen
                it if symptoms return.
              </p>
              <div className="row muted">
                <Radio size={16} />
                Visible pages refresh every 30 seconds.
              </div>
            </div>
          )}
          {modal === 'Search incidents' && (
            <>
              <input
                autoFocus
                aria-label="Search query"
                placeholder="Search by title, ID, service or owner"
                value={query}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && results[0]) {
                    navigate('/incidents/' + results[0].number)
                    close()
                  }
                }}
              />
              <div className="list">
                {results.map((i) => (
                  <Link key={i.number} to={'/incidents/' + i.number} onClick={close}>
                    <div>
                      <small>
                        {incidentKey(i)} · {catalog[i.service]?.name}
                      </small>
                      <strong>{i.title}</strong>
                    </div>
                    <Status value={i.status} />
                  </Link>
                ))}
              </div>
              {!results.length && <Empty title="No matching incidents" />}
            </>
          )}
          {modal === 'Notifications' && (
            <>
              {unread.length ? (
                <>
                  <button
                    className="link"
                    onClick={async () => {
                      try {
                        await api('/read', {})
                        await refresh()
                      } catch (e) {
                        close()
                        notify(e.message)
                      }
                    }}
                  >
                    <CheckCheck />
                    Mark all as read
                  </button>
                  <div className="list">
                    {unread.slice(0, 20).map((e, i) => (
                      <Link key={i} onClick={close} to={'/incidents/' + e.item.number}>
                        <div>
                          <strong>{e.item.title}</strong>
                          <small>
                            {people[e.actor]?.name} {e.action} · {ago(e.at)}
                          </small>
                        </div>
                        <ArrowUpRight size={17} />
                      </Link>
                    ))}
                  </div>
                </>
              ) : (
                <Empty title="You’re all caught up" icon={Bell} />
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
