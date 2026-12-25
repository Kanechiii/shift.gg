"""Only the independently authored, offline sample is in scope here."""
import json
from pathlib import Path

import pytest

from scout import demo

SOURCE = Path(__file__).resolve().parents[1] / 'web' / 'src'


def test_all_synthetic_rounds_have_two_complete_squads_and_one_result():
    supplement = demo.build()
    assert supplement == json.loads((SOURCE / 'duel.json').read_text(encoding='utf-8'))
    home, away = supplement['teams']
    assert (away['id'], away['name']) == ('phoenix', 'Phoenix GC')
    assert len(home['players']) == len(away['players']) == 5
    players = home['players'] + away['players']
    for field in ('player', 'agent', 'portrait'):
        assert len({player[field] for player in players}) == 10
    assert sorted(player['portrait'] for player in players) == list(range(10))
    original = json.loads((SOURCE / 'demo.json').read_text(encoding='utf-8'))
    assert len(supplement['rounds']) == len(original['rounds']) == 220
    for base in original['rounds']:
        pair = supplement['rounds'][base['key']]
        assert base['agents'] == [p['agent'] for p in home['players']]
        assert pair['home']['won'] is not pair['away']['won']
        assert (pair['home']['planted'] is None) == (base['side'] == 'defender')
        assert (pair['away']['planted'] is None) == (base['side'] == 'attacker')
        for team, casts in ((home, base['casts'] + pair['home']['casts']), (away, pair['away']['casts'])):
            allowed = {(p['agent'], p['ability']) for p in team['players']}
            seen = {(cast['agent'], cast['ability']) for cast in casts}
            assert len(casts) == len(seen) and seen <= allowed


def test_demo_launch_rejects_a_stale_bundle(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text('<head></head>', encoding='utf-8')
    with pytest.raises(ValueError):
        demo.verify(page)
    page.write_text('<head>' + demo.marker() + '</head>', encoding='utf-8')
    demo.verify(page)


@pytest.mark.parametrize('name', ['agents.webp', 'atlas.webp', 'decks.webp', 'encounters.ts', 'FieldGuide.tsx'])
def test_demo_marker_tracks_encounters_and_artwork(name, tmp_path, monkeypatch):
    for filename in demo.BUNDLE_SOURCES:
        (tmp_path / filename).write_bytes((SOURCE / filename).read_bytes())
    monkeypatch.setattr(demo, 'SOURCE', tmp_path)
    marker = demo.marker()
    (tmp_path / name).write_bytes(b'changed')
    assert demo.marker() != marker
