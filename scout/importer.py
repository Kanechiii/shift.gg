"""Read completed GRID series from a separate local checkout."""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
import math
import json
from pathlib import Path

import zstandard as zstd

from .catalog import Catalog, Entry, data_path, require_period


@dataclass
class Review:
    source: str = "local"
    rounds: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def stream(path):
    with zstd.open(path, 'rt', encoding='utf-8') as lines:
        for line in lines:
            if line.strip():
                yield json.loads(line)


def timestamp(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp()


def status(snapshot: dict) -> str:
    """One team, one freeze-end observation. Incomplete negatives are inconclusive."""
    players = snapshot.get('players') or []
    ids = {p.get('id') for p in players}
    complete = len(players) == len(ids) == 5 and all(ids)
    for p in players:
        items = (p.get('inventory') or {}).get('items') or []
        if not items:
            complete = False
        for item in items:
            quantity = item.get('quantity')
            if not item.get('id') or type(quantity) is not int or quantity < 0:
                complete = False
            elif item['id'] == 'operator' and quantity > 0:
                return 'with'
    return 'without' if complete else 'unknown'


def points(events: list[dict], freeze: float = float('inf')) -> list[dict]:
    """One observation per ability. Preserve the first reliable location if any."""
    first = {}
    for e in sorted(events, key=lambda c: c['second']):
        if not 0 <= e['second'] < freeze:
            continue
        key = e['agent'], e['ability']
        if key in first and first[key]['point'] is not None:
            continue
        position = e.get('point') if e.get('quality') == 'ok' else None
        if key not in first or position is not None:
            first[key] = dict(agent=key[0], ability=key[1], point=position, second=e['second'])
    return list(first.values())


def matches_cast(record, gid, when):
    _, actor, ability, at = when
    return (record.get('game_id') == gid and record.get('player_id') == actor and
            record.get('ability') == ability and record.get('occurred_at') and
            timestamp(record['occurred_at']) == at)


def observation(record, gid, agent, when):
    _, _, ability, _ = when
    ok = matches_cast(record, gid, when)
    p = (record.get('interpolated') or {}).get('position') or {}
    ok = ok and all(type(p.get(k)) in (int, float) and math.isfinite(p[k]) for k in ('x', 'y'))
    return dict(agent=agent, ability=ability, quality=record.get('quality'),
                point=[p['x'] / 100, p['y'] / 100] if ok else None)


def _plants(team, absent=None):
    counts = [obj.get('completionCount') for obj in team.get('objectives') or []
              if obj.get('type') == 'plantBomb']
    if not counts:
        return absent
    if len(counts) == 1 and type(counts[0]) is int and counts[0] >= 0:
        return counts[0]
    return None


def team_results(teams, rounds, selected):
    """Use only final round observations that reconcile with both teams' final scores."""
    ids = {t['id'] for t in teams}
    results = [{t['id']: t for t in r['teams']} for r in rounds]
    if len(ids) != 2 or any(set(row) != ids or len(r['teams']) != 2 for row, r in zip(results, rounds)):
        return {}
    wins = all(all(type(t.get('won')) is bool for t in row.values())
               and sum(t['won'] for t in row.values()) == 1 for row in results)
    wins = wins and all(sum(row[t['id']]['won'] for row in results) == t['score'] for t in teams)
    observations = [row[selected['id']] for row in results]
    # A missing round objective can be zero only if all recorded plants account for the game total.
    counts = [_plants(t, 0) for t in observations]
    plants = (all(n in (0, 1) and (not n or t.get('side') == 'attacker')
                  for t, n in zip(observations, counts)) and sum(counts) == _plants(selected))
    return {r['id']: (t['won'] if wins else None,
                      bool(n) if plants and t.get('side') == 'attacker' else None)
            for r, t, n in zip(rounds, observations, counts)}


class Session:
    def __init__(self, entry: Entry, number: int, supplement):
        self.entry = entry
        self.number = number
        self.games = {gid: name for (n, gid), name in entry.games.items() if n == number}
        self.supplement = supplement
        self.active: tuple[str, str] | None = None
        self.valid = False
        self.finals = {}
        self.rolled = set()
        self.unfinished = set()
        self.times = defaultdict(dict)
        self.started = False
        self.event_ids = set()

    def add(self, e, at):
        self.started = True
        if not self.games:
            return
        if e.get('id'):
            if e['id'] in self.event_ids:
                raise ValueError('Duplicate event in session')
            self.event_ids.add(e['id'])
        kind = e['type']
        actor = (e.get('actor') or {}).get('id')
        target = (e.get('target') or {}).get('id')
        if kind == 'series-!started-game':
            self.rolled.add(target)
            self.finals.pop(target, None)
            self.unfinished.discard(target)
            if self.active and self.active[0] == target:
                self.active = None
            for key in list(self.times):
                if key[0] == target:
                    del self.times[key]
        if kind == 'series-started-game':
            self.rolled.discard(target)
        if kind == 'series-!ended-game':
            self.unfinished.add(target)
        if kind == 'series-ended-game':
            self.unfinished.discard(target)
        if kind == 'round-!ended-freezetime' and self.active is not None:
            active_game, active_round = self.active
            if active_round == actor:
                window = self.times[active_game, active_round]
                window.pop('freeze', None)
                window.pop('inventory', None)
                window.pop('loadouts', None)
        if kind in ('game-started-round', 'game-ended-round', 'game-!started-round', 'game-!ended-round'):
            key = actor, target
            if kind == 'game-!started-round':
                self.times.pop(key, None)
                self.active = None
            elif kind == 'game-!ended-round':
                self.times[key].pop('end', None)
            elif kind == 'game-started-round':
                self.times[key] = {'start': at, 'casts': []}
                self.active = key
            else:
                self.times[key]['end'] = at
        if self.active and kind in ('player-used-ability', 'player-!used-ability'):
            events = self.times[self.active]['casts']
            if kind == 'player-used-ability':
                events.append((e.get('id'), actor, target, at))
            else:
                for index in range(len(events) - 1, -1, -1):
                    if events[index][1:3] == (actor, target):
                        events.pop(index)
                        break
        state = e.get('seriesState')
        # Some feed markers carry the flag alone. Only a snapshot replaces previous games.
        if not e.get('includesFullState') or not state:
            return
        self.valid = state.get('valid') is True
        self.finals = {}
        for game in state.get('games', []):
            gid = game.get('id')
            if gid not in self.games:
                continue
            if game.get('finished') is True:
                self.finals[gid] = game
            elif (kind == 'round-ended-freezetime' and self.active == (gid, actor)
                  and game.get('started') and any(seg['id'] == actor and not seg.get('finished')
                                                  for seg in game.get('segments', []))):
                window = self.times[gid, actor]
                window['freeze'] = at
                for team in game['teams']:
                    observed = window.setdefault('inventory', {}).setdefault(team['id'], set())
                    observed.add(status(team))
                    value = team.get('loadoutValue')
                    loadouts = window.setdefault('loadouts', {}).setdefault(team['id'], set())
                    loadouts.add(value if type(value) is int and value >= 0 else None)

    def finish(self, review: Review):
        if not self.valid:
            review.warnings.append('Excluded invalid session')
            return
        entry, session = self.entry, self.number
        series = entry.series
        for gid, g in self.finals.items():
            expected_map = self.games[gid]
            if (gid in self.rolled or gid in self.unfinished
                    or expected_map != (g.get('map') or {}).get('name')
                    or entry.patch != (g.get('titleVersion') or {}).get('name')):
                continue
            rounds = [r for r in g['segments'] if r['type'] == 'round' and r.get('finished')]
            if (len({r['id'] for r in rounds}) != len(rounds)
                    or {r['sequenceNumber'] for r in rounds} != set(range(1, len(rounds) + 1))
                    or len(g['teams']) != 2 or len({t['id'] for t in g['teams']}) != 2
                    or any(type(t['score']) is not int or t['score'] < 0 for t in g['teams'])
                    or len(rounds) != sum(t['score'] for t in g['teams'])):
                review.warnings.append('Excluded game with inconsistent score')
                continue
            # Check surviving events only, after applying round and ability reversals.
            mapped = any(matches_cast(self.supplement.get((gid, cast[0]), {}), gid, cast)
                         for r in rounds for cast in self.times[gid, r['id']].get('casts', []))
            starts = [self.times[gid, r['id']].get('start') for r in rounds]
            started_at = (timestamp(g['startedAt']) if g.get('startedAt')
                          else min((v for v in starts if v is not None), default=None))
            day = (datetime.fromtimestamp(started_at, timezone.utc).date().isoformat()
                   if started_at is not None else 'Undated')
            for t in g['teams']:
                if t['id'] != entry.team_id:
                    continue
                tid = t['id']
                roster = {p['id']: (p.get('character') or {}).get('name', '') for p in t['players']}
                agents = list(roster.values())
                results = team_results(g['teams'], rounds, t)
                for r in rounds:
                    rid = r['id']
                    side = next((x.get('side') for x in r['teams'] if x['id'] == tid), None)
                    if rid not in results or {x.get('side') for x in r['teams']} != {'attacker', 'defender'}:
                        review.warnings.append('Round excluded due to inconsistent teams or sides')
                        continue
                    times = self.times[gid, rid]
                    valid = all(k in times for k in ('start', 'freeze', 'end')) and times['start'] <= times['freeze'] <= \
                            times['end']
                    issue = '' if valid else 'Missing round boundary'
                    if len(agents) != 5 or not all(agents):
                        issue = 'Uncertain roster'
                    observed = times.get('inventory', {}).get(tid, set())
                    stock = next(iter(observed)) if valid and len(observed) == 1 else 'unknown'
                    values = times.get('loadouts', {}).get(tid, set())
                    loadout = next(iter(values)) if valid and len(values) == 1 else None
                    won, planted = results[rid]
                    if not issue and not mapped:
                        issue = 'Missing ability supplement'
                    seen = []
                    if valid:
                        for cast in times['casts']:
                            event_id, actor, ability, at = cast
                            if not roster.get(actor) or not ability:
                                continue
                            obs = observation(self.supplement.get((gid, event_id), {}), gid, roster[actor], cast)
                            seen.append(dict(obs, second=at - times['start']))
                    casts = points(seen, times['freeze'] - times['start']) if valid else []
                    review.rounds.append(dict(
                        key=json.dumps(['val', series, session, gid, rid, tid], separators=(',', ':')),
                        match=series, game=gid, team=entry.team, teamId=tid,
                        date=day, startedAt=started_at, session=session,
                        patch=entry.patch, map=expected_map, number=r['sequenceNumber'], side=side,
                        won=won, planted=planted, loadout=loadout,
                        agents=list(filter(None, agents)), issue=issue, inventory=stock, casts=casts))


def _sessions(path, entry, supplement):
    session = Session(entry, 1, supplement)
    last = 0
    for envelope in stream(path):
        if str(envelope['seriesId']) != entry.series:
            raise ValueError('Series ID mismatch')
        at = timestamp(envelope['occurredAt'])
        events = envelope['events']
        if events and events[0]['type'] == 'grid-started-feed':
            last = 0
        sequence = envelope['sequenceNumber']
        if type(sequence) is not int or sequence <= last:
            raise ValueError('Unordered feed')
        last = sequence
        for e in events:
            if e['type'] == 'grid-started-feed' and session.started:
                yield session
                session = Session(entry, session.number + 1, supplement)
            session.add(e, at)
    yield session


def _load_selected(root: Path, entries: list[Entry]) -> Review:
    review = Review()
    for entry in entries:
        require_period()
        try:
            path = data_path(root, f'val/events_{entry.series}_grid.jsonl.zst')
            supplement = {}
            if entry.supplement:
                extra = data_path(root, f'val-ability-supplements/{entry.series}.jsonl.zst')
                if extra.exists():
                    games = {gid for _, gid in entry.games}
                    for row in stream(extra):
                        if (row.get('in_grid') is True and row.get('grid_event_id')
                                and row.get('game_id') in games):
                            key = row['game_id'], row['grid_event_id']
                            supplement[key] = {} if key in supplement else row
            first = len(review.rounds)
            found = False
            for session in _sessions(path, entry, supplement):
                if session.games:
                    found |= session.valid
                    session.finish(review)
        except (OSError, RuntimeError, ValueError, KeyError, TypeError, IndexError, AttributeError,
                OverflowError, zstd.ZstdError):
            raise ValueError('Selected files are missing or unreadable.') from None
        if not found:
            raise ValueError('No matching valid session in a selected series.')
        included = {(r['session'], r['game']) for r in review.rounds[first:]}
        if entry.games.keys() - included:
            review.warnings.append('Some indexed games had no eligible rounds and were omitted.')
    review.rounds.sort(key=lambda r: (r['startedAt'] is None, r['startedAt'], r['match'],
                                      r['session'], r['game'], r['number']))
    return review


def load(root: Path, series_ids=None, team_name='Cloud9 GC') -> Review:
    catalog = Catalog(root)
    if series_ids is None:
        if team_name != 'Cloud9 GC':
            raise ValueError('Choose indexed series for this team.')
        keys = catalog.reference_keys()
    else:
        keys = catalog.series_keys(series_ids, team_name)
    if len(keys) > 1:
        return catalog.select(keys)
    return _load_selected(catalog.root, catalog.resolve(keys))
