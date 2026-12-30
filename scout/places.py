"""Keep the place names a coach types. One small file on this computer, outside the source and match folders."""
import json
import os
from pathlib import Path
import sys
from threading import Lock

MAX_BYTES = 8192
MAX_NAME = 24
MAX_SPOTS = 40
MAX_MAPS = 40
MAX_METRES = 500


def default_path() -> Path:
    if os.name == 'nt':
        base = os.environ.get('APPDATA') or Path.home() / 'AppData' / 'Roaming'
    elif sys.platform == 'darwin':
        base = Path.home() / 'Library' / 'Application Support'
    else:
        base = os.environ.get('XDG_CONFIG_HOME') or Path.home() / '.config'
    return Path(base) / 'shift.gg' / 'places.json'


def _spots(value: object) -> list[dict]:
    if not isinstance(value, list) or len(value) > MAX_SPOTS:
        raise ValueError('Invalid place names.')
    names = set()
    for spot in value:
        if not isinstance(spot, dict) or set(spot) != {'name', 'x', 'y'}:
            raise ValueError('Invalid place names.')
        name = spot['name']
        if (not isinstance(name, str) or not 0 < len(name) <= MAX_NAME or name != name.strip()
                or not name.isprintable() or name.casefold() in names):
            raise ValueError('Invalid place names.')
        # Whole metres only. A name marks an area, never the exact position of a recorded cast.
        if any(type(spot[axis]) is not int or abs(spot[axis]) > MAX_METRES for axis in ('x', 'y')):
            raise ValueError('Invalid place names.')
        names.add(name.casefold())
    return value


def _map_name(value: object) -> str:
    if not isinstance(value, str) or not 0 < len(value) <= 64:
        raise ValueError('Invalid place names.')
    return value


class Places:
    """Without a path, names last only as long as the service."""

    def __init__(self, path: Path | None = None):
        self.path = path
        self.lock = Lock()
        self.maps: dict[str, list[dict]] = {}
        self.damaged = False
        if path is None:
            return
        try:
            saved = json.loads(path.read_text(encoding='utf-8'))
            if not isinstance(saved, dict) or len(saved) > MAX_MAPS:
                raise ValueError('Invalid place names.')
            self.maps = {_map_name(name): _spots(spots) for name, spots in saved.items()}
        except FileNotFoundError:
            pass
        except (OSError, ValueError, RecursionError):
            self.damaged = True

    def encode(self) -> bytes:
        with self.lock:
            return json.dumps(self.maps, ensure_ascii=False, separators=(',', ':')).encode()

    def replace(self, body: bytes) -> bytes:
        """Replace the names on one map. Raises ValueError for bad input and OSError if saving fails."""
        query = json.loads(body)
        if not isinstance(query, dict) or set(query) != {'map', 'spots'}:
            raise ValueError('Invalid place names.')
        name, spots = _map_name(query['map']), _spots(query['spots'])
        with self.lock:
            maps = {key: value for key, value in self.maps.items() if key != name}
            if spots:
                maps[name] = spots
            if len(maps) > MAX_MAPS:
                raise ValueError('Invalid place names.')
            if self.path is not None:
                self._save(self.path, maps)
            self.maps = maps
        return self.encode()

    def _save(self, path: Path, maps: dict):
        path.parent.mkdir(parents=True, exist_ok=True)
        if self.damaged:
            # Keep an unreadable file for the coach instead of writing over it.
            os.replace(path, path.with_suffix('.unreadable'))
            self.damaged = False
        draft = path.with_suffix('.tmp')
        draft.write_text(json.dumps(maps, ensure_ascii=False, indent=1), encoding='utf-8')
        os.replace(draft, path)
