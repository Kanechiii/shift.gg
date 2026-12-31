"""Collect where players stood, so the page can draw its own map outline. Never keeps who or when."""
from dataclasses import dataclass, field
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


@dataclass(slots=True)
class Tracks:
    """Anonymous metre squares for a single observation or accepted game."""

    squares: set[tuple[int, int]] = field(default_factory=set)
    positions: int = 0

    def add(self, point: list[float] | None):
        # An unset position reads as exactly zero on both axes.
        if point is None or not any(point) or any(abs(axis) >= MAX_METRES for axis in point):
            return
        self.squares.add((int(point[0] // 1), int(point[1] // 1)))
        self.positions += 1

    def include(self, observation: 'Tracks'):
        self.squares.update(observation.squares)
        self.positions += observation.positions


def merge(floors: list[Floor], name: str, tracks: Tracks):
    """Add one accepted game to its map. Squares are whole metres, sorted, with no player or time."""
    squares = tracks.squares.copy()
    if not squares:
        return
    floor = next((f for f in floors if f['map'] == name), None)
    if floor is None:
        floor = Floor(map=name, games=0, positions=0, cells=[])
        floors.append(floor)
    cells = floor['cells']
    squares.update((cells[i], cells[i + 1]) for i in range(0, len(cells), 2))
    floor['games'] += 1
    floor['positions'] += tracks.positions
    floor['cells'] = [axis for square in sorted(squares) for axis in square]
