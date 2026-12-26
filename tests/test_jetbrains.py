"""Tests for source-only JetBrains workflows."""
import json
from contextlib import closing
from pathlib import Path
import sqlite3
import sys
from xml.etree import ElementTree

import pytest

from tools import datagrip

ROOT = Path(__file__).resolve().parents[1]


def test_worksheet_runs_as_one_read_only_statement(monkeypatch, capsys, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path / 'unused'))
    monkeypatch.setenv('SHIFT_GG_REFERENCE', '1')
    monkeypatch.setattr(sys, 'argv', ['tools.datagrip'])
    datagrip.main()
    sql = capsys.readouterr().out
    assert 'Fictional' in sql and str(tmp_path) not in sql
    db = sqlite3.connect(':memory:')
    try:
        db.execute('PRAGMA query_only=ON')
        assert db.execute(sql).fetchall() == [
            ('Earlier', 33, 30, 21, 70.0, 10, 31, 2),
            ('Latest', 11, 10, 3, 30.0, 4, 11, 0),
        ]
        assert db.execute('SELECT COUNT(*) FROM sqlite_master').fetchone() == (0,)
    finally:
        db.close()
    assert not list(tmp_path.iterdir())


def test_worksheet_refuses_another_input(monkeypatch, capsys):
    monkeypatch.setattr(sys, 'argv', ['tools.datagrip', 'unapproved-input'])
    with pytest.raises(SystemExit) as error:
        datagrip.main()
    assert 'unapproved-input' not in str(error.value)
    assert not capsys.readouterr().out


def test_changed_fixture_fails_before_parsing_or_output(monkeypatch, capsys, tmp_path):
    fixture = tmp_path / 'demo.json'
    fixture.write_text('unreviewed fictional text')
    monkeypatch.setattr(datagrip, 'FIXTURE', fixture)
    monkeypatch.setattr(sys, 'argv', ['tools.datagrip'])
    with pytest.raises(SystemExit, match='fixture'):
        datagrip.main()
    assert not capsys.readouterr().out


def test_missing_guard_pin_cannot_enable_a_different_input(monkeypatch):
    from tools.git_guard import PINS
    monkeypatch.delitem(PINS, 'web/src/demo.json')
    monkeypatch.setattr(sys, 'argv', ['tools.datagrip'])
    with pytest.raises(SystemExit, match='fixture'):
        datagrip.main()


@pytest.mark.parametrize('preset', ['DataGrip', 'Review Lab', 'Qodana', 'Web Build', 'Web Tests', 'Review Checks'])
def test_ide_shortcuts_are_portable_and_fixed(preset):
    from tools.git_guard import check_file, Blocked

    name = 'shift.gg ' + preset
    path = f'.run/{name}.run.xml'
    body = (ROOT / path).read_bytes()
    check_file(path, body)
    canonical = body.replace(b'\r\n', b'\n')
    check_file(path, canonical)
    check_file(path, canonical.replace(b'\n', b'\r\n'))
    config = ElementTree.fromstring(body).find('configuration')
    assert config is not None, f'Missing configuration in {name}'
    assert config.get('name') == name and not config.findall('.//env')
    modules = {'DataGrip': 'tools.datagrip', 'Review Lab': 'tools.review_lab', 'Qodana': 'tools.qodana'}
    if preset in modules:
        assert config.get('type') == 'PythonConfigurationType'
        options = {e.get('name'): e.get('value') for e in config.findall('option')}
        assert options['SCRIPT_NAME'] == modules[preset]
        assert options['MODULE_MODE'] == options['IS_MODULE_SDK'] == 'true'
        assert options['PARAMETERS'] == '' and options['WORKING_DIRECTORY'] == '$PROJECT_DIR$'
    else:
        assert config.get('type') == 'js.build_tools.npm'

        def option_value(element: ElementTree.Element, tag: str) -> str | None:
            option = element.find(tag)
            assert option is not None, f'Missing {tag} in {name}'
            return option.get('value')

        assert option_value(config, 'package-json') == '$PROJECT_DIR$/web/package.json'
        assert option_value(config, 'command') == 'run'
        assert option_value(config, 'node-interpreter') == 'project'
        action = {'Web Tests': 'test', 'Web Build': 'build', 'Review Checks': 'review'}[preset]
        assert [x.get('value') for x in config.findall('scripts/script')] == [action]
        args = '-- --run --exclude src/reference.test.ts' if action == 'test' else ''
        assert option_value(config, 'arguments') == args
    for updated in (canonical.replace(b'\n', b'\r\r\n'),
                    body.replace(b'$PROJECT_DIR$', b'C:/local'),
                    body.replace(b'<method', b'<env name="OTHER" value="private"/><method')):
        with pytest.raises(Blocked):
            check_file(path, updated)


def test_withholding_positions_preserves_rounds_and_operator_inventory():
    with closing(sqlite3.connect(':memory:')) as db:
        db.execute('PRAGMA query_only=ON')
        earlier, latest = db.execute(datagrip.worksheet(hide_latest=True)).fetchall()
        assert earlier == datagrip.EXPECTED[0]
        assert latest == ('Latest', 11, 0, None, None, 4, 11, 0)


def test_recheck_holds_the_centre_fixed_and_checks_missing_evidence():
    from tools import review_lab
    assert review_lab.review() == {
        3: (7, 6, 4, 1),
        4: (7, 8, 6, 3),
        5: (7, 8, 6, 3),
        6: (7, 8, 6, 3),
    }


def test_recheck_rejects_disagreement_before_showing_any_result(monkeypatch, capsys):
    from tools import review_lab
    from tools.git_guard import Blocked
    original = datagrip.worksheet
    monkeypatch.setattr(datagrip, 'worksheet', lambda **kwargs: original())
    with pytest.raises(Blocked, match='coverage'):
        review_lab.review()
    assert not capsys.readouterr().out


def test_recheck_never_accepts_a_substitute_fixture(tmp_path, monkeypatch):
    from tools import review_lab
    from tools.git_guard import Blocked
    alternate = tmp_path / 'synthetic.json'
    alternate.write_text('Not the reviewed fixture')
    monkeypatch.setattr(datagrip, 'FIXTURE', alternate)
    with pytest.raises(Blocked):
        review_lab.review()


def test_lab_writes_a_clean_notebook_once_and_runs_without_ide(tmp_path, monkeypatch, capsys):
    from tools import review_lab
    from tools.git_guard import Blocked, check_path
    path = tmp_path / 'shift.gg-Review.ipynb'
    monkeypatch.setattr(review_lab, 'NOTEBOOK', path)
    monkeypatch.setattr(sys, 'argv', ['tools.review_lab'])
    monkeypatch.setenv('SHIFT_GG_REFERENCE', '1')
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path / 'unread'))
    review_lab.main()
    output = capsys.readouterr().out
    assert '21/30' in output and '3/10' in output and 'unavailable' in output
    assert '4/11' in output and str(tmp_path) not in output
    with pytest.raises(Blocked):
        check_path(path.name)
    notebook = json.loads(path.read_text(encoding='utf-8'))
    assert notebook['nbformat'] == 4
    namespace = {}
    for cell in notebook['cells']:
        if cell['cell_type'] == 'code':
            assert not cell['outputs'] and cell['execution_count'] is None
            exec(''.join(cell['source']), namespace)
    assert '21/30' in capsys.readouterr().out
    path.write_text('existing work')
    review_lab.main()
    assert path.read_text() == 'existing work'
    assert 'untouched' in capsys.readouterr().out
    assert list(tmp_path.iterdir()) == [path]


def test_lab_rejects_paths_and_changed_inputs_before_writing(tmp_path, monkeypatch, capsys):
    from tools import review_lab
    monkeypatch.setattr(review_lab, 'NOTEBOOK', tmp_path / 'would-write.ipynb')
    monkeypatch.setattr(sys, 'argv', ['tools.review_lab', 'other-data'])
    with pytest.raises(SystemExit, match='no arguments'):
        review_lab.main()
    monkeypatch.setattr(sys, 'argv', ['tools.review_lab'])
    monkeypatch.setattr(datagrip, 'FIXTURE', tmp_path / 'absent')
    with pytest.raises(SystemExit, match='fictional'):
        review_lab.main()
    assert not capsys.readouterr().out and not list(tmp_path.iterdir())


def test_lab_handles_input_error_separately_from_existing_notebook(monkeypatch, capsys):
    from tools import review_lab

    def unavailable():
        raise FileExistsError('unavailable input')

    monkeypatch.setattr(review_lab, 'review', unavailable)
    monkeypatch.setattr(sys, 'argv', ['tools.review_lab'])
    with pytest.raises(SystemExit, match='fictional'):
        review_lab.main()
    assert not capsys.readouterr().out
