"""Read completed GRID series from a separate local checkout."""
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import StrEnum
import json
from pathlib import Path
import re

import zstandard as zstd

from .catalog import Catalog, Entry, data_path, require_period
from .floor import MAX_SAFE_INTEGER, Floor, Tracks, merge, metres


class Diagnostic(StrEnum):
    INVALID = 'Excluded invalid session'
    SCORE = 'Excluded game with inconsistent score or rounds'
    TEAMS = 'Round excluded due to inconsistent teams or sides'
    OMITTED = 'Some indexed games had no eligible rounds and were omitted.'
    CLOCK = 'Some games lack a reliable start time.'
    RESULTS = 'Some round results are missing or disagree with the final score.'
    BUY = 'Some buy-end observations are incomplete or conflicting.'
    SHOTS = 'Some eliminations lack a reliable weapon or position.'
    ORIGIN = 'Some cast origins lack a reliable match or position.'


MAX_LINE_BYTES = 1024 * 1024
# Full series snapshots can span multiple MiB. Only indexed event feeds
# get the larger budget, and the object must start within the first MiB.
MAX_ENVELOPE_BYTES = 16 * MAX_LINE_BYTES
OBJECT_START = re.compile(rb'[ \t\r]*\{')
# A few compressed bytes can expand to a full 128 KiB run-length block.
# Keep individual decoder calls small so the line check runs during expansion.
COMPRESSED_CHUNK_BYTES = 32
BOUNDARY = 'Missing round boundary'
ROSTER = 'Uncertain roster'
SUPPLEMENT = 'Missing ability supplement'
ISSUES = {'', BOUNDARY, ROSTER, f'{BOUNDARY} · {ROSTER}', SUPPLEMENT}


@dataclass
class Review:
    source: str = "local"
    rounds: list[dict] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    # Aligned with rounds by series, session, game and round number. Keep team totals separate.
    opponents: list[dict] = field(default_factory=list)

    # Where anyone stood on each map, without players or times. Used only to draw an outline.
    floors: list[Floor] = field(default_factory=list)

    def warn(self, diagnostic: Diagnostic):
        message = str(diagnostic)
        if message not in self.warnings:
            self.warnings.append(message)


def iter_blocks(path):
    """Check frame endings explicitly. A text reader can silently accept a truncated tail."""
    decoder = None
    with path.open('rb') as source:
        while chunk := source.read(COMPRESSED_CHUNK_BYTES):
            require_period()
            while chunk:
                if decoder is None or decoder.eof:
                    decoder = zstd.ZstdDecompressor().decompressobj()
                yield decoder.decompress(chunk)
                chunk = decoder.unused_data
    if decoder is None or not decoder.eof:
        raise ValueError('Incomplete compressed stream.')


def _parse_line(pending: bytearray):
    # Release the bytes before allocating the object graph, including at EOF.
    text = pending.decode('utf-8')
    pending.clear()
    return json.loads(text)


def stream(path, *, event_feed=False):
    limit = MAX_ENVELOPE_BYTES if event_feed else MAX_LINE_BYTES
    pending = bytearray()
    for block in iter_blocks(path):
        start = 0
        while start < len(block):
            newline = block.find(b'\n', start)
            end = len(block) if newline < 0 else newline
            size = len(pending) + (end - start)
            if size > limit:
                raise ValueError('Compressed input line exceeds the size limit.')
            crossing = len(pending) <= MAX_LINE_BYTES < size
            pending.extend(block[start:end])
            if crossing and not OBJECT_START.match(pending, 0, MAX_LINE_BYTES):
                raise ValueError('Compressed input line exceeds the size limit.')
            if newline < 0:
                break
            if pending and not pending.isspace():
                yield _parse_line(pending)
            else:
                pending.clear()
            start = end + 1
    if pending and not pending.isspace():
        yield _parse_line(pending)


def timestamp(value: object) -> float:
    if not isinstance(value, str):
        raise ValueError('Invalid timestamp.')
    moment = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if moment.tzinfo is None:
        raise ValueError('Missing timestamp offset.')
    return moment.timestamp()


def game_clock(game, starts: list[float | None]) -> tuple[float | None, str]:
    try:
        at = (timestamp(game['startedAt']) if game.get('startedAt') is not None
              else min((v for v in starts if v is not None), default=None))
        if at is not None:
            return at, datetime.fromtimestamp(at, timezone.utc).date().isoformat()
    except (ValueError, OSError, OverflowError):
        pass
    return None, 'Undated'


def _holds(player: dict) -> bool | None:
    """Whether one inventory has the Operator. Unreadable or conflicting items are inconclusive."""
    inventory = player.get('inventory')
    items = inventory.get('items') if isinstance(inventory, dict) else None
    if not isinstance(items, list) or not items:
        return None
    complete = True
    operator = set()
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get('id'), str) or not item['id']:
            complete = False
            continue
        quantity = item.get('quantity')
        held = quantity > 0 if type(quantity) is int and quantity >= 0 else None
        complete &= held is not None
        if item['id'] == 'operator':
            operator.add(held)
    if operator == {True}:
        return True
    return False if complete and len(operator) < 2 else None


def carriers(snapshot: dict) -> frozenset[str] | None:
    """Every holder on one team. One readable holder does not say who else has one."""
    players = snapshot.get('players')
    if not isinstance(players, list) or len(players) != 5:
        return None
    held = {}
    for p in players:
        if not isinstance(p, dict) or not isinstance(p.get('id'), str) or not p['id'] or p['id'] in held:
            return None
        held[p['id']] = _holds(p)
    return None if None in held.values() else frozenset(pid for pid, has in held.items() if has)


def status(snapshot: dict) -> str:
    """One team, one freeze-end observation. Incomplete negatives are inconclusive."""
    players = snapshot.get('players')
    if not isinstance(players, list):
        return 'unknown'
    ids = Counter(p['id'] for p in players if isinstance(p, dict)
                  and isinstance(p.get('id'), str) and p['id'])
    complete = len(players) == len(ids) == 5
    for p in players:
        if not isinstance(p, dict) or not isinstance(p.get('id'), str) or ids[p['id']] != 1:
            continue
        held = _holds(p)
        if held:
            return 'with'
        complete &= held is not None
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


@dataclass(slots=True)
class Origin:
    player: str
    ability: str
    at: float
    point: list[float] | None


def _origin(row):
    """Keep the join even when its spatial estimate is unreliable."""
    if not isinstance(row.get('player_id'), str) or not isinstance(row.get('ability'), str):
        return None
    try:
        at = timestamp(row.get('occurred_at'))
    except (ValueError, OSError, OverflowError):
        return None
    estimate = row.get('interpolated')
    p = estimate.get('position') if isinstance(estimate, dict) else None
    point = metres(p) if row.get('quality') == 'ok' else None
    return Origin(row['player_id'], row['ability'], at, point)


def _joined(supplement, gid, cast) -> Origin | None:
    event_id, actor, ability, at = cast
    origin = supplement.get((gid, event_id, at))
    if origin and (origin.player, origin.ability) == (actor, ability):
        return origin
    return None


@dataclass(slots=True)
class Kill:
    shooter: str | None
    victim: str | None
    at: float
    operator: bool | None
    point: list[float] | None
    victim_point: list[float] | None


def _position(entity) -> list[float] | None:
    state = entity.get('state')
    game = state.get('game') if isinstance(state, dict) else None
    return metres(game.get('position')) if isinstance(game, dict) else None


def _kill(actor, target, at) -> Kill:
    """Read the weapon from this event's own change. Holding an Operator never proves a shot."""
    delta = actor.get('stateDelta')
    weapons = set()
    for scope in delta.values() if isinstance(delta, dict) else ():
        counts = scope.get('weaponKills') if isinstance(scope, dict) else None
        if isinstance(counts, dict):
            # More than one weapon in a single elimination is inconclusive.
            weapons.add(next(iter(counts)) if len(counts) == 1 else None)
    known = len(weapons) == 1 and None not in weapons
    return Kill(actor.get('id'), target.get('id'), at, weapons == {'operator'} if known else None,
                _position(actor), _position(target))


def _operator_kills(kills, roster, start, end) -> list[dict] | None:
    """One team's proven Operator eliminations. None when no weapon could be read."""
    kills = [k for k in kills if k.shooter in roster and k.victim not in roster and start <= k.at <= end]
    if kills and all(k.operator is None for k in kills):
        return None
    return [dict(agent=roster[k.shooter], point=k.point, second=k.at - start) for k in kills if k.operator]


def _holder_agents(observed: set[frozenset[str] | None], roster: dict[str, str]) -> list[str] | None:
    """Agents for a single, complete observation. Conflicting snapshots stay unknown."""
    if len(observed) != 1:
        return None
    agents = []
    for held in observed:
        if held is None:
            return None
        for pid in held:
            if pid not in roster:
                return None
            agents.append(roster[pid])
    return sorted(agents)


def _plants(team, absent: int | None = None) -> int | None:
    objectives = team.get('objectives', [])
    if not isinstance(objectives, list) or any(not isinstance(obj, dict) or not isinstance(obj.get('type'), str)
                                               or not obj['type'] for obj in objectives):
        return None
    counts = [obj.get('completionCount') for obj in objectives if obj['type'] == 'plantBomb']
    if not counts:
        return absent
    if len(counts) == 1 and type(counts[0]) is int and counts[0] >= 0:
        return counts[0]
    return None


def _team_pair(teams, expected):
    return (isinstance(teams, list) and len(teams) == 2
            and all(isinstance(t, dict) and isinstance(t.get('id'), str) for t in teams)
            and {t['id'] for t in teams} == expected)


def _live_round(segments, rid):
    if not isinstance(segments, list):
        return False
    matches = [s for s in segments if isinstance(s, dict) and s.get('id') == rid and s.get('type') == 'round']
    return len(matches) == 1 and matches[0].get('finished') is False


def _actors(team):
    # Even a partial roster can expose an ambiguous actor shared by both teams.
    players = team.get('players')
    if not isinstance(players, list):
        return set()
    return {p['id'] for p in players if isinstance(p, dict) and isinstance(p.get('id'), str) and p['id'].strip()}


def _freeze_ground(team):
    """Collect a complete lineup's squares without linking a player to a location."""
    actors = _actors(team)
    ground = Tracks()
    if len(actors) == 5 and len(team['players']) == 5:
        for player in team['players']:
            if player.get('alive', True) is True:
                ground.add(metres(player.get('position')))
    return actors, ground


def _round_ground(tracks, times, tid, roster, opponent):
    actors, ground = times['ground'][tid]
    if actors == roster.keys():
        tracks.include(ground)
    for kill in times['kills']:
        if (kill.shooter in roster and kill.victim in opponent
                and times['freeze'] <= kill.at <= times['end']):
            tracks.add(kill.point)
            tracks.add(kill.victim_point)


def _roster(team):
    players = team.get('players')
    if not isinstance(players, list) or len(players) != 5:
        return {}
    roster = {}
    for player in players:
        if not isinstance(player, dict):
            return {}
        pid, character = player.get('id'), player.get('character')
        name = character.get('name') if isinstance(character, dict) else None
        if not isinstance(pid, str) or not pid or pid in roster or not isinstance(name, str) or not name:
            return {}
        if not pid.strip() or not name.strip() or any(name.strip().casefold() == n.strip().casefold()
                                                      for n in roster.values()):
            return {}
        roster[pid] = name
    return roster


def _completed_rounds(game, expected, review):
    teams = game.get('teams')
    if not _team_pair(teams, expected):
        review.warn(Diagnostic.TEAMS)
        return []
    segments = game.get('segments')
    if not isinstance(segments, list) or any(not isinstance(r, dict) or not r.get('type') for r in segments):
        review.warn(Diagnostic.SCORE)
        return []
    rounds = [r for r in segments if r['type'] == 'round' and r.get('finished') is True]
    if (any(not isinstance(r.get('id'), str) or not r['id']
            or type(r.get('sequenceNumber')) is not int for r in rounds)
            or len({r['id'] for r in rounds}) != len(rounds)
            or {r['sequenceNumber'] for r in rounds} != set(range(1, len(rounds) + 1))
            or any(type(t.get('score')) is not int or t['score'] < 0 for t in teams)
            or len(rounds) != sum(t['score'] for t in teams)):
        review.warn(Diagnostic.SCORE)
        return []
    if any(not _team_pair(r.get('teams'), expected) for r in rounds):
        review.warn(Diagnostic.TEAMS)
        return []
    return rounds


def team_results(teams, rounds, selected):
    """Use only final round observations that reconcile with both teams' final scores."""
    results = [{t['id']: t for t in r['teams']} for r in rounds]
    wins = all(all(type(t.get('won')) is bool for t in row.values())
               and sum(t['won'] for t in row.values()) == 1 for row in results)
    wins = wins and all(sum(row[t['id']]['won'] for row in results) == t['score'] for t in teams)
    observations = [row[selected['id']] for row in results]
    # A missing round objective can be zero only if all recorded plants account for the game total.
    counts = [_plants(t, 0) for t in observations]
    plants = (all(n in (0, 1) and (not n or t.get('side') == 'attacker')
                  for t, n in zip(observations, counts)) and counts.count(1) == _plants(selected))
    return {r['id']: (t['won'] if wins else None,
                      bool(n) if plants and t.get('side') == 'attacker' else None)
            for r, t, n in zip(rounds, observations, counts)}


class Session:
    def __init__(self, entry: Entry, number: int, supplement):
        self.entry = entry
        self.number = number
        self.games = {gid: name for (n, gid), name in entry.games.items() if n == number}
        self.supplement = supplement
        # An incomplete event can omit either ID. It must still end the previous active window.
        self.active: tuple[str | None, str | None] | None = None
        self.valid = False
        self.finals = {}
        self.rolled = set()
        self.unfinished = set()
        self.times = defaultdict(dict)
        self.started = False
        self.event_ids = set()

    def team_ids(self, gid):
        return {self.entry.team_id, self.entry.opponents[self.number, gid]}

    def _matches_index(self, gid, game):
        return (self.games[gid] == (game.get('map') or {}).get('name')
                and self.entry.patch == (game.get('titleVersion') or {}).get('name'))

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
                window.pop('holders', None)
                window.pop('ground', None)
        if kind in ('game-started-round', 'game-ended-round', 'game-!started-round', 'game-!ended-round'):
            key = actor, target
            if kind == 'game-!started-round':
                self.times[key] = {'start_reversed': True}
                if key == self.active:
                    self.active = None
            elif kind == 'game-!ended-round':
                self.times[key].pop('end', None)
                self.times[key]['end_reversed'] = True
            elif kind == 'game-started-round':
                self.times[key] = {'start': at, 'casts': [], 'kills': []}
                self.active = key
            else:
                self.times[key].pop('end_reversed', None)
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
        if self.active and kind in ('player-killed-player', 'player-!killed-player'):
            kills = self.times[self.active]['kills']
            if kind == 'player-killed-player':
                kills.append(_kill(e.get('actor') or {}, e.get('target') or {}, at))
            else:
                for index in range(len(kills) - 1, -1, -1):
                    if (kills[index].shooter, kills[index].victim) == (actor, target):
                        kills.pop(index)
                        break
        state = e.get('seriesState')
        # Some feed markers carry the flag alone. Only a snapshot replaces previous games.
        if e.get('includesFullState') is not True or not state:
            return
        self.valid = state.get('valid') is True
        self.finals = {}
        games = state.get('games', [])
        counts = Counter(game.get('id') for game in games)
        for game in games:
            gid = game.get('id')
            if gid not in self.games or counts[gid] != 1:
                continue
            if game.get('finished') is True:
                self.finals[gid] = game
            elif (self.valid and kind == 'round-ended-freezetime' and self.active == (gid, actor)
                  and game.get('started') is True and game.get('finished') is False
                  and self._matches_index(gid, game)
                  and _team_pair(game.get('teams'), self.team_ids(gid))
                  and _live_round(game.get('segments'), actor)):
                window = self.times[gid, actor]
                # A correction must reverse the old boundary before replacing it.
                if window.setdefault('freeze', at) != at:
                    window['freeze'] = None
                for team in game['teams']:
                    window.setdefault('ground', {})[team['id']] = _freeze_ground(team)
                    observed = window.setdefault('inventory', {}).setdefault(team['id'], set())
                    observed.add(status(team))
                    window.setdefault('holders', {}).setdefault(team['id'], set()).add(carriers(team))
                    value = team.get('loadoutValue')
                    loadouts = window.setdefault('loadouts', {}).setdefault(team['id'], set())
                    loadouts.add(value if type(value) is int and 0 <= value <= MAX_SAFE_INTEGER else None)

    def finish(self, review: Review):
        if not self.valid:
            review.warn(Diagnostic.INVALID)
            return
        entry, session = self.entry, self.number
        series = entry.series
        for gid, g in self.finals.items():
            expected_map = self.games[gid]
            if gid in self.rolled or gid in self.unfinished or not self._matches_index(gid, g):
                continue
            rounds = _completed_rounds(g, self.team_ids(gid), review)
            if not rounds:
                continue
            # Missing observations can leave the final score intact. An explicit
            # reversal of a round still counted in that score cannot.
            windows = [self.times[gid, r['id']] for r in rounds]
            if any('start_reversed' in w or 'end_reversed' in w for w in windows):
                review.warn(Diagnostic.SCORE)
                continue
            starts = [w.get('start') for w in windows]
            started_at, day = game_clock(g, starts)
            if started_at is None:
                review.warn(Diagnostic.CLOCK)
            # Resolve both perspectives from this exact final state, in the same streaming pass.
            left, right = g['teams']
            ambiguous = _actors(left) & _actors(right)
            # Reused game IDs in other sessions must never contribute to this game.
            tracks = Tracks()
            rosters = {t['id']: {} if ambiguous else _roster(t) for t in g['teams']}
            for t in g['teams']:
                tid = t['id']
                primary = tid == entry.team_id
                team_name = entry.team if primary else entry.opponent_names[session, gid]
                roster = rosters[tid]
                opponent = rosters[right['id'] if t is left else left['id']]
                agents = list(roster.values())
                results = team_results(g['teams'], rounds, t)
                mapped = False
                game_rows = []
                for r, times in zip(rounds, windows):
                    rid = r['id']
                    side = next((x.get('side') for x in r['teams'] if x['id'] == tid), None)
                    sides = [x.get('side') for x in r['teams']]
                    if 'attacker' not in sides or 'defender' not in sides:
                        review.warn(Diagnostic.TEAMS)
                        continue
                    valid = (all(times.get(k) is not None for k in ('start', 'freeze', 'end'))
                             and times['start'] <= times['freeze'] <= times['end'])
                    issue = '' if valid else BOUNDARY
                    if not roster:
                        issue = ' · '.join(filter(None, (issue, ROSTER)))
                    observed = times.get('inventory', {}).get(tid, set())
                    stock = next(iter(observed)) if valid and len(observed) == 1 else 'unknown'
                    held = times.get('holders', {}).get(tid, set())
                    holders = _holder_agents(held, roster) if stock != 'unknown' else None
                    values = times.get('loadouts', {}).get(tid, set())
                    loadout = next(iter(values)) if valid and len(values) == 1 else None
                    won, planted = results[rid]
                    if won is None:
                        review.warn(Diagnostic.RESULTS)
                    if primary and (stock == 'unknown' or loadout is None):
                        review.warn(Diagnostic.BUY)
                    shots = (_operator_kills(times['kills'], roster, times['freeze'], times['end'])
                             if valid and roster else None)
                    if primary and valid and roster and any(
                            k.shooter in roster and (k.operator is None or k.operator and k.point is None)
                            for k in times['kills']):
                        review.warn(Diagnostic.SHOTS)
                    seen = []
                    if valid and roster:
                        _round_ground(tracks, times, tid, roster, opponent)
                        for cast in times['casts']:
                            _, actor, ability, at = cast
                            if (actor not in roster or not isinstance(ability, str) or not ability
                                    or not times['start'] <= at < times['freeze']):
                                continue
                            origin = _joined(self.supplement, gid, cast)
                            mapped |= origin is not None
                            point = origin.point if origin is not None else None
                            tracks.add(point)
                            seen.append(dict(agent=roster[actor], ability=ability, second=at - times['start'],
                                             quality='ok' if point is not None else None, point=point))
                    casts = points(seen)
                    if primary and any(cast['point'] is None for cast in casts):
                        review.warn(Diagnostic.ORIGIN)
                    game_rows.append(dict(
                        key=json.dumps(['val', series, session, gid, rid, tid], separators=(',', ':')),
                        match=series, game=gid, team=team_name, teamId=tid,
                        date=day, startedAt=started_at, session=session,
                        patch=entry.patch, map=expected_map, number=r['sequenceNumber'], side=side,
                        won=won, planted=planted, loadout=loadout,
                        agents=agents.copy(), issue=issue, inventory=stock,
                        holders=holders, shots=shots, casts=casts))
                # Only a surviving, in-window team cast can confirm this game's source.
                if not mapped:
                    for row in game_rows:
                        row['issue'] = row['issue'] or SUPPLEMENT
                (review.rounds if primary else review.opponents).extend(game_rows)
            merge(review.floors, expected_map, tracks)


def _sessions(path, entry, supplement):
    session = Session(entry, 1, supplement)
    last = 0
    for envelope in stream(path, event_feed=True):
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


def _read_supplement(root, entry):
    supplement = {}
    if not entry.supplement:
        return supplement
    extra = data_path(root, f'val-ability-supplements/{entry.series}.jsonl.zst')
    if extra.exists():
        games = {gid for _, gid in entry.games}
        for row in stream(extra):
            if row.get('in_grid') is True and row.get('grid_event_id') and row.get('game_id') in games:
                origin = _origin(row)
                if origin is not None:
                    key = row['game_id'], row['grid_event_id'], origin.at
                    supplement[key] = None if key in supplement else origin
    return supplement


def _resolve_sessions(path, entry, supplement):
    # The supplement has no session number. Only defer sessions sharing a game
    # ID so a single observation cannot be credited to two identical casts.
    counts = Counter(gid for _, gid in entry.games)
    repeated = {gid for gid, count in counts.items() if count > 1}
    pending = []
    seen = set()
    for session in _sessions(path, entry, supplement):
        if not session.valid or not supplement or repeated.isdisjoint(session.games):
            yield session
            continue
        session.event_ids.clear()
        for (gid, _), window in session.times.items():
            if gid not in repeated or gid not in session.games:
                continue
            for cast in window.get('casts', ()):
                if _joined(supplement, gid, cast):
                    key = gid, cast[0], cast[3]
                    if key in seen:
                        supplement[key] = None
                    seen.add(key)
        pending.append(session)
    yield from pending


def _load_selected(root: Path, entries: list[Entry]) -> Review:
    review = Review()
    for entry in entries:
        require_period()
        try:
            path = data_path(root, f'val/events_{entry.series}_grid.jsonl.zst')
            supplement = _read_supplement(root, entry)
            first = len(review.rounds)
            found = False
            for session in _resolve_sessions(path, entry, supplement):
                if session.games:
                    found |= session.valid
                    session.finish(review)
        except (OSError, RuntimeError, ValueError, KeyError, TypeError, IndexError, AttributeError,
                OverflowError, zstd.ZstdError):
            raise ValueError('Selected files are missing or unreadable.') from None
        require_period()
        if not found:
            raise ValueError('No matching valid session in a selected series.')
        included = {(r['session'], r['game']) for r in review.rounds[first:]}
        if entry.games.keys() - included:
            review.warn(Diagnostic.OMITTED)
    for perspective in (review.rounds, review.opponents):
        perspective.sort(key=lambda r: (r['startedAt'] is None, r['startedAt'], r['match'],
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
    return catalog.select(keys)
