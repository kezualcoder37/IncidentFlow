import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays,
  Plus,
  ArrowRight,
  TriangleAlert,
  CheckCircle2,
  Timer,
  Layers,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts'
import { useWorkspace, Select, duration, Empty } from './ui'
import { IncidentList } from './Incidents'
import { active, levels } from '../shared/workflow'

const colors = ['#ed5264', '#f6a039', '#7562f1', '#36b4c6']
const day = 86400000
function summarize(incidents, days) {
  const midnight = new Date().setUTCHours(0, 0, 0, 0)
  const series = Array.from({ length: days }, (_, i) => {
    const start = midnight - (days - i - 1) * day
    const end = start + day
    const inside = (t) => Date.parse(t) >= start && Date.parse(t) < end
    const done = incidents.filter((i) => inside(i.resolvedAt))
    return {
      date: new Date(start).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      Reported: incidents.filter((i) => inside(i.createdAt)).length,
      Active: incidents.filter(
        (i) => Date.parse(i.createdAt) < end && (!i.resolvedAt || Date.parse(i.resolvedAt) >= end),
      ).length,
      Resolved: done.length,
      duration: done.reduce(
        (total, i) => total + Date.parse(i.resolvedAt) - Date.parse(i.createdAt),
        0,
      ),
    }
  })
  const sum = (k) => series.reduce((total, d) => total + d[k], 0)
  return {
    series,
    total: sum('Reported'),
    done: sum('Resolved'),
    average: sum('Resolved') ? sum('duration') / sum('Resolved') : null,
  }
}

function Metric({ title, icon: Icon, color, value, series, field }) {
  const data = series.map((d) => ({
    v: field === 'duration' ? d.duration / (d.Resolved || 1) : d[field],
  }))
  return (
    <article className="card metric" style={{ '--accent': color }}>
      <div className="row">
        <span className="metric-icon">
          <Icon size={18} />
        </span>
        {title}
      </div>
      <div className="row spread">
        <strong>{value}</strong>
        <div className="spark" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 4, bottom: 1, left: 2, right: 2 }}
              accessibilityLayer={false}
            >
              <defs>
                <linearGradient id={field} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <Area
                dataKey="v"
                type="monotone"
                strokeWidth={2.1}
                stroke={color}
                fill={'url(#' + field + ')'}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </article>
  )
}

function Distribution({ items }) {
  let position = 0
  const slices = levels.map((name, i) => {
    const count = items.filter((x) => x.severity === i + 1).length
    const pct = (100 * count) / (items.length || 1)
    const slice = { name, count, pct, start: position, color: colors[i] }
    position += pct
    return slice
  })
  return (
    <section className="card distribution">
      <h2>Active by severity</h2>
      <div className="breakdown">
        <div className="donut">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r="49"
              stroke={items.length ? 'transparent' : '#eceef5'}
              strokeWidth="16"
              fill="none"
            />
            {slices
              .filter((s) => s.count)
              .map((s) => (
                <circle
                  key={s.name}
                  cx="60"
                  cy="60"
                  r="49"
                  fill="none"
                  pathLength="100"
                  stroke={s.color}
                  strokeWidth="16"
                  strokeDasharray={Math.max(s.pct * 0.8, s.pct - (s.pct === 100 ? 0 : 1)) + ' 100'}
                  strokeDashoffset={-s.start}
                  transform="rotate(-90 60 60)"
                />
              ))}
          </svg>
          <div>
            <strong>{items.length}</strong>Active
          </div>
        </div>
        <div className="legend">
          {slices.map((s, i) => (
            <Link key={s.name} to={'/incidents?view=Active&severity=' + (i + 1)}>
              <i style={{ background: s.color }} />
              {s.name}
              <b>{s.count}</b>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Overview({ newIncident }) {
  const { incidents, offline } = useWorkspace()
  const [days, setDays] = useState(7)
  const open = incidents.filter(active)
  const { series, total, done, average } = summarize(incidents, days)
  const latest = incidents.filter((i) => !i.archived).slice(0, 6)
  return (
    <>
      <div className="pagehead">
        <div className="row">
          <h1>Overview</h1>
          {!offline && (
            <span className="live" title="Updates every 30 seconds">
              <i />
              Live
            </span>
          )}
        </div>
        <div className="row actions">
          <Select
            icon={CalendarDays}
            label="Reporting period"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </Select>
          <button className="primary" onClick={newIncident}>
            <Plus />
            New incident
          </button>
        </div>
      </div>
      <div className="metrics">
        <Metric
          title="Total incidents"
          value={total}
          color="#7052ef"
          icon={Layers}
          series={series}
          field="Reported"
        />
        <Metric
          title="Active now"
          value={open.length}
          color="#eb5369"
          icon={TriangleAlert}
          series={series}
          field="Active"
        />
        <Metric
          title="Resolved"
          value={done}
          color="#0aa87a"
          icon={CheckCircle2}
          series={series}
          field="Resolved"
        />
        <Metric
          title="Avg. resolution"
          value={duration(average)}
          color="#3985ec"
          icon={Timer}
          series={series}
          field="duration"
        />
      </div>
      <div className="graphs">
        <section className="card volume">
          <div className="row spread">
            <h2>Incident volume</h2>
            <div className="chartkey">
              <i />
              Reported
              <i />
              Resolved
            </div>
          </div>
          {total || done ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 10, right: 24, bottom: 4, left: 2 }}>
                  <defs>
                    {['#7457f2', '#12b28a'].map((color, i) => (
                      <linearGradient key={i} id={'area' + i} x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={i ? 0.1 : 0.22} />
                        <stop offset="100%" stopColor={color} stopOpacity={0.01} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e7e9f1" />
                  <XAxis
                    dataKey="date"
                    fontSize={11}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={12}
                    minTickGap={16}
                    stroke="#7a8399"
                  />
                  <YAxis
                    width={27}
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    stroke="#7a8399"
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      fontSize: '12px',
                      border: '1px solid #e3e6ed',
                    }}
                  />
                  {['Reported', 'Resolved'].map((key, i) => (
                    <Area
                      key={key}
                      type="monotone"
                      dataKey={key}
                      fill={'url(#area' + i + ')'}
                      stroke={i ? '#12b28a' : '#7153ee'}
                      strokeWidth={2.6}
                      isAnimationActive={false}
                      dot={days === 7 ? { r: 3, strokeWidth: 2, fill: 'white' } : false}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title="No activity in this period" />
          )}
        </section>
        <Distribution items={open} />
      </div>
      <section className="card tablecard">
        <div className="row spread cardheading">
          <h2>Recent incidents</h2>
          <Link to="/incidents" className="link">
            View all <ArrowRight />
          </Link>
        </div>
        <IncidentList items={latest} />
      </section>
    </>
  )
}
