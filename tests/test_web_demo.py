"""The hosted page is the reviewed fictional build and nothing else."""
import re
from pathlib import Path

import pytest

from scout import demo
from tools import web_demo

ROOT = Path(__file__).resolve().parents[1]


def page(folder, extra=''):
    file = folder / 'index.html'
    file.write_text('<!doctype html><html><head>' + demo.marker() + extra + '</head><body></body></html>',
                    encoding='utf-8')
    return file


def test_hosted_page_blocks_connections_and_keeps_the_reviewed_build(tmp_path):
    source = page(tmp_path)
    result = web_demo.build(source, tmp_path / 'site')
    html = result.read_text(encoding='utf-8')
    assert html.index('Content-Security-Policy') < html.index('shift-gg-demo')
    assert "default-src 'none'" in html and 'connect-src' not in html
    assert html.replace(web_demo.POLICY, '').replace(web_demo.LABEL, '') == source.read_text(encoding='utf-8')
    assert 'Fictional data' in html
    assert [f.name for f in result.parent.iterdir()] == ['index.html']


def test_rebuild_removes_files_left_in_the_site_folder(tmp_path):
    site = tmp_path / 'site'
    site.mkdir()
    (site / 'review.txt').write_text('fictional leftover', encoding='utf-8')
    web_demo.build(page(tmp_path), site)
    assert [f.name for f in site.iterdir()] == ['index.html']


@pytest.mark.parametrize('extra', [
    '<meta name="shift-gg-source" content="local">',
    '<META content=enabled name=shift-gg-picker>',
    '<meta name="roundnote-source" content="local">',
])
def test_a_page_prepared_for_match_data_is_rejected(extra, tmp_path):
    with pytest.raises(ValueError):
        web_demo.build(page(tmp_path, extra), tmp_path / 'site')
    assert not (tmp_path / 'site').exists()


@pytest.mark.parametrize('extra', [
    '<script src="app.js"></script>',
    '<link rel="stylesheet" href="https://example.com/a.css">',
])
def test_a_page_that_loads_another_file_is_rejected(extra, tmp_path):
    with pytest.raises(ValueError):
        web_demo.build(page(tmp_path, extra), tmp_path / 'site')


def test_a_stale_page_is_rejected(tmp_path):
    stale = tmp_path / 'index.html'
    stale.write_text('<head></head>', encoding='utf-8')
    with pytest.raises(ValueError):
        web_demo.build(stale, tmp_path / 'site')


def test_publishing_only_starts_by_hand_from_main_after_every_check():
    workflow = (ROOT / '.github/workflows/pages.yml').read_text(encoding='utf-8')
    triggers = workflow.partition('\non:\n')[2].partition('\npermissions:')[0]
    assert triggers.split() == ['workflow_dispatch:']
    assert workflow.count("if: github.ref == 'refs/heads/main'") == 2
    assert all(re.fullmatch(r'actions/[a-z-]+@[0-9a-f]{40}', action)
               for action in re.findall(r'uses: (\S+)', workflow))
    assert not any(value in workflow for value in ('--reference', 'STL_DATA_DIR', 'secrets.', 'continue-on-error'))
    build, deploy = workflow.split('\n  deploy:\n')
    steps = ['git_guard.py history --all', 'python tools/verify.py', 'python -m tools.web_demo', 'upload-pages-artifact@']
    assert [build.index(step) for step in steps] == sorted(build.index(step) for step in steps)
    assert 'write' not in build
    assert 'needs: build' in deploy and 'pages: write' in deploy and 'run:' not in deploy
