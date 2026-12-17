import {
  BarChart3,
  ArrowUpRight,
  CircleHelp,
  Crosshair,
  Flag,
  Info,
  MapPin,
  ScanSearch,
  Shield,
  Swords,
  TriangleAlert,
} from 'lucide-react'
import { gameKey } from './analyze'
import {
  distanceLabel,
  spreadLabel,
  changeLabel,
  rangeLabel,
  periodLabels,
  type Period,
  type Periods,
} from './periods'
import { Plot } from './Plot'
import type { Summary, Filters, Match, Group } from './analyze'
import type { Side, XY } from './model'
export const title = (s: string) => s.replace(/(^|[-_ ])\w/g, (m) => m.replace(/[-_]/, ' ').toUpperCase())
export const date = (s: string, long = false) =>
  s === 'Undated'
    ? s
    : new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: long ? 'numeric' : undefined,
        timeZone: 'UTC',
      })
export const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + '%' : '—')
export const sideNames = { attacker: 'Attack', defender: 'Defense' }
type Props = {
  s: Summary
  f: Filters
  local: boolean
  inspect: (m?: Match, state?: string, inv?: string) => void
}
const chartColor = (n: number) => (n === 0 ? '#778495' : 'var(--rn-data-focus)')
function Breakdown({
  matches,
  inspect,
  inv,
  area,
}: {
  matches: Match[]
  inspect: Props['inspect']
  inv?: string
  area: boolean
}) {
  const max = Math.max(1, ...matches.map((m) => m.qualified))
  return (
    <div className="bars">
      {matches.map((m) => (
        <button
          key={gameKey(m)}
          aria-label={'Inspect ' + date(m.date) + m.suffix + ' ' + m.match}
          onClick={() => inspect(m, 'All', inv)}
        >
          <span>
            {date(m.date)}
            {m.suffix}
          </span>
          <span className="bar">
            <i
              style={{
                background: chartColor(m.hits),
                width: area
                  ? pct(m.hits, m.qualified) === '—'
                    ? '0'
                    : pct(m.hits, m.qualified)
                  : pct(m.qualified, max),
              }}
            />
          </span>
          <strong>{area ? (m.qualified ? m.hits + '/' + m.qualified : '—') : m.qualified}</strong>
          <ArrowUpRight size={14} />
        </button>
      ))}
    </div>
  )
}
export function takeaway(s: Summary) {
  if (s.manual) return 'Manual area. Use the counts for exploration only.'
  const last = s.matches.at(-1)
  if (!last || !s.center)
    return 'Choose two games in a known order with reliable casts to check for a repeated area.'
  const before = s.hits - last.hits,
    prior = s.points.length - last.qualified
  if (!last.qualified)
    return `Latest share unavailable. ${before}/${prior} earlier casts were inside the region used to place the area.`
  if (!prior) return 'No earlier location is available.'
  const earlier = pct(before, prior)
  const latest = pct(last.hits, last.qualified)
  const direction = last.hits / last.qualified > before / prior ? 'rose' : 'fell'
  const trend =
    earlier === latest ? `rounded to ${latest} in both periods` : `${direction} from ${earlier} to ${latest}`
  return (
    (Math.min(prior, last.qualified) < 10 ? 'Small sample. ' : '') +
    'Area use ' +
    trend +
    ' (latest game ' +
    last.hits +
    '/' +
    last.qualified +
    ').'
  )
}
export function PeriodReport({ periods, manual }: { periods: Periods; manual: boolean }) {
  const { earlier, latest, change, range, small } = periods
  return (
    <table className="periodReport">
      <caption>
        {manual && 'Manual area · Exploratory · '}All selected games · Median time from round start
      </caption>
      <thead>
        <tr>
          <th scope="col">Period</th>
          <th scope="col">Inside</th>
          <th scope="col">Coverage</th>
          <th scope="col">Median</th>
        </tr>
      </thead>
      <tbody>
        {[earlier, latest].map((group, index) => (
          <tr key={index}>
            <th scope="row">{index === 0 ? 'Earlier' : 'Latest'}</th>
            <td>
              {group.hits}/{group.points.length} <b>{Math.round(group.rate)}%</b>
              <span aria-hidden="true">
                <i style={{ width: group.rate + '%' }} />
              </span>
            </td>
            <td>
              {group.points.length}/{group.eligible}
            </td>
            <td>{group.median.toFixed(1)} s</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4}>
            {!manual && 'Area change ' + changeLabel(change) + ' · '}Earlier range · {rangeLabel(range)}
            {small && ' · Small sample'}
          </td>
        </tr>
      </tfoot>
    </table>
  )
}

export function Utility({
  s,
  f,
  local,
  inspect,
  choose,
  period,
  periods,
  scope,
  inspectPeriod,
  pair,
  help,
}: Props & {
  period: Period
  periods: Periods | null
  scope: Pick<Summary, 'rows' | 'matches' | 'points' | 'eligible' | 'hits'>
  inspectPeriod: (next: Period, state?: string, scroll?: boolean) => void
  pair?: () => void
  choose: (p: XY | null) => void
  help: () => void
}) {
  const count = (key: Period) => (key === 'all' ? s.points.length : (periods?.[key].points.length ?? 0))
  const casts = (n: number) => n + (n === 1 ? ' cast' : ' casts')
  const latest = !!s.center && !s.manual && period !== 'earlier'
  const metric = latest
    ? s.heldOut
    : s.center
      ? { hits: scope.hits, qualified: scope.points.length }
      : { hits: s.points.length, qualified: s.eligible }
  return (
    <div className="workspace">
      <section className="card mapCard">
        <div className="cardHead">
          <h2>
            <MapPin />
            {title(f.map)}
          </h2>
          <span className="muted">
            Estimated cast origin
            <button className="ghost" aria-label="How locations work" onClick={help}>
              <CircleHelp size={15} />
            </button>
          </span>
        </div>
        {periods && (
          <div className="periodRail">
            <div className="periodOptions" role="group" aria-label="Game period">
              {(Object.keys(periodLabels) as Period[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-label={periodLabels[key] + ', ' + casts(count(key))}
                  aria-pressed={period === key}
                  onClick={() => {
                    if (period !== key) inspectPeriod(key)
                  }}
                >
                  {periodLabels[key]}
                  <b>{count(key)}</b>
                </button>
              ))}
            </div>
            <span role="status" aria-label="Game period summary" aria-live="polite" aria-atomic="true">
              {casts(scope.points.length)} · {scope.matches.length}{' '}
              {scope.matches.length === 1 ? 'game' : 'games'}
            </span>
          </div>
        )}
        <Plot
          key={JSON.stringify([f.map, f.side, f.matches, f.agent, f.ability, f.patch])}
          points={scope.points}
          all={s.points}
          map={f.map}
          local={local}
          center={s.center}
          choose={choose}
          manual={!!f.manual}
        />
        <div className="legend">
          {s.center && (
            <button onClick={() => inspectPeriod(period, 'Inside area', true)}>
              <i className="dot warm" />
              Inside area <b>{scope.hits}</b>
            </button>
          )}
          <button onClick={() => inspectPeriod(period, s.center ? 'Elsewhere' : 'Observed', true)}>
            <i className="dot cool" />
            {s.center ? 'Elsewhere' : 'Observed'} <b>{scope.points.length - scope.hits}</b>
          </button>
          <span className="keyHint">
            {s.center ? 'Select a point to move the area' : 'Select more games to compare'}
          </span>
        </div>
      </section>
      <section className="card insight">
        <div>
          <div className="cardHead">
            <h2>
              <Crosshair />
              {latest
                ? 'Latest game'
                : s.manual
                  ? 'Manual selection'
                  : s.center
                    ? 'Earlier games'
                    : 'Cast coverage'}
            </h2>
            <button className="ghost" aria-label="How counts work" onClick={help}>
              <CircleHelp size={17} />
            </button>
          </div>
          <div className="metric">
            <strong>{metric ? pct(metric.hits, metric.qualified) : '—'}</strong>
            <span>
              {metric ? (
                <>
                  <b>
                    {metric.hits} of {metric.qualified}
                  </b>
                  {s.center ? 'casts inside' : 'eligible rounds'}
                </>
              ) : (
                'No reliable origins'
              )}
            </span>
          </div>
          {periods ? (
            <div className="trend" role="group" aria-label="Earlier games vs latest game">
              <div>
                <span>Earlier → latest</span>
                <b>
                  {Math.round(periods.earlier.rate)}% → {Math.round(periods.latest.rate)}%{' '}
                  {!s.manual && <em title="Change in percentage points">{changeLabel(periods.change)}</em>}
                </b>
              </div>
              <div>
                <span>Earlier range</span>
                <b>{rangeLabel(periods.range)}</b>
              </div>
              <div>
                <span>Median cast time</span>
                <b>
                  {periods.earlier.median.toFixed(1)} s → {periods.latest.median.toFixed(1)} s
                </b>
              </div>
              <div>
                <span>Timing spread</span>
                <b>
                  {spreadLabel(periods.earlier.timeSpread)} → {spreadLabel(periods.latest.timeSpread)}
                </b>
              </div>
              {!s.manual && (
                <div>
                  <span>Median distance</span>
                  <b>{distanceLabel(periods)}</b>
                </div>
              )}
              {f.manual && <small>Manual area · Exploratory comparison</small>}
              {periods.small && (
                <small>Small sample · Fewer than ten reliable casts in at least one game</small>
              )}
            </div>
          ) : (
            <p className="takeaway">{takeaway(s)}</p>
          )}
        </div>
        <div className="matchChart">
          <div className="subhead">
            <h3>
              <BarChart3 size={17} />
              By game
            </h3>
            <span>{s.center ? 'Inside / casts' : 'Casts'}</span>
          </div>
          <Breakdown matches={s.matches} inspect={inspect} area={!!s.center} />
        </div>
        <div className="insightBottom">
          <div className="coverage">
            <span>Cast coverage</span>
            <b>
              {scope.eligible
                ? scope.points.length + ' / ' + scope.eligible + ' rounds'
                : 'No eligible rounds'}
            </b>
          </div>
          <div className="reviewActions">
            <button
              className={pair ? 'matches openRows' : 'action'}
              onClick={() => inspectPeriod(period, 'All', true)}
            >
              <ScanSearch size={17} />
              Review rounds {!pair && <ArrowUpRight size={16} />}
            </button>
            {pair && (
              <button
                type="button"
                className="action"
                onClick={pair}
                title="Add one earlier repeat and one recent exception to your brief"
              >
                Pair examples <ArrowUpRight size={16} />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
export function Operator({
  s,
  f,
  jump,
}: Pick<Props, 's' | 'f'> & { jump: (map: string, side: Side) => void }) {
  const groups = s.maps.flatMap((m) => [m.attacker, m.defender])
  const known = groups.reduce((a, x) => a + x.known, 0),
    positive = groups.reduce((a, x) => a + x.with, 0),
    unknown = groups.reduce((a, x) => a + x.unknown, 0)
  return (
    <section className="card op">
      <div className="opIntro">
        <div>
          <h2>
            <Crosshair />
            Possession by map
          </h2>
          <p>Inventory when buying ends. Select a cell to compare utility.</p>
        </div>
        <span>
          <strong>{known ? positive + '/' + known : '—'}</strong> known rounds · {unknown} unknown
        </span>
      </div>
      <div className="gridrow opHead">
        <b>Map</b>
        <b>
          <Swords size={15} />
          Attack
        </b>
        <b>
          <Shield size={15} />
          Defense
        </b>
      </div>
      {s.maps.map((m) => (
        <div key={m.map} className="gridrow">
          <strong>{title(m.map)}</strong>
          {(['attacker', 'defender'] as const).map((side) => {
            const t = m[side]
            return (
              <button
                key={side}
                className={f.map === m.map && f.side === side ? 'active' : ''}
                aria-label={title(m.map) + ' ' + sideNames[side].toLowerCase()}
                aria-description={
                  `${t.with} out of ${t.known} known rounds, ${t.unknown} unknown` +
                  (t.known > 0 && t.known < 10 ? '. Small sample' : '')
                }
                onClick={() => jump(m.map, side)}
              >
                <span>
                  <b>{pct(t.with, t.known)}</b> {t.known ? t.with + '/' + t.known : ''}{' '}
                  <ArrowUpRight size={14} />
                </span>
                <span className="bar">
                  <i style={{ width: t.known ? pct(t.with, t.known) : '0' }} />
                </span>
                <small>{t.unknown} unknown</small>
                {t.known > 0 && t.known < 10 && <small>Small sample</small>}
              </button>
            )
          })}
        </div>
      ))}
    </section>
  )
}
export function Compare({ s, f, local, inspect }: Props) {
  const ok = s.label !== 'Insufficient coverage'
  const flag = (g: Group) =>
    g.dominant && (
      <p className="flag">
        <Flag size={14} />
        {date(g.dominant.date)}
        {g.dominant.suffix} supplied {g.dominant.hits} of {g.hits} in-area casts.
      </p>
    )
  return (
    <>
      <div className="comparisonInfo">
        <span className={ok && !s.warning ? 'ok' : undefined}>
          {ok && !s.warning ? <Info aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
          {!ok ? 'Insufficient coverage' : s.warning || 'Same area · both groups'}
        </span>
        {ok
          ? 'Compare location shares only. Possession can be recorded after the cast.'
          : 'Select a map, side and ability with qualifying casts in both groups.'}
        <button onClick={() => inspect(undefined, 'All', 'unknown')}>
          {s.groups.unknown.total} unknown <ArrowUpRight size={14} />
        </button>
      </div>
      <div className="pair">
        {(['with', 'without'] as const).map((inv) => {
          const g = s.groups[inv]
          return (
            <section className="card group" key={inv}>
              <div className="cardHead">
                <h2>{title(inv)} Operator</h2>
                <strong>{ok ? pct(g.hits, g.qualified) : '—'}</strong>
              </div>
              <Plot
                points={s.points.filter((p) => p.round.inventory === inv)}
                all={s.points}
                map={f.map}
                local={local}
                center={s.center}
                manual={!!f.manual}
              />
              <div className="groupBody">
                <div className="sectionLine">
                  <button onClick={() => inspect(undefined, 'Inside area', inv)} disabled={!s.center}>
                    <i className="dot warm" />
                    Inside area <b>{s.center && g.qualified ? g.hits + '/' + g.qualified : '—'}</b>
                  </button>
                  <button onClick={() => inspect(undefined, 'All', inv)}>
                    Coverage <b>{g.eligible ? g.qualified + '/' + g.eligible : '—'}</b>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
                <Breakdown matches={g.matches} inspect={inspect} inv={inv} area={!!s.center} />
                {flag(g)}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
