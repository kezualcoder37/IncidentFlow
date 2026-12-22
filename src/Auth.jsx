import { useState } from 'react'
import { ArrowRight, Activity, CheckCircle2, Zap, Users, Play } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Brand, useSubmit } from './ui'
import { api } from './api'

export default function Auth({ refresh, demo }) {
  const { hash } = useLocation()
  const invite = new URLSearchParams(hash.slice(1)).get('invite')
  const [creating, setCreate] = useState(false)
  const create = creating || Boolean(invite)
  const { submit, error, busy } = useSubmit()
  const navigate = useNavigate()
  const login = (action, body) =>
    submit(async () => {
      await api('/auth/' + action, body)
      if (invite || action !== 'login') navigate('/', { replace: true })
      await refresh()
    })
  return (
    <main className="auth">
      <section className="intro">
        <Brand />
        <div className="pitch">
          <span className="eyebrow">
            <Activity size={16} /> INCIDENT RESPONSE
          </span>
          <h1>
            From first alert
            <br /> to <em>all clear.</em>
          </h1>
          <p>
            Track impact, coordinate responders, and keep every decision in one shared timeline.
          </p>
          <div className="story">
            <div>
              <span>
                <Zap />
              </span>
              <div>
                <strong>Checkout latency detected</strong>
                <small>Payments API · SEV-1</small>
              </div>
              <time>09:12</time>
            </div>
            <div>
              <span>
                <Users />
              </span>
              <div>
                <strong>Response team assigned</strong>
                <small>Mitigation in progress</small>
              </div>
              <time>09:16</time>
            </div>
            <div>
              <span>
                <CheckCircle2 />
              </span>
              <div>
                <strong>Service restored</strong>
                <small>All checks passing</small>
              </div>
              <time>09:32</time>
            </div>
          </div>
        </div>
      </section>
      <section className="authform">
        <div>
          <Brand />
          <h1>{invite ? 'Join your team' : create ? 'Create a workspace' : 'Welcome back'}</h1>
          <p>
            {invite
              ? 'Use your invitation to create a responder account.'
              : create
                ? 'Start tracking incidents with your team.'
                : 'Sign in to your IncidentFlow workspace.'}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              login(create ? 'register' : 'login', {
                ...Object.fromEntries(new FormData(e.target)),
                invitation: invite || undefined,
              })
            }}
          >
            {create && (
              <label>
                Full name
                <input
                  required
                  name="name"
                  maxLength={60}
                  autoComplete="name"
                  placeholder="Alex Morgan"
                />
              </label>
            )}
            {create && !invite && (
              <label>
                Workspace name
                <input required name="workspace" maxLength={60} placeholder="Orbit Labs" />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                required
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                required
                type="password"
                minLength={create ? 10 : 1}
                maxLength={128}
                autoComplete={create ? 'new-password' : 'current-password'}
                placeholder={create ? 'At least 10 characters' : 'Your password'}
              />
            </label>
            {error}
            <button className="primary" disabled={busy}>
              {busy
                ? 'Connecting…'
                : invite
                  ? 'Join workspace'
                  : create
                    ? 'Create workspace'
                    : 'Sign in'}
              <ArrowRight />
            </button>
          </form>
          {demo && !invite && (
            <>
              <div className="or">or</div>
              <button disabled={busy} className="secondary full" onClick={() => login('demo', {})}>
                <Play size={15} />
                Explore demo workspace
              </button>
              <small className="hint">Sample data · No signup · Expires in 24 hours</small>
            </>
          )}
          <div className="switch">
            {create ? 'Already have an account?' : 'New to IncidentFlow?'}{' '}
            <button
              className="link"
              onClick={() => {
                navigate('/', { replace: true })
                setCreate(!create)
              }}
            >
              {create ? 'Sign in' : 'Create a workspace'}
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
