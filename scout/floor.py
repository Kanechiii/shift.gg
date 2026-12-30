"""Collect where players stood, so the page can draw its own map outline. Never keeps who or when."""
from collections import defaultdict
from typing import TypedDict

MAX_SAFE_INTEGER = 2**53 - 1  # JSON integers must survive the browser round trip.
MAX_METRES = 500  # Far beyond any playable area. Bounds the squares kept for a map.


class Floor(TypedDict):
    map: str
    games: int
    positions: int
    cells: list[int]


def _coordinate(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not abs(value) <= MAX_SAFE_INTEGER:
        return None
    return value / 100


def metres(position: object) -> list[float] | None:
    if not isinstance(position, dict):
        return None
    x, y = _coordinate(position.get('x')), _coordinate(position.get('y'))
    return None if x is None or y is None else [x, y]


def _rows(value: object, name: str) -> list[dict]:
    rows = value.get(name) if isinstance(value, dict) else None
    return [row for row in rows if isinstance(row, dict)] if isinstance(rows, list) else []


class Tracks:
    """Metre squares by game. A game counts only after its rounds pass the importer's own checks."""

    def __init__(self):
        self.squares: dict[str, set[tuple[int, int]]] = defaultdict(set)
        self.positions: dict[str, int] = defaultdict(int)

    def add(self, gid: str, point: list[float] | None):
        # An unset position reads as exactly zero on both axes.
        if point is None or not any(point) or any(abs(axis) >= MAX_METRES for axis in point):
            return
        self.squares[gid].add((int(point[0] // 1), int(point[1] // 1)))
        self.positions[gid] += 1

    def cast(self, row: dict):
        """Any well-timed cast shows walkable ground, even one missing from the main feed."""
        estimate = row.get('interpolated')
        if row.get('quality') == 'ok' and isinstance(row.get('game_id'), str) and isinstance(estimate, dict):
            self.add(row['game_id'], metres(estimate.get('position')))

    def event(self, gid: str | None, event: dict):
        if gid is not None:
            for role in ('actor', 'target'):
                entity = event.get(role)
                state = entity.get('state') if isinstance(entity, dict) else None
                game = state.get('game') if isinstance(state, dict) else None
                if isinstance(game, dict):
                    self.add(gid, metres(game.get('position')))
        # Partial states repeat fields the event did not touch. Read complete snapshots only.
        snapshot = event.get('seriesState') if event.get('includesFullState') is True else None
        for game in _rows(snapshot, 'games'):
            # Finished games repeat their last positions in every later snapshot.
            if game.get('finished') is True or not isinstance(game.get('id'), str):
                continue
            for team in _rows(game, 'teams'):
                for player in _rows(team, 'players'):
                    if player.get('alive') is not False:
                        self.add(game['id'], metres(player.get('position')))


def merge(floors: list[Floor], name: str, tracks: Tracks, gid: str):
    """Add one accepted game to its map. Squares are whole metres, sorted, with no player or time."""
    squares = set(tracks.squares.get(gid, ()))
    if not squares:
        return
    floor = next((f for f in floors if f['map'] == name), None)
    if floor is None:
        floor = Floor(map=name, games=0, positions=0, cells=[])
        floors.append(floor)
    cells = floor['cells']
    squares.update((cells[i], cells[i + 1]) for i in range(0, len(cells), 2))
    floor['games'] += 1
    floor['positions'] += tracks.positions[gid]
    floor['cells'] = [axis for square in sorted(squares) for axis in square]
