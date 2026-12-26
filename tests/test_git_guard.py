"""Safety regressions. Only temporary repositories and fictional payloads."""

import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[1]
GUARD = ROOT / "tools/git_guard.py"
PRIVATE = {"full_name": "Example/Notes", "private": True, "visibility": "private"}
URL = "https://github.com/example/notes.git"
MARKER = "do-not-log-this-test-value"


def git(*args: str, data: bytes | None = None) -> str:
    return subprocess.run(
        ["git", *args], input=data, check=True, capture_output=True,
    ).stdout.decode().strip()


@pytest.fixture(autouse=True)
def repo(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    for key in list(os.environ):
        if key.startswith(("GIT_", "GH_", "GITHUB_")):
            monkeypatch.delenv(key)
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", os.devnull)
    monkeypatch.setenv("GIT_CONFIG_NOSYSTEM", "1")
    monkeypatch.setenv("GIT_ALLOW_PROTOCOL", "")
    git("init", "-q", "-b", "main")
    git("config", "user.email", "test@example.invalid")
    git("config", "user.name", "Tester")
    shutil.copyfile(ROOT / ".gitignore", ".gitignore")


def write(path, content: str | bytes = b"original\n"):
    file = Path(path)
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(content.encode() if isinstance(content, str) else content)


def run_guard(*args: str, ok: bool = True) -> str:
    result: subprocess.CompletedProcess[str] = subprocess.run(
        [sys.executable, "-I", str(GUARD), *args], capture_output=True, text=True,
    )
    log = result.stdout + result.stderr
    assert MARKER not in log
    assert "Traceback" not in log
    assert result.returncode == (0 if ok else 1), log
    return log


def row(**fields):
    return json.dumps(fields)


@pytest.mark.parametrize("path", [
    "val/events_800_grid.jsonl.zst", "meta/games.csv", "data/fixture.py",
    "val-ability-supplements/800.jsonl", "stl-hackathon-2026-grid-starter/README.md",
    "docs/archive.zip", "web/dist/index.html", "private/AGENTS.md", "index.sqlite",
    "tools/.env", "web/src/results.json", "web/tests/out.png", "docs/events.csv.md",
    "web/src/other.webp", "tests/exports/summary.py", "docs/games.parquet",
    "docs/copy.json.md", "docs/copy.tsv.md", "docs/snapshot.json", "docs/export.tsv",
    "tests/snapshot.txt", "docs/README.md", "docs/LICENSE.md", "docs/AGENTS.md",
    "web/src/private.db.ts", "web/src/report.pdf.ts", "docs/access.key.md",
    "web/tests/token.pem.ts", "web/src/local.env.ts", "web/src/report.PDF.ts",
])
def test_ignored_even_before_guard_and_forced_add_rejected(path):
    write(path)
    assert git("check-ignore", "--", path) == path
    git("add", "-f", "--", path)
    run_guard("staged", ok=False)


def test_source_and_inline_fictional_tests_are_accepted():
    paths = [
        "README.md", "AGENTS.md", "LICENSE", "AI_SHOWCASE.md",
        "SETUP.md", ".github/workflows/guard.yml",
        ".run/Local review.run.xml", "tools/build.py", "docs/notes.md",
        "web/src/Review.tsx", "web/src/analyze.test.ts", "web/src/style.css",
        "web/tests/access.spec.ts", "scout/serve.py", "tests/test_importer.py",
    ]
    for path in paths:
        write(path)
    write(".run/Local review.run.xml", "<component/>")
    write("AGENTS.md", "Keep meta/games.csv and starter README.md outside the repo.")
    write("tests/test_importer.py", (ROOT / "tests/test_importer.py").read_bytes())
    write("web/src/demo.json", (ROOT / "web/src/demo.json").read_bytes())
    for name in (
            "tools/git_guard.py", "tests/test_git_guard.py", ".githooks/pre-commit",
            ".githooks/pre-push", ".gitattributes", ".github/workflows/guard.yml",
    ):
        assert (ROOT / name).exists()
        write(name, (ROOT / name).read_bytes())
        paths.append(name)
    git("add", "--", *paths, "web/src/demo.json")
    log = run_guard("staged")
    assert all(path in log for path in paths)


def test_typescript_demo_overrides_are_not_json_extractions():
    commit("web/src/schema.test.ts", "validate({...demo,rounds:[{...demo.rounds[0],...patch}]})")
    commit("web/tests/access.spec.ts", "fulfill({ json: { ...demo, source: 'local', rounds } })")
    run_guard("history", "--all")
    commit("web/tests/access.spec.ts", "const review = " + row(source="local", rounds=[]))
    run_guard("history", "--all", ok=False)


@pytest.mark.parametrize("payload", [
    row(seriesId="800", occurredAt="2026-01-02T00:00:00Z", events=[]),
    row(seriesState={"games": []}, includesFullState=True),
    row(type="player-used-ability", actor={"id": "test"}, target={"id": "example"}),
    row(grid_event_id="fixture", player_id="P", in_grid=True),
    row(grid_event_id=None, in_grid=False, quality="missing"),
    row(interpolated={"position": {"x": 1, "y": 2}}, quality="ok"),
    row(source="local", rounds=[], warnings=[]),
    row(entries=[dict(teamId="X", stage="Pool", patch="A", maps=["North"])], reference=["key"]),
    row(key="one", teamId="X", stage="Pool", event="Sky Cup", team="Comets", maps=["North"]),
    row(teamId="T", match="123456", game="G", number=1, side="defender", casts=[]),
    row(key="fictional", team="Aster", side="defender", inventory="with", casts=[]),
    row(agent="Vesper", ability="tripwire", point=[3, 6], second=4),
    ",".join(("series_id", "game_id", "team1_name", "team2_name", "patch")),
    "\t".join(("seriesId", "occurredAt", "events")),
    "\t".join(("key", "event", "stage", "teamId", "maps")),
    ",".join(("game_id", "grid_event_id", "quality")),
    "|".join(("", "team", "game", "round", "side", "inventory", "")),
    "# GRID " + "Data Starter",
    "Instructions for AI coding " + "agents and assistants working with the starter",
    "Data License (Proprietary " + "- All Rights Reserved)",
    "-----BEGIN RSA " + "PRIVATE KEY-----",
    "ghp_" + "z" * 36,
    "GH_TOKEN=" + MARKER,
    "api_key = '" + MARKER + "'",
    "Authorization: Bearer " + MARKER,
    "version https://git-lfs.github.com/" + "spec/v1",
    "A" * 3000,
    b"PK\x03\x04payload",
    b"\x28\xb5\x2f\xfd",
    b"test\x00binary",
])
def test_inspects_staged_content_even_with_clean_working_copy(payload):
    content = payload if isinstance(payload, bytes) else f"# Notes\n{payload}\n{MARKER}"
    write("docs/report.md", content)
    git("add", "docs/report.md")
    write("docs/report.md")
    run_guard("staged", ok=False)
    git("add", "docs/report.md")
    write("docs/report.md", content)
    run_guard("staged")


@pytest.mark.parametrize("path", [
    "web/src/demo.json", "web/src/cover.webp", "schema/review.json",
    "web/package-lock.json", "web/package.json", "web/tsconfig.json",
])
def test_config_and_pinned_files_are_not_general_storage(path):
    write(path, row(source="synthetic", arbitrary=[1, 2]))
    git("add", "-f", path)
    run_guard("staged", ok=False)


def test_metadata_cannot_hide_payloads_behind_valid_config_keys():
    write("web/tsconfig.json", row(compilerOptions={}, export=[MARKER]))
    git("add", "web/tsconfig.json")
    run_guard("staged", ok=False)


def test_picker_and_review_json_rejected_after_rename_to_source():
    for doc in (
            row(entries=[dict(teamId="X", stage="Pool")], reference=["one"]),
            row(rounds=[dict(key="one", teamId="X")], warnings=[]),
    ):
        write("docs/renamed.md", doc)
        git("add", "docs/renamed.md")
        run_guard("staged", ok=False)


def test_index_symlink_under_an_allowed_name_is_rejected():
    target = git("hash-object", "-w", "--stdin", data=b"README.md")
    git("update-index", "--add", "--cacheinfo", f"120000,{target},docs/link.md")
    run_guard("staged", ok=False)


def test_explicit_stage_is_preflighted_and_never_discovers_extra_files():
    write("README.md")
    write("docs/report.md", row(source="local", rounds=[]))
    write("scout/extra.py")
    for path in ("docs/report.md", ".", "scout", "*.md", ":(glob)*", "../README.md"):
        run_guard("stage", "README.md", path, ok=False)
        assert not git("ls-files")
    write("SOURCE_FILES.txt", "README.md\nSOURCE_FILES.txt\n")
    args = ("--manifest", "SOURCE_FILES.txt")
    assert "README.md" in run_guard("stage", "--dry-run", *args)
    assert not git("ls-files")
    assert "SOURCE_FILES.txt" in run_guard("stage", *args)
    assert git("ls-files").splitlines() == ["README.md", "SOURCE_FILES.txt"]
    run_guard("stage", "scout/extra.py")
    assert "scout/extra.py" in git("ls-files")


def test_install_local_hooks_and_block_a_real_commit_even_after_forced_add():
    assert GUARD.exists()
    write("tools/git_guard.py", GUARD.read_bytes())
    for hook in ("pre-commit", "pre-push"):
        write(".githooks/" + hook, (ROOT / ".githooks" / hook).read_bytes())
    run_guard("install")
    assert git("config", "--local", "--get", "core.hooksPath") == ".githooks"
    write("README.md")
    git("add", "README.md")
    git("commit", "-qm", "Safe")
    write("val/file.zst")
    git("add", "-f", "val/file.zst")
    with pytest.raises(subprocess.CalledProcessError):
        git("commit", "-qm", "Unsafe")
    assert git("rev-list", "--count", "HEAD") == "1"


def commit(path="README.md", contents="Original", message="Change"):
    write(path, contents)
    git("add", "-f", "--", path)
    git("commit", "-qm", message)
    return git("rev-parse", "HEAD")


def test_history_includes_deleted_files_and_non_current_refs():
    commit()
    git("switch", "-qc", "other")
    commit("docs/report.md", row(source="local", rounds=[MARKER]))
    git("rm", "-q", "docs/report.md")
    git("commit", "-qm", "Remove file")
    run_guard("history", ok=False)
    git("switch", "-q", "main")
    run_guard("history")
    run_guard("history", "--all", ok=False)


def test_history_checks_messages_and_refuses_shallow_evidence():
    first = commit()
    commit(message="ghp_" + "s" * 36, contents="Second")
    run_guard("history", ok=False)
    git("switch", "--detach", "-q", first)
    write(".git/shallow", first + "\n")
    run_guard("history", ok=False)


def test_nested_tags_to_an_otherwise_clean_commit_are_checked(monkeypatch):
    commit()
    git("tag", "-a", "-m", row(source="local", rounds=[MARKER]), "inner")
    git("tag", "-a", "-m", "Approved", "outer", "inner")
    git("tag", "-d", "inner")
    assert pre_push(monkeypatch, git("rev-parse", "outer")) == 1


def pre_push(monkeypatch, oid, url=URL, response: object = ..., authenticated=True):
    """Only Git itself is real. No command in this test can contact GitHub."""
    from tools import git_guard

    if response is ...:
        response = PRIVATE.copy()
    command = subprocess.run

    def local_only(args, **kwargs):
        if args[0] == "git":
            return command(args, **kwargs)
        assert args[0] == "gh"
        assert "github.com" in args
        if args[1:3] == ["auth", "status"]:
            if not authenticated:
                raise subprocess.CalledProcessError(1, args, stderr=MARKER.encode())
            return subprocess.CompletedProcess(args, 0, b"")
        assert args[1] == "api" and args[2].lower() in ("repos/example/notes", "repos/kanechiii/shift.gg")
        return subprocess.CompletedProcess(args, 0, json.dumps(response).encode())

    with monkeypatch.context() as patch:
        patch.setattr(subprocess, "run", local_only)
        patch.setattr(sys, "stdin", io.StringIO(
            f"refs/heads/test {oid} refs/heads/test {'0' * 40}\n"
        ))
        return git_guard.main(["pre-push", "origin", url])


def test_private_remote_must_be_verified_for_this_exact_destination(monkeypatch, capsys):
    oid = commit()
    for url in (URL, "git@github.com:example/notes.git", "ssh://git@github.com/example/notes"):
        assert pre_push(monkeypatch, oid, url) == 0
    for bad in (
            "", "git://github.com/example/notes", "https://github.com.invalid/example/notes",
            "https://github.com@example.invalid/example/notes", "file:///tmp/repo",
            "https://github.com/example/notes?foo", "https://github.com/example/notes/../other",
    ):
        assert pre_push(monkeypatch, oid, bad) == 1
    for bad in (
            {}, None, PRIVATE | {"private": False}, PRIVATE | {"visibility": "internal"},
            PRIVATE | {"visibility": "public"}, PRIVATE | {"full_name": "example/other"},
    ):
        assert pre_push(monkeypatch, oid, response=bad) == 1
    assert pre_push(monkeypatch, oid, authenticated=False) == 1
    assert MARKER not in capsys.readouterr().err


def test_only_the_project_repository_may_be_public(monkeypatch):
    oid = commit()
    url = "https://github.com/Kanechiii/shift.gg.git"
    public = {"full_name": "Kanechiii/shift.gg", "private": False, "visibility": "public"}
    assert pre_push(monkeypatch, oid, url, response=public) == 0
    assert pre_push(monkeypatch, oid, url, response=public | {"private": True, "visibility": "private"}) == 0
    # A redirect to another repository, a mixed answer or any other public repository stays blocked.
    for bad in (public | {"full_name": "example/notes"}, public | {"private": True},
                public | {"visibility": "internal"}):
        assert pre_push(monkeypatch, oid, url, response=bad) == 1
    assert pre_push(monkeypatch, oid, response=PRIVATE | {"private": False, "visibility": "public"}) == 1
    # Going public does not relax the content checks.
    commit("meta/games.csv", MARKER)
    assert pre_push(monkeypatch, git("rev-parse", "HEAD"), url, response=public) == 1


def test_pre_push_scans_the_actual_outgoing_tip_and_its_ancestors(monkeypatch):
    commit()
    git("switch", "-qc", "other")
    commit("meta/games.csv", MARKER)
    git("rm", "-q", "meta/games.csv")
    git("commit", "-qm", "Remove")
    tip = git("rev-parse", "HEAD")
    git("switch", "-q", "main")
    assert pre_push(monkeypatch, tip) == 1
    blob = git("rev-parse", "HEAD:README.md")
    assert pre_push(monkeypatch, blob) == 1


@pytest.mark.parametrize('setting', [
    '<env name="API_KEY" value="synthetic-value-0000"/>',
    '<env value="synthetic-value-0000" name="OTHER"/>',
    '<option name="PARAMETERS" value="--root C:/Users/example"/>',
])
def test_ide_settings_must_stay_local(setting):
    path = '.run/Test.run.xml'
    write(path, '<component>' + setting + '</component>')
    git('add', '--', path)
    run_guard('staged', ok=False)


def setup_hooks():
    for name in ('pre-commit', 'pre-push'):
        path = '.githooks/' + name
        write(path, (ROOT / path).read_bytes())
    run_guard('install')
    run_guard('stage', '.githooks/pre-commit', '.githooks/pre-push')


def test_hooks_check_catches_inactive_or_changed_hooks():
    setup_hooks()
    run_guard('hooks')
    git('config', '--local', 'core.hooksPath', 'other')
    run_guard('hooks', ok=False)
    run_guard('install')
    git('config', '--local', 'shiftgg.python', 'missing-python')
    run_guard('hooks', ok=False)
    run_guard('install')
    write('.githooks/pre-push', '#!/bin/sh\nexit 0\n')
    run_guard('hooks', ok=False)


@pytest.mark.parametrize('action', ['remove', 'demote'])
def test_tracked_hooks_must_remain_executable_in_git(action):
    git('config', 'core.filemode', 'false')
    setup_hooks()
    write('tools/git_guard.py', GUARD.read_bytes())
    git('diff', '--cached', '--name-only')
    git('commit', '-qm', 'Install test hooks')
    hook = '.githooks/pre-push'
    if action == 'remove':
        git('rm', '--cached', hook)
    else:
        git('update-index', '--chmod=-x', '--', hook)
    run_guard('staged', ok=False)
    run_guard('hooks', ok=False)
    run_guard('stage', hook)
    run_guard('hooks')


def test_project_tracks_executable_hooks():
    if not (ROOT / '.git').exists():
        pytest.skip('Archive has no Git file modes')
    for name in ('pre-commit', 'pre-push'):
        entry = git('-C', str(ROOT), 'ls-files', '--stage', '--', '.githooks/' + name)
        if entry:
            assert entry.startswith('100755 ')


def test_jetbrains_rules_allow_only_project_source_and_fiction():
    # Exercise the documented pattern syntax in a disposable repository, without reading any inputs.
    write(".gitignore", (ROOT / ".aiignore").read_bytes())
    blocked = [
        "val/file.py", "web/src/.env.ts", "meta/index.csv", "web/src/extract.csv.ts",
        "data/sample.json", "local/README.md", "web/dist/index.html", "tools/report.json",
        "config.env", ".idea/workspace.xml", "web/src/review.json", "web/src/private.jsonl.zst",
        "web/src/logs/raw.ts", "web/test-results/trace.zip", "web/playwright-report/index.html",
        "web/src/note.log.ts", ".venv/site.py", "web/src/cover.webp", ".run/shift.gg Local.run.xml",
        "scout/cache.db.py", "scout/session.duckdb.py", "tests/report.pdf.py", "web/src/token.pem.ts", "prompts/review.md",
    ]
    allowed = ["AGENTS.md", "scout/importer.py", "tests/test_importer.py", "web/src/demo.json",
               "web/src/Review.tsx", "schema/review.json", "web/tests/review.spec.ts",
               "web/src/periods.ts"]
    actual = git("check-ignore", "--no-index", "--", *blocked, *allowed)
    assert set(actual.splitlines()) == set(blocked)


def test_reviewed_jetbrains_rules_are_guarded():
    rules = (ROOT / ".aiignore").read_bytes()
    write(".aiignore", rules)
    git("add", "--", ".aiignore")
    run_guard("staged")
    git("commit", "-qm", "Set reviewed exclusions")
    write(".aiignore", rules + b"!*.csv\n")
    run_guard("staged", ok=False)
    git("add", "--", ".aiignore")
    run_guard("staged", ok=False)
    git("rm", "-f", "--", ".aiignore")
    run_guard("staged", ok=False)


def test_unquoted_round_extract_is_rejected():
    path = "web/src/extract.ts"
    fields = ["map: 'basin'", "side: 'defender'", "inventory: 'with'", "point: " + str([12.5, 40.1]), "second: 3.2"]
    commit(path, "export const rounds = [{ " + ", ".join(fields) + " }]")
    run_guard("staged", ok=False)
    run_guard("history", "--all", ok=False)


def test_review_prompts_are_excluded_from_the_index():
    path = "prompts/plan.md"
    write(path)
    assert git("check-ignore", "--", path) == path
    git("add", "-f", "--", path)
    run_guard("staged", ok=False)


def test_manifest_must_cover_exactly_the_index_even_when_working_copy_is_clean():
    manifest = 'SOURCE_FILES.txt'
    expected = 'README.md\nSOURCE_FILES.txt\n'
    write('README.md')
    write(manifest, expected)
    git('add', '--', 'README.md', manifest)
    run_guard('staged', '--check-manifest')
    for stale in ('SOURCE_FILES.txt\n', expected + 'README.md\n', expected + 'docs/notes.md\n'):
        write(manifest, stale)
        git('add', '--', manifest)
        write(manifest, expected)
        run_guard('staged', '--check-manifest', ok=False)
    git('add', '--', manifest)
    write('docs/extra.md')
    git('add', '--', 'docs/extra.md')
    run_guard('staged', '--check-manifest', ok=False)
    git('rm', '-f', '--cached', '--', manifest)
    run_guard('staged', '--check-manifest', ok=False)


def test_retired_profile_only_accepts_reviewed_history(monkeypatch):
    from hashlib import sha256
    from tools import git_guard

    name = 'tools/retired.xml'
    original = b'<profile version="1.0" />'
    monkeypatch.setitem(git_guard.RETIRED_PROFILES, sha256(name.encode()).hexdigest(),
                        sha256(original).hexdigest())
    git_guard.check_path(name, history_only=True)
    git_guard.check_file(name, original, history_only=True)
    git_guard.check_file('SOURCE_FILES.txt', name.encode(), history_only=True)
    with pytest.raises(git_guard.Blocked):
        git_guard.check_path(name)
    with pytest.raises(git_guard.Blocked):
        git_guard.check_file(name, b'<profile />', history_only=True)
    with pytest.raises(git_guard.Blocked):
        git_guard.check_file('SOURCE_FILES.txt', name.encode())


@pytest.mark.parametrize("path", [
    "web/src/duel.json", "web/src/players.webp", "web/src/portraits.webp", "web/src/zero.woff",
    "web/src/agents.webp", "web/src/atlas.webp", "web/src/decks.webp",
    "assets/brief.webp", "assets/compare.webp", "assets/demo.gif", "assets/operator.webp", "assets/team.webp",
    "assets/jetbrains-workflow.svg", "assets/match-workflow.svg",
    "assets/desktop-badge.svg", "assets/stack-badge.svg",
])
def test_dashboard_asset_requires_the_exact_source_and_path(path):
    image = (ROOT / path).read_bytes()
    write(path, image)
    git("add", path)
    run_guard("staged")
    write(path, image + b"edit")
    git("add", path)
    run_guard("staged", ok=False)
    write(path, image)
    write("web/src/copy.webp", image)
    git("add", "-f", path, "web/src/copy.webp")
    run_guard("staged", ok=False)


def test_previous_demo_pins_only_apply_to_history(monkeypatch):
    import hashlib
    from tools import git_guard

    path = "web/src/agents.webp"
    prior = b"old illustration"
    monkeypatch.setitem(git_guard.PREVIOUS_DEMO, path, hashlib.sha256(prior).hexdigest())
    git_guard.check_file(path, prior, history_only=True)
    with pytest.raises(git_guard.Blocked):
        git_guard.check_file(path, prior)
    with pytest.raises(git_guard.Blocked):
        git_guard.check_file("web/src/decks.webp", prior, history_only=True)
