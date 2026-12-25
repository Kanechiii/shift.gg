"""Generate the independent second perspective for the offline demo. No input arguments or local feeds."""
import hashlib
import json
import sys
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / 'web' / 'src'
HOME = (
    ('Lumi', 'Vesper', 'Tripwire'), ('Kest', 'Orbit', 'Smoke'), ('Taro', 'Reef', 'Beacon'),
    ('Noor', 'Echo', 'Pulse'), ('Miko', 'Wisp', 'Veil'),
)
AWAY = (
    ('Roan', 'Ember', 'Flare'), ('Ona', 'Sable', 'Shroud'), ('Juno', 'Cairn', 'Ward'),
    ('Vale', 'Prism', 'Refraction'), ('Sora', 'Rill', 'Current'),
)
# Reference locations in the original diagram's coordinate space.
ZONES = ((27, 24), (49, 37), (71, 22), (77, 41), (23, 45), (61, 45), (34, 37))


def _squad(identity, name, players, offset):
    return dict(id=identity, name=name, players=[
        dict(player=player, agent=agent, ability=ability, portrait=i + offset)
        for i, (player, agent, ability) in enumerate(players)
    ])


def _casts(players, game, row, offset):
    """Independent, reproducible observations, including missed and unlocated casts."""
    events = []
    for slot, (_, agent, ability) in enumerate(players, offset):
        seed = row['number'] * 13 + game * 17 + slot * 7
        if seed % 11 == 0:
            continue
        zone = (slot + (seed % 4 if seed % 7 < 3 else 0)) % len(ZONES)
        x, y = ZONES[zone]
        x += (seed % 9 - 4) / 2
        y += (seed % 5 - 2) / 2
        if row['map'] == 'Basin':
            x = 100 - x
        if row['map'] == 'Forge':
            y = 64 - y
        xy = None if seed % 23 == 0 else [x, y]
        events.append(dict(agent=agent, ability=ability, point=xy, second=(seed * 7 % 275 + 15) / 10))
    return events


def build():
    raw = json.loads((SOURCE / 'demo.json').read_text(encoding='utf-8'))
    if raw['source'] != 'synthetic':
        raise ValueError('Expected the synthetic fixture.')
    home = _squad('aster', 'Aster GC', HOME, 0)
    away = _squad('phoenix', 'Phoenix GC', AWAY, 5)
    games = {}
    rounds = {}
    for row in raw['rounds']:
        if (row['key'] in rounds or row['teamId'] != home['id'] or row['team'] != home['name']
                or row['agents'] != [p['agent'] for p in home['players']]):
            raise ValueError('Invalid demo lineup or round identity.')
        game = games.setdefault(row['game'], len(games))
        seed = row['number'] * 5 + game * 3
        # Retain the original 12–9 split and the deciding round.
        won = (row['number'] == 22 or seed % 21 < 12) == (game % 3 != 1)
        attack = row['side'] == 'attacker'
        rounds[row['key']] = {
            'home': dict(won=won, planted=seed % 7 < (5 if won else 2) if attack else None,
                         loadout=4800 + seed * 17 % 37 * 500, casts=_casts(HOME[3:], game, row, 3)),
            'away': dict(won=not won, planted=None if attack else seed % 7 < (2 if won else 5),
                         inventory='unknown' if seed % 23 == 0 else 'with' if seed % 3 == 0 else 'without',
                         loadout=4900 + seed * 11 % 37 * 500, casts=_casts(AWAY, game, row, 5)),
        }
    return dict(teams=[home, away], rounds=rounds)


BUNDLE_SOURCES = (
    'demo.json', 'duel.json', 'players.webp', 'agents.webp', 'cover.webp', 'atlas.webp', 'decks.webp',
    'encounters.ts', 'FieldGuide.tsx',
)


def marker():
    digest = hashlib.sha256()
    for name in BUNDLE_SOURCES:
        digest.update((SOURCE / name).read_bytes())
    return f'<meta name="shift-gg-demo" content="{digest.hexdigest()}">'


def verify(page: Path) -> None:
    if json.loads((SOURCE / 'duel.json').read_text(encoding='utf-8')) != build():
        raise ValueError('Stale synthetic rosters.')
    with page.open(encoding='utf-8') as bundle:
        if marker() not in bundle.read(4096):
            raise ValueError('Stale demo build.')


if __name__ == '__main__':
    if len(sys.argv) != 1 or (SOURCE / 'duel.json').is_symlink():
        raise SystemExit('Use the default demo location without arguments.')
    # One line per round keeps changes reviewable and preserves stable keys.
    data = build()
    body = json.dumps(data, separators=(',', ':')).replace('},"demo:', '},\n"demo:')
    (SOURCE / 'duel.json').write_text(body + '\n', encoding='utf-8', newline='\n')
