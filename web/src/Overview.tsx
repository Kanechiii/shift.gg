import { useRef, useState } from 'react'
import { WinChart } from './WinChart'
import { Detail } from './Detail'
import { CalendarDays, ChartNoAxesCombined, Shield, Swords, Flag, Trophy, Wallet, Layers3, ChevronDown } from 'lucide-react'
import { gameKey } from './analyze'
import { title, date, pct, sideNames } from './Panels'
import type { Side } from './model'
import { count, type Overview } from './scouting'

const firstGames = 5

export function TeamOverview({
  team,
  open,
}: {
  team: Overview
  open: (map: string, side: Side, game?: string) => void
}) {
  const { maps, games, results, plants, loadout, history } = team
  const [all, showAll] = useState(false)
  const list = useRef<HTMLElement>(null)
  return (
    <>
      <div className="teamSummary">
        <section className="teamTotals" aria-label="Team totals">
          <Detail className="total" detail={
            <>
              <b>Games by map</b>
              {maps.map((m) => <span key={m.map}>{title(m.map)}<strong>{m.games}</strong></span>)}
            </>
          }>
            <span>Games played<Layers3 size={18} /></span>
            <strong>{games}</strong>
            <small>{maps.length} {maps.length === 1 ? 'map' : 'maps'} with {results.total} rounds</small>
          </Detail>
          <Detail className="total" detail={
            <>
              <b>Round results</b>
              <span>{results.yes} won</span>
              <span>{results.known - results.yes} lost</span>
              <span>{results.total - results.known} unknown</span>
            </>
          }>
            <span>Rounds won<Trophy size={18} /></span>
            <strong>{pct(results.yes, results.known)}</strong>
            <small>{results.known ? results.yes + ' of ' + results.known + ' known' : 'No results'}
              {results.total > results.known && ', ' + (results.total - results.known) + ' unknown'}
            </small>
          </Detail>
          <Detail className="total" detail={
            <>
              <b>{plants.total} attacking rounds</b>
              <span>{plants.yes} with a plant</span>
              <span>{plants.known - plants.yes} without a plant</span>
              <span>{plants.total - plants.known} unknown</span>
            </>
          }>
            <span>Plants on attack<Flag size={18} /></span>
            <strong>{pct(plants.yes, plants.known)}</strong>
            <small>{plants.known ? plants.yes + ' of ' + plants.known + ' known' : 'No results'}
              {plants.total > plants.known && ', ' + (plants.total - plants.known) + ' unknown'}
            </small>
          </Detail>
          <Detail className="total" detail={
            <>
              <b>Loadout at buy end</b>
              <span>Average team value including equipped items.</span>
              <span>Rounds without a value<strong>{results.total - loadout.known}</strong></span>
            </>
          }>
            <span>Mean team loadout<Wallet size={18} /></span>
            <strong>{loadout.mean?.toLocaleString('en-US') ?? '—'}</strong>
            <small>{loadout.known} of {results.total} rounds at buy end</small>
          </Detail>
        </section>
        <WinChart history={history} />
      </div>
      <div className="teamGrid">
        <section className="card op">
          <div className="opIntro">
            <div>
              <h2>
                <ChartNoAxesCombined />
                Round wins by side
              </h2>
              <p>Win rates use known results.</p>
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
                      <b>{pct(t.yes, t.known)}</b> {t.known ? t.yes + ' of ' + t.known : ''}{' '}
                    </span>
                    <span className="bar">
                      <i style={{ width: t.known ? pct(t.yes, t.known) : 0 }} />
                    </span>
                    <small className={t.known === t.total && t.known >= 10 ? 'srOnly' : undefined}>
                      {t.known && t.known < 10 ? 'Small sample, ' : ''}
                      {t.total - t.known} unknown
                    </small>
                  </button>
                )
              })}
            </div>
          ))}
        </section>
        <section className="card history" ref={list}>
          <h2>
            <CalendarDays />
            Game history
          </h2>
          <div className="keyRow">
            <span>Won</span>
            <span>Lost</span>
            <span>Unknown</span>
          </div>
          {(all ? history : history.slice(0, firstGames)).map((rows, i) => {
            const first = rows[0],
              wins = count(rows)
            return (
              <details className="historyGame" key={gameKey(first)} open={i === 0}>
                <summary>
                  <span>G{i + 1}</span>
                  <b>{title(first.map)}</b>
                  <span>{date(first.date)}</span>
                  <strong>{wins.known ? wins.yes + ' of ' + wins.known + ' won' : 'Unknown'}</strong>
                  <ChevronDown size={16} />
                </summary>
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
                        ', ' +
                        sideNames[r.side] +
                        ', ' +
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
                          {n === 1 ? 'round' : 'rounds'}, Game {i + 1}, {title(first.map)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </details>
            )
          })}
          {!all && history.length > firstGames && (
            <button className="more" onClick={() => {
              showAll(true)
              requestAnimationFrame(() =>
                list.current?.querySelectorAll<HTMLElement>('.historyGame > summary')[firstGames]?.focus())
            }}>
              Show all {history.length} games <ChevronDown size={15} />
            </button>
          )}
        </section>
      </div>
    </>
  )
}
