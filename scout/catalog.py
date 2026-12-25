"""Index-only menu for a separate, authorized checkout. Never enumerate data folders."""
import csv
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from secrets import token_urlsafe
from typing import TYPE_CHECKING

from . import period

if TYPE_CHECKING:
    from .importer import Review

PROJECT = Path(__file__).resolve().parents[1]
BATCH_LIMIT = 8


def require_period():
    if not period.in_period():
        raise ValueError('Local review is closed.')


def data_path(root: Path, relative: str) -> Path:
    """Only use canonical files beneath the resolved external root."""
    path = root / relative
    if path.resolve() != path or not path.is_relative_to(root) or path.is_relative_to(PROJECT):
        raise ValueError('Use a separate checkout with canonical files.')
    return path


def rows(root, relative, columns):
    with data_path(root, relative).open(encoding='utf-8-sig', newline='') as source:
        reader = csv.DictReader(source, strict=True)
        if not set(columns.split()).issubset(reader.fieldnames or ()):
            raise ValueError('Incomplete index.')
        yield from reader


@dataclass
class Entry:
    series: str
    event: str
    stage: str
    date: str
    team: str
    team_id: str
    patch: str
    supplement: bool
    games: dict[tuple[int, str], str] = field(default_factory=dict)
    opponents: dict[tuple[int, str], str] = field(default_factory=dict)
    opponent_names: dict[tuple[int, str], str] = field(default_factory=dict)

    @property
    def group(self):
        return self.event, self.team_id, self.patch

    def public(self, key):
        return dict(key=key, event=self.event, stage=self.stage, date=self.date, team=self.team,
                    teamId=self.team_id, patch=self.patch, maps=sorted(set(self.games.values())))


def indexed_entries(root):
    series = {}
    for row in rows(root, 'val/series.csv', 'series_id event stage scheduled_start teams file'):
        sid = row['series_id']
        extra = row.get('ability_supplement')
        if not sid or not sid.isascii() or not sid.isdecimal() or not row['event']:
            continue
        if row['file'] != f'val/events_{sid}_grid.jsonl.zst':
            continue
        if extra and extra != f'val-ability-supplements/{sid}.jsonl.zst':
            continue
        if sid in series and series[sid] != row:
            raise ValueError('Conflicting series index.')
        series[sid] = row

    entries = {}
    seen = {}
    columns = ('title series_id game_id session session_valid finished patch map started_at '
               'team1_id team2_id team1_name team2_name')
    for row in rows(root, 'meta/games.csv', columns):
        sid = row['series_id']
        if sid not in series or row['title'] != 'val':
            continue
        if not row['game_id'] or not row['session'] or not row['session'].isdecimal():
            continue
        session = int(row['session'])
        if session < 1:
            continue
        identity = sid, session, row['game_id']
        description = tuple(row[name] for name in columns.split())
        if seen.setdefault(identity, description) != description:
            raise ValueError('Conflicting game index.')
        if row['session_valid'] != 'True' or row['finished'] != 'True':
            continue
        if (row['team1_id'] == row['team2_id'] or not all(row[k] for k in (
                'map', 'patch', 'team1_id', 'team2_id', 'team1_name', 'team2_name'))):
            continue
        info = series[sid]
        try:
            day = date.fromisoformat((info['scheduled_start'] or row['started_at'] or '')[:10]).isoformat()
        except ValueError:
            continue
        for side, other in (('team1', 'team2'), ('team2', 'team1')):
            tid = row[side + '_id']
            key = sid, info['event'], tid, row['patch']
            if key not in entries:
                entries[key] = Entry(sid, info['event'], info['stage'] or '', day, row[side + '_name'],
                                     tid, row['patch'], bool(info.get('ability_supplement')))
            entry = entries[key]
            entry.date = min(entry.date, day)
            game = session, row['game_id']
            entry.games[game] = row['map']
            entry.opponents[game] = row[other + '_id']
            entry.opponent_names[game] = row[other + '_name']
    return entries.values()


class Catalog:
    def __init__(self, root: Path):
        require_period()
        try:
            self.root = Path(root).resolve()
            if not root or self.root.is_relative_to(PROJECT):
                raise ValueError
            self._entries = {token_urlsafe(18): row for row in indexed_entries(self.root)}
        except (OSError, TypeError, ValueError, RuntimeError, csv.Error):
            raise ValueError('Use a separate checkout with readable series and game indexes.') from None
        if not self._entries:
            raise ValueError('No valid completed games in both indexes.')

    def entries(self) -> list[dict]:
        return [entry.public(key) for key, entry in self._entries.items()]

    def reference_keys(self) -> list[str]:
        keys = [key for key, entry in self._entries.items() if entry.team == 'Cloud9 GC'
                and entry.patch == '13.02' and 'lotus' in entry.games.values()]
        if len(keys) > BATCH_LIMIT or len({self._entries[k].group for k in keys}) != 1:
            return []
        return keys

    def series_keys(self, series_ids, team_name):
        if not isinstance(series_ids, (list, tuple)) or not all(isinstance(s, str) for s in series_ids):
            raise ValueError('Choose indexed numeric series IDs.')
        requested = set(series_ids)
        if len(requested) != len(series_ids):
            raise ValueError('Choose distinct series IDs.')
        keys = [k for k, e in self._entries.items() if e.series in requested and e.team == team_name]
        if {self._entries[k].series for k in keys} != requested:
            raise ValueError('No matching indexed team and series.')
        return keys

    def resolve(self, keys: list[str]) -> list[Entry]:
        require_period()
        if not (isinstance(keys, list) and 1 <= len(keys) <= BATCH_LIMIT
                and all(isinstance(k, str) and k in self._entries for k in keys)):
            raise ValueError('Choose one to eight indexed series.')
        selected = [self._entries[k] for k in keys]
        if len({e.group for e in selected}) != 1 or len({e.series for e in selected}) != len(keys):
            raise ValueError('Choose distinct series for one event, team and patch.')
        return selected

    def select(self, keys: list[str]) -> 'Review':
        from .importer import _load_selected
        selected = self.resolve(keys)
        review = _load_selected(self.root, selected)
        if len({r['match'] for r in review.rounds}) != len(selected):
            raise ValueError('A selected series has no eligible completed rounds.')
        return review
