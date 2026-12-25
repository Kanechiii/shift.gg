import { eventsFor } from './encounters'
import { MapProfile, SkillGuide } from './FieldGuide'
import { kit } from './fictional'
import { zoneCounts } from './zones'
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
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
import { Fold } from './Fold'
import type { Summary, Filters, Match, Group, Evidence, State } from './analyze'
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
    <div className="bars">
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

// One cell per round, in order. A long history keeps the latest games in view until asked.
function RoundTape({ s, inspect }: { s: Summary; inspect: Props['inspect'] }) {
  const [all, setAll] = useState(false)
  const shown = 6
  const games = useMemo(() => {
    const rows = new Map<string, Evidence[]>()
    for (const e of s.rows) {
      const key = gameKey(e.round)
      if (!rows.has(key)) rows.set(key, [])
      rows.get(key)!.push(e)
    }
    return s.matches.map((match) => ({ match, rows: rows.get(gameKey(match)) ?? [] }))
  }, [s])
  if (!games.length) return null
  const list = all ? games : games.slice(-shown)
  const slots = Math.max(...games.map((g) => g.rows.length))
  const seen = new Set(s.rows.map((e) => e.state))
  return (
    <div className="tape" role="group" aria-label="Rounds by game" style={{ '--slots': slots } as CSSProperties}>
      {list.map(({ match: m, rows }) => (
        <button key={gameKey(m)} data-latest={(s.center && m === s.matches.at(-1)) || undefined}
          onClick={() => inspect(m)}>
          <b><span className="srOnly">Inspect </span>{date(m.date)}{m.suffix}</b>
          <span className="cells" aria-hidden="true">
            {rows.map((e) => <i key={e.round.key} data-state={e.state}>{e.round.number}</i>)}
          </span>
          <span className="tapeCount">
            {m.qualified ? <><strong>{s.center ? m.hits : m.qualified}</strong> of {s.center ? m.qualified : m.eligible}</> : '—'}
          </span>
          <span className="srOnly">{s.center ? 'casts inside the area' : 'rounds located'}. Match {m.match}</span>
        </button>
      ))}
      {games.length > shown && (
        <button className="allGames" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show the latest ' + shown : 'Show all ' + games.length + ' games'}
        </button>
      )}
      <div className="tapeKey" aria-hidden="true">
        {tapeKey.filter(([state]) => seen.has(state)).map(([state, label]) => (
          <span key={state}><i data-state={state} />{label}</span>
        ))}
      </div>
    </div>
  )
}
const tapeKey: [State, string][] = [
  ['Inside area', 'Inside 5 m'],
  ['Elsewhere', 'Outside'],
  ['Observed', 'Located'],
  ['No observed cast', 'No cast seen'],
  ['Unreliable position', 'No position'],
  ['Excluded', 'Excluded'],
]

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
  line,
  inspectPeriod,
  inspectZone,
  exception,
  pair,
  help,
  roster,
  children,
}: Props & {
  period: Period
  periods: Periods | null
  line: { title: string; detail: string }
  scope: Pick<Summary, 'rows' | 'matches' | 'points' | 'eligible' | 'hits'>
  exception?: { label: string; open: () => void }
  inspectZone: (label: string) => void
  inspectPeriod: (next: Period, state?: string, scroll?: boolean) => void
  pair?: () => void
  choose: (p: XY | null) => void
  help: () => void
  roster?: ReactNode
  children?: ReactNode
}) {
  const [showProfile, setShowProfile] = useState(false)
  const [faces, setFaces] = useState(false)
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
  // Number rounds only when one game is clearly the latest, or is the only one.
  const last = s.matches.at(-1)
  const numbered = last && (periods || s.matches.length === 1) ? gameKey(last) : undefined
  const review = (
    <button className={exception || pair ? 'matches openRows' : 'action'} onClick={() => inspectPeriod(period, 'All', true)}>
      <ScanSearch size={17} />
      Review rounds
    </button>
  )
  return (
    <>
    <section className="stage" aria-label="Utility finding">
      <div className="say">
        {f.agent && (
          <div className="leadFinding" role="status" aria-label="Main finding">
            <h2>{line.title}</h2>
            <p>{line.detail}</p>
          </div>
        )}
        <div className="reviewActions">
          {exception ? <button className="action exception" onClick={exception.open}>{exception.label}</button> : review}
          {pair && (
            <button
              type="button"
              className="matches"
              onClick={pair}
              title="Add one earlier repeat and one recent exception to your brief"
            >
              Pair examples
            </button>
          )}
        </div>
      </div>
      <RoundTape s={s} inspect={inspect} />
      <section className="mapCard">
        <div className="mapTop">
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
          numbered={numbered}
          faces={faces}
          showFaces={setFaces}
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
          {numbered && (
            <span className="mapKey">
              {period !== 'latest' && periods && <span><i />{periods.earlier.points.length} earlier casts</span>}
              {period !== 'earlier' && <span><i className="ring" />{periods ? 'Latest game' : 'Casts'}, by round</span>}
            </span>
          )}
        </div>
      </section>
    </section>
    {roster}
    <div className="workspace">
      <section className="insight">
        <Fold heading={<><Crosshair />{
          latest ? 'Latest game' : s.manual ? 'Manual selection' : s.center ? 'Earlier games' : 'Cast coverage'
        }</>}>
          <div className="metric" key={period}>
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
        <div className="insightBottom">
          <div className="coverage">
            <span>
              Cast coverage
              <button className="ghost" aria-label="How counts work" onClick={help}><CircleHelp size={16} /></button>
            </span>
            <b>
              {scope.eligible
                ? scope.points.length + ' of ' + scope.eligible + ' rounds'
                : 'No eligible rounds'}
            </b>
          </div>
          {exception && review}
        </div>
        </Fold>
      </section>
      {zones.length > 0 && (
        <section className="zoneList" aria-label="Casts by map area">
          <Fold heading={<><MapPin size={18} />By area</>}>
            <span className="zonePeriod">{periodLabels[period]}</span>
            {zones.map(([name, count]) => (
              <button key={name} onClick={() => inspectZone(name)}>
                {name}
                <span className="bar"><i style={{ width: 100 * count / scope.points.length + '%' }} /></span>
                <b>{count}</b>
              </button>
            ))}
          </Fold>
        </section>
      )}
      {children}
    </div>
    </>
  )
}
function AreaShare({ s, f, inspect }: Omit<Props, 'local'>) {
  const labels = { with: 'With Operator', without: 'Without Operator' }
  return (
    <div className="inventoryBreakdown shareKey" role="group" aria-label="Area share by inventory">
      <div>
        <strong>{title(f.map)} on {sideNames[f.side]}</strong>
        <span>
          {s.manual ? 'Inside manual area (Exploratory)' : 'Casts inside the area'}
        </span>
      </div>
      <div className="inventoryBars">
        {(['with', 'without'] as const).map((key) => {
          const { hits: n, qualified: total } = s.groups[key]
          return (
            <button
              key={key}
              disabled={!n}
              onClick={() => inspect(undefined, 'Inside area', key)}
            >
              <span>{labels[key]}</span>
              <b>{n} of {total}</b>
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
      {ok && <AreaShare s={s} f={f} inspect={inspect} />}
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
            faces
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
