import { eventsFor } from './encounters'
import { MapProfile, SkillGuide } from './FieldGuide'
import { kit } from './fictional'
import { zoneCounts } from './zones'
import { useId, useState, type CSSProperties } from 'react'
import { profileFor, sprite, tint } from './Lineups'
import {
  BarChart3,
  ChevronDown,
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
// Reuse the formatters across evidence rows. No dates or review data are cached here.
const dayOptions = { month: 'short', day: 'numeric', timeZone: 'UTC' } as const
const shortDay = new Intl.DateTimeFormat('en-US', dayOptions)
const fullDay = new Intl.DateTimeFormat('en-US', { ...dayOptions, year: 'numeric' })
export function date(s: string, long = false) {
  if (s === 'Undated') return s
  const value = new Date(s + 'T00:00:00Z')
  if (Number.isNaN(value.getTime())) return 'Invalid Date'
  return (long ? fullDay : shortDay).format(value)
}
export const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + '%' : '—')
export const sideNames = { attacker: 'Attack', defender: 'Defense' }
type Props = {
  s: Summary
  f: Filters
  local: boolean
  looks?: Map<string, number>
  inspect: (m?: Match, state?: string, inv?: string) => void
}
export function ShareRing({ part, total }: { part: number; total: number }) {
  // Keep the actual proportion fixed through the entrance. Unknown is an empty track.
  const share = total ? 100 * part / total : 0
  return (
    <svg className="shareRing" viewBox="0 0 100 100" aria-hidden="true" fill="none" strokeWidth="11">
      <circle cx="50" cy="50" r="43" stroke="var(--sg-border-deco)" />
      {total > 0 && <circle className="shareArc" cx="50" cy="50" r="43" stroke="currentColor"
        transform="rotate(-90 50 50)" pathLength="100" strokeDasharray={share + ' 100'} />}
    </svg>
  )
}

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
    <div className="bars" data-columns={!inv && matches.length >= 2 && matches.length <= 5 &&
      matches.every((m) => !m.suffix && m.date !== 'Undated') || undefined}>
      {matches.map((m) => (
        <button key={gameKey(m)} onClick={() => inspect(m, 'All', inv)}>
          <span>
            <span className="srOnly">Inspect </span>
            {date(m.date)}
            {m.suffix}
          </span>
          <span className="bar">
            <i style={{ '--portion': (area ? (m.qualified ? m.hits / m.qualified : 0) : m.qualified / max) * 100 + '%' } as CSSProperties} />
          </span>
          <strong>{area ? (m.qualified ? m.hits + ' of ' + m.qualified : '—') : m.qualified}</strong>
          <span className="srOnly">Match {m.match}</span>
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
    return `Latest share unavailable. ${before} of ${prior} earlier casts were inside the region used to place the area.`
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
    ' of ' +
    last.qualified +
    ').'
  )
}
export function PeriodReport({ periods, manual }: { periods: Periods; manual: boolean }) {
  const { earlier, latest, change, range, small } = periods
  return (
    <table className="periodReport">
      <caption>
        {manual && 'Manual area (Exploratory), '}All selected games. Median time from round start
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
              {group.hits} of {group.points.length} <b>{Math.round(group.rate)}%</b>
              <span aria-hidden="true">
                <i style={{ width: group.rate + '%' }} />
              </span>
            </td>
            <td>
              {group.points.length} of {group.eligible}
            </td>
            <td>{group.median.toFixed(1)} s</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={4}>
            {!manual && 'Area change ' + changeLabel(change) + ', '}Earlier range {rangeLabel(range)}
            {small && ', Small sample'}
          </td>
        </tr>
      </tfoot>
    </table>
  )
}

function LatestCoverage({
  s,
  open,
}: {
  s: Summary
  open: (match: Match, state: 'No observed cast' | 'Unreliable position') => void
}) {
  const match = s.matches.at(-1)
  if (!match?.eligible || match.qualified === match.eligible) return null
  const id = gameKey(match)
  const rows = s.rows.filter((e) => gameKey(e.round) === id)
  const unlocated = rows.filter((e) => e.state === 'Unreliable position').length
  const unobserved = rows.filter((e) => e.state === 'No observed cast').length
  return (
    <div className="latestCoverage" role="group" aria-label="Latest game coverage">
      <span>
        {match.qualified} of {match.eligible} {match.eligible === 1 ? 'round' : 'rounds'} located
      </span>
      {unlocated > 0 && (
        <button type="button" onClick={() => open(match, 'Unreliable position')}>
          {unlocated} unreliable {unlocated === 1 ? 'position' : 'positions'}
        </button>
      )}
      {unobserved > 0 && (
        <button type="button" onClick={() => open(match, 'No observed cast')}>
          {unobserved} without an observed cast
        </button>
      )}
    </div>
  )
}

export function Utility({
  s,
  f,
  local,
  looks,
  inspect,
  choose,
  period,
  periods,
  scope,
  inspectPeriod,
  inspectZone,
  exception,
  pair,
  help,
}: Props & {
  period: Period
  periods: Periods | null
  scope: Pick<Summary, 'rows' | 'matches' | 'points' | 'eligible' | 'hits'>
  exception?: { label: string; open: () => void }
  inspectZone: (label: string) => void
  inspectPeriod: (next: Period, state?: string, scroll?: boolean) => void
  pair?: () => void
  choose: (p: XY | null) => void
  help: () => void
}) {
  const [showProfile, setShowProfile] = useState(false)
  const profileId = useId()
  const portrait = looks?.get(f.agent)
  const profile = !local ? profileFor(f) : portrait === undefined ? undefined : {
    agent: title(f.agent), player: '', ability: title(f.ability) || 'No recorded ability',
    team: scope.rows[0]?.round.team, backgroundPosition: sprite(portrait),
  }
  const count = (key: Period) => (key === 'all' ? s.points.length : (periods?.[key].points.length ?? 0))
  const casts = (n: number) => n + (n === 1 ? ' cast' : ' casts')
  const skill = local ? undefined : kit[f.agent]
  const zones = local ? [] : zoneCounts(f.map, scope.points)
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
            {local ? <><MapPin />{title(f.map)}</> : <MapProfile map={f.map} />}
          </h2>
          <span className="muted">
            {profile ? (
              <button
                className="profileTrigger"
                aria-label={(profile.player ? profile.player + ' as ' : '') + profile.agent + ' profile'}
                aria-expanded={showProfile}
                aria-controls={showProfile ? profileId : undefined}
                onClick={() => setShowProfile((visible) => !visible)}
              >
                <i className="agentPhoto" style={{ backgroundPosition: profile.backgroundPosition, filter: tint(portrait) }} />
                {profile.player && <span>{profile.player} as </span>}{profile.agent}
                <ChevronDown size={14} />
              </button>
            ) : 'Estimated cast origin'}
            <button className="ghost" aria-label="How locations work" onClick={help}>
              <CircleHelp size={15} />
            </button>
          </span>
        </div>
        {profile && showProfile && (
          <section className="duoProfile" key={profile.agent} id={profileId} aria-label={local ? 'Agent profile' : 'Player and agent'}>
            <div>
              {profile.player && <i className="playerPhoto" style={{ backgroundPosition: profile.backgroundPosition, filter: tint(portrait) }} />}
              <strong>{profile.player || sideNames[f.side]}</strong>
              {profile.team}
            </div>
            <div>
              <b>{periodLabels[period]}</b>
              <strong>{scope.eligible ? scope.points.length + ' of ' + scope.eligible : '—'}</strong>
              Rounds located
            </div>
            <div>
              <i className="agentPhoto" style={{ backgroundPosition: profile.backgroundPosition, filter: tint(portrait) }} />
              <strong>{profile.agent}</strong>
              {profile.ability}
            </div>
            {skill && <SkillGuide agent={profile.agent} ability={profile.ability} />}
          </section>
        )}
        {periods && (
          <div className="periodRail">
            <div className="periodOptions" data-period={period} role="group" aria-label="Game period">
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
                  {periodLabels[key]}{' '}
                  <b>{count(key)}</b>
                </button>
              ))}
            </div>
            <span role="status" aria-label="Game period summary" aria-live="polite" aria-atomic="true">
              {casts(scope.points.length)} across {scope.matches.length}{' '}
              {scope.matches.length === 1 ? 'game' : 'games'}
            </span>
          </div>
        )}
        <Plot
          key={JSON.stringify([f.focused?.game, f.team, f.map, f.side, f.matches, f.agent, f.ability, f.patch])}
          encounters={local ? undefined : eventsFor(scope.rows)}
          points={scope.points}
          all={s.points}
          map={f.map}
          agent={f.agent}
          portrait={portrait}
          local={local}
          center={s.center}
          choose={choose}
          manual={!!f.manual}
        />
        <div className="legend">
          {s.center && (
            <button onClick={() => inspectPeriod(period, 'Inside area', true)}>
              <i className="dot warm" />
              Within 5 m <b>{scope.hits}</b>
            </button>
          )}
          <button onClick={() => inspectPeriod(period, s.center ? 'Elsewhere' : 'Observed', true)}>
            <i className="dot cool" />
            {s.center ? 'Beyond 5 m' : 'Observed'} <b>{scope.points.length - scope.hits}</b>
          </button>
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
          <div className="metric" key={period}>
            <div className="ringValue">
              <ShareRing part={metric?.hits ?? 0} total={metric?.qualified ?? 0} />
              <strong>{metric ? pct(metric.hits, metric.qualified) : '—'}</strong>
            </div>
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
          {latest && (
            <LatestCoverage
              s={s}
              open={(match, state) =>
                periods ? inspectPeriod('latest', state, true) : inspect(match, state)
              }
            />
          )}
          {periods ? (
            <details className="periodCompare">
              <summary>Compare periods</summary>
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
                <details className="trendDetails">
                  <summary>Timing{!s.manual && ' and distance'}</summary>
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
                </details>
                {f.manual && <small>Manual area (Exploratory)</small>}
                {periods.small && (
                  <small>Small sample. Fewer than ten reliable casts in at least one game</small>
                )}
              </div>
            </details>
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
            <span>{s.center ? 'Within 5 m' : 'Casts'}</span>
          </div>
          <Breakdown matches={s.matches} inspect={inspect} area={!!s.center} />
        </div>
        {zones.length > 0 && (
          <div className="zoneList" role="group" aria-label="Casts by map area">
            <div className="subhead">
              <h3><MapPin size={17} />By area</h3>
              <span>{periodLabels[period]}</span>
            </div>
            {zones.map(([name, count]) => (
              <button key={name} onClick={() => inspectZone(name)}>
                {name}
                <span className="bar"><i style={{ width: 100 * count / scope.points.length + '%' }} /></span>
                <b>{count}</b>
              </button>
            ))}
          </div>
        )}
        <div className="insightBottom">
          {exception && <button className="exception" onClick={exception.open}>{exception.label}</button>}
          <div className="coverage">
            <span>Cast coverage</span>
            <b>
              {scope.eligible
                ? scope.points.length + ' of ' + scope.eligible + ' rounds'
                : 'No eligible rounds'}
            </b>
          </div>
          <div className="reviewActions">
            <button
              className={pair ? 'matches openRows' : 'action'}
              onClick={() => inspectPeriod(period, 'All', true)}
            >
              <ScanSearch size={17} />
              Review rounds
            </button>
            {pair && (
              <button
                type="button"
                className="action"
                onClick={pair}
                title="Add one earlier repeat and one recent exception to your brief"
              >
                Pair examples
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
function InventoryBreakdown({
  s,
  f,
  inspect,
  compare = false,
}: Omit<Props, 'local'> & { compare?: boolean }) {
  const keys = compare ? (['with', 'without'] as const) : (['with', 'without', 'unknown'] as const)
  const labels = { with: 'With Operator', without: 'Without Operator', unknown: 'Unknown' }
  return (
    <div
      className={compare ? 'inventoryBreakdown shareKey' : 'inventoryBreakdown'}
      role="group"
      aria-label={compare ? 'Area share by inventory' : 'Inventory at buy end'}
    >
      <div>
        <strong>{title(f.map)} on {sideNames[f.side]}</strong>
        <span>
          {compare
            ? s.manual ? 'Inside manual area (Exploratory)' : 'Casts inside the area'
            : `${s.rows.length} ${s.rows.length === 1 ? 'round' : 'rounds'} at buy end`}
        </span>
      </div>
      <div className="inventoryBars">
        {keys.map((key) => {
          const g = s.groups[key]
          const n = compare ? g.hits : g.total
          const total = compare ? g.qualified : s.rows.length
          return (
            <button
              key={key}
              disabled={!n}
              onClick={() => inspect(undefined, compare ? 'Inside area' : 'All', key)}
            >
              <span>{labels[key]}</span>
              <b>{n}{compare && ' of ' + total}</b>
              <span className="bar" aria-hidden="true">
                <i style={{ width: total ? pct(n, total) : 0 }} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Operator({
  s,
  f,
  inspect,
  jump,
}: Omit<Props, 'local'> & { jump: (map: string, side: Side) => void }) {
  const groups = s.maps.flatMap((m) => [m.attacker, m.defender])
  const known = groups.reduce((a, x) => a + x.known, 0),
    positive = groups.reduce((a, x) => a + x.with, 0),
    unknown = groups.reduce((a, x) => a + x.unknown, 0)
  return (
    <section className="card op">
      <InventoryBreakdown s={s} f={f} inspect={inspect} />
      <div className="opIntro">
        <div>
          <h2>
            <Crosshair />
            Possession by map
          </h2>
          <p>Select a side to compare utility.</p>
        </div>
        <span>
          <strong>{known ? positive + ' of ' + known : '—'}</strong> known rounds, {unknown} unknown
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
                disabled={!t.known && !t.unknown}
                aria-description={t.known ? 'Operator possession in rounds with known inventory.' : 'No known inventory.'}
                onClick={() => jump(m.map, side)}
              >
                <span>
                  <span className="srOnly">{title(m.map)} {sideNames[side].toLowerCase()} </span>
                  <b>{pct(t.with, t.known)}</b> {t.known ? t.with + ' of ' + t.known : ''}{' '}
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

export function Compare({ s, f, local, looks, inspect }: Props) {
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
          {!ok ? 'Insufficient coverage' : s.warning || 'Same area in both groups'}
        </span>
        {ok
          ? 'Compare location shares only. Possession can be recorded after the cast.'
          : 'Select a map, side and ability with qualifying casts in both groups.'}
        <button onClick={() => inspect(undefined, 'All', 'unknown')}>
          {s.groups.unknown.total} unknown
        </button>
      </div>
      {ok && <InventoryBreakdown s={s} f={f} inspect={inspect} compare />}
      <div className="pair">
        {(['with', 'without'] as const).map((inv) => {
          const g = s.groups[inv]
          return (
            <section className="card group" key={inv}>
              <div className="cardHead">
                <h2>{title(inv)} Operator</h2>
                <div className="shareValue">
                  {ok && <ShareRing part={g.hits} total={g.qualified} />}
                  <strong>{ok ? pct(g.hits, g.qualified) : '—'}</strong>
                </div>
              </div>
              <Plot
                key={JSON.stringify([f.focused?.game, f.team, f.map, f.side, f.matches, f.agent, f.ability])}
                points={s.points.filter((p) => p.round.inventory === inv)}
                all={s.points}
                map={f.map}
                agent={f.agent}
                portrait={looks?.get(f.agent)}
                local={local}
                center={s.center}
                manual={!!f.manual}
              />
              <div className="groupBody">
                <div className="sectionLine">
                  <button onClick={() => inspect(undefined, 'Inside area', inv)} disabled={!s.center}>
                    <i className="dot warm" />
                    Within 5 m <b>{s.center && g.qualified ? g.hits + ' of ' + g.qualified : '—'}</b>
                  </button>
                  <button onClick={() => inspect(undefined, 'All', inv)}>
                    Coverage <b>{g.eligible ? g.qualified + ' of ' + g.eligible : '—'}</b>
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
