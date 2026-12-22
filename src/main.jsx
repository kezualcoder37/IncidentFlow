import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BrowserRouter, useNavigate } from 'react-router-dom'
import '@fontsource-variable/inter'
import { api } from './api'
import { Brand, Context } from './ui'
import Shell from './Shell'
import Auth from './Auth'
import './styles.css'

function App() {
  const [data, setData] = useState(undefined)
  const [demo, setDemo] = useState(false)
  const [offline, setOffline] = useState(false)
  const [toast, notify] = useState('')
  const sequence = useRef(0)
  const navigate = useNavigate()
  const refresh = useCallback(async () => {
    const order = ++sequence.current
    try {
      const state = await api('/workspace')
      if (order === sequence.current) {
        setData(state)
        setOffline(false)
      }
    } catch (e) {
      if (order !== sequence.current) return
      if (e.status === 401) {
        setData(null)
        setOffline(false)
        api('/health')
          .then((r) => setDemo(r.demo))
          .catch(() => setOffline(true))
      } else setOffline(true)
    }
  }, [])
  useEffect(() => {
    refresh()
    const timer = setInterval(() => {
      if (!document.hidden) refresh()
    }, 30000)
    return () => clearInterval(timer)
  }, [refresh])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => notify(''), 3200)
      return () => clearTimeout(t)
    }
  }, [toast])
  async function logout() {
    try {
      await api('/auth/logout', {})
      navigate('/')
      await refresh()
    } catch (e) {
      notify(e.message)
    }
  }
  if (!data && offline)
    return (
      <div className="loading">
        <Brand />
        Cannot reach the API.
        <button className="secondary" onClick={refresh}>
          Try again
        </button>
      </div>
    )
  if (data === undefined)
    return (
      <div className="loading">
        <Brand />
        Loading workspace…
      </div>
    )
  if (!data) return <Auth refresh={refresh} demo={demo} />
  const people = Object.fromEntries(data.members.map((m) => [m._id, m]))
  const catalog = Object.fromEntries(data.services.map((s) => [s._id, s]))
  const me = people[data.userId]
  const events = data.incidents
    .flatMap((item) => item.events.map((e) => ({ ...e, item })))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return (
    <Context.Provider
      value={{
        ...data,
        me,
        people,
        catalog,
        events,
        admin: me.role === 'Admin',
        logout,
        refresh,
        notify,
        offline,
      }}
    >
      <Shell key={data.userId} />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
