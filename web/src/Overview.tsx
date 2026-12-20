import { ArrowUpRight, CalendarDays, ChartNoAxesCombined, Shield, Swords } from 'lucide-react'
import { gameKey } from './analyze'
import { title, date, pct, sideNames } from './Panels'
import type { Side } from './model'
import { count, type Overview } from './scouting'

export function TeamOverview({
  team,
  open,
}: {
  team: Overview
  open: (map: string, side: Side, game?: string) => void
}) {
  const { maps, games, results, plants, loadout, history } = team
  return (
    <>
      <section className="teamTotals card" aria-label="Team totals">
        <div>
          Games played<strong>{games}</strong>
          <small>
            {maps.length} {maps.length === 1 ? 'map' : 'maps'} · {results.total} rounds
          </small>
        </div>
        <div>
          Rounds won<strong>{pct(results.yes, results.known)}</strong>
          <small>
            {results.known ? results.yes + '/' + results.known + ' known' : 'No results'} ·{' '}
            {results.total - results.known} unknown
          </small>
        </div>
        <div>
          Plants on attack<strong>{pct(plants.yes, plants.known)}</strong>
          <small>
            {plants.known ? plants.yes + '/' + plants.known + ' known' : 'No results'} ·{' '}
            {plants.total - plants.known} unknown
          </small>
        </div>
        <div>
          Mean team loadout<strong>{loadout.mean?.toLocaleString('en-US') ?? '—'}</strong>
          <small>
            {loadout.known}/{results.total} rounds at buy end
          </small>
        </div>
      </section>
      <div className="teamGrid">
        <section className="card op">
          <div className="opIntro">
            <div>
              <h2>
                <ChartNoAxesCombined />
                Round wins by side
              </h2>
              <p>Choose a side to review its utility. Rates use known results only.</p>
            </div>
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
          {maps.map((m) => (
            <div className="gridrow" key={m.map}>
              <div>
                <b>{title(m.map)}</b>
                <small>
                  {m.games} {m.games === 1 ? 'game' : 'games'}
                </small>
              </div>
              {(['attacker', 'defender'] as const).map((side) => {
                const t = m[side]
                return (
                  <button
                    key={side}
                    disabled={!t.total}
                    onClick={() => open(m.map, side)}
                  >
                    <span>
                      <span className="srOnly">Review {title(m.map)} {sideNames[side].toLowerCase()} </span>
                      <b>{pct(t.yes, t.known)}</b> {t.known ? t.yes + '/' + t.known : ''}{' '}
                      <ArrowUpRight size={14} />
                    </span>
                    <span className="bar">
                      <i style={{ width: t.known ? pct(t.yes, t.known) : 0 }} />
                    </span>
                    <small>
                      {t.known && t.known < 10 ? 'Small sample · ' : ''}
                      {t.total - t.known} unknown
                    </small>
                  </button>
                )
              })}
            </div>
          ))}
        </section>
        <section className="card history">
          <h2>
            <CalendarDays />
            Game history
          </h2>
          <p>Choose a side to see its rounds in play order.</p>
          <div className="keyRow">
            <span>Won</span>
            <span>Lost</span>
            <span>Unknown</span>
          </div>
          {history.map((rows, i) => {
            const first = rows[0],
              wins = count(rows)
            return (
              <div className="historyGame" key={gameKey(first)}>
                <div>
                  <span>
                    {date(first.date)} · Game {i + 1}
                  </span>
                  <b>{title(first.map)}</b>
                  <strong>{wins.known ? wins.yes + '/' + wins.known + ' won' : 'Unknown'}</strong>
                </div>
                <div
                  className="strip"
                  role="img"
                  aria-label={rows
                    .map(
                      (r) => 'Round ' + r.number + ' ' + (r.won == null ? 'unknown' : r.won ? 'won' : 'lost'),
                    )
                    .join(', ')}
                >
                  {rows.map((r) => (
                    <i
                      key={r.key}
                      className={r.won == null ? '' : r.won ? 'win' : 'loss'}
                      title={
                        'R' +
                        r.number +
                        ' · ' +
                        sideNames[r.side] +
                        ' · ' +
                        (r.won == null ? 'Unknown' : r.won ? 'Won' : 'Lost')
                      }
                    />
                  ))}
                </div>
                <div className="historyLinks">
                  {(['attacker', 'defender'] as const).map((side) => {
                    const n = rows.filter((r) => r.side === side).length
                    return n > 0 && (
                      <button key={side} onClick={() => open(first.map, side, gameKey(first))}>
                        {sideNames[side]} <b>{n}</b>
                        <span className="srOnly">
                          {n === 1 ? 'round' : 'rounds'} · Game {i + 1} · {title(first.map)}
                        </span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </section>
      </div>
    </>
  )
}
