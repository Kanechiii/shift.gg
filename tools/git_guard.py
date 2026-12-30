"""Local-only source checks, except the pre-push GitHub destination check.

Run from the repository root. Review staged names and diffs yourself too.
Detection of pasted material is heuristic and hooks can be bypassed.
"""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from xml.etree import ElementTree

# The one repository its owner chose to publish. Every other destination must be private.
PUBLIC = "kanechiii/shift.gg"
HOOKS = (".githooks/pre-commit", ".githooks/pre-push")
PINS = {
    # Permit only these complete run profiles, never general npm or environment fields.
    ".run/shift.gg DataGrip.run.xml": "c74b52eb90e75ad8359d64a0df23149702d48fd65a31e5fe7717100acd1bca29",
    ".run/shift.gg Qodana.run.xml": "2eab8571c0f2304deee6080d3c2091701e7c6ba9c5398999397ebe69647c8c96",
    ".run/shift.gg Review Checks.run.xml": "2d4e95b9824b770ef37b43fd8349f55bded267ab7fcfd18c6563f41ecd147161",
    ".run/shift.gg Review Lab.run.xml": "e75ba496f9b54758baefe460e430cb5b33f23d0ec8e51500ebd9e2f67759d7c0",
    ".run/shift.gg Web Build.run.xml": "132a8f63e538493329cd5a720eff1419d6ec25037f5df841847675dd8a00b3b6",
    ".run/shift.gg Web Tests.run.xml": "0a3fe1531e80835d92e5957f2014e408440449fe88282e9604e06e5854e06195",
    ".aiignore": "71b4e2f573b1cb4512e6195b30fba594a94fdd7844f6327271dbb3a08cc0e673",
    "assets/brief.webp": "9fa33daa80f978d40118baaeac2d40bc61f533d864f452ee513b9ee8ef46e019",
    "assets/compare.webp": "997d900047aa63095592f8afdb2cb68eb11e8d460ef7485f74c368cd5acc0b29",
    "assets/demo.gif": "a8953c5fda6ef85df965b3af7e1f2479bebdf81d44bd4d19a709b89ad5eed492",
    "assets/desktop-badge.svg": "9ed73d9283660e889dd2ed420100a9d67d2d67032a53fa575e4907cce7d9840c",
    "assets/jetbrains-workflow.svg": "0aa42060975286ecfb2ed82aa4ccfa6e1c09ba5a6aea180e3ae93d49333a7123",
    "assets/match-workflow.svg": "6831e4c75c5e4500799b768a1c69ff718da5dd7e0c193de52dd3077dbcc31cbd",
    "assets/operator.webp": "2deb0e104367777391cf1af49888f43c06116dd624afb44262794ca1a573bbc6",
    "assets/habits.webp": "eb8e0b8003425b5cce2216023247547722e1a34962fb2d285d2bde943408515f",
    "assets/utility.webp": "38d217aab452cf9e55d742d264ba16e6d7d1a0e7bc965fa8480931e7f2b95111",
    "assets/stack-badge.svg": "3d33b621eebfc8f3aa170f1088327f1a326fd32176dc4b4dcdf69981399ccd99",
    "assets/team.webp": "1d011ec12777a95e296480643b5b305c233735b0f88e2bfd06b4903d6be22bb4",
    "desktop/icon.png": "628bbc2706e5167db8f2692a3bef4e2c257bc8c1c74028e6928aafba6868d89f",
    "web/src/demo.json": "c2804cbf43903f1a6fce25ffa19163219bc7935b84e8feab1d734642bf5d767b",
    "web/src/agents.webp": "7d41b937693d20a6c4613b24626340d64c94494d3fdb98d66c9331a8e179613c",
    "web/src/atlas.webp": "d01545be0d684bb21f2d01d98ec418bdaf8bb81d0ad447112b5570afc38d7bab",
    "web/src/cover.webp": "c6dc105d9d7ad4ec746d560a7ec97d18cb7dae8998bc9b34a5dafdea73aa5381",
    "web/src/decks.webp": "631f17920b6950588f29f4501114add21b2ccf61fffd304fdd5b4dcd354ca5fa",
    "web/src/duel.json": "89288d7a007eaba34bece5eefa18e7389f8b07baa542de610d54f5ba65d85845",
    "web/src/players.webp": "f8f5458ffc9ed39f46cdfca507e5f59d938248576504a82d3913d8a9554b84b1",
    "web/src/portraits.webp": "4b63e72a1344cee437e00bdf4e79f1fe276cc2dd6b2186ae919ce97ac89beeb4",
    "web/src/splash.webp": "e487e16cca120bdea043cd1e877b94d3f6b5c3125a80247fa56e12b03cac691b",
    "web/src/zero.woff": "3c1691ad8b640eec745a092a3ebaddad0fde943aa966a11839553417e98b0879",
}
# Previous reviewed versions are valid only in historical trees.
PREVIOUS_DEMO = {
    "assets/team.webp": "b392dbf694c2736fb85e45ed9441c9b8c72ff5c97a1437e1bc5d834f5d70b880",
    "assets/operator.webp": "49e58f824ba8bd02b40cc449217b15f971b91b4b34946a660e1e320616bab659",
    "assets/compare.webp": "66dd5b45567af412ea41fbf878b275730b3225e80e3bb43c28f639800c480043",
    "web/src/agents.webp": "9159212f903bb2989d08f6bb0d7193bc81c0d032a41b53e779d2df77575db6da",
    "web/src/duel.json": "5b4c84ebc8c51ec8afd7455e0cdbc7e4218a92d0efa2399761a7c1076361762b",
}
RETIRED_ARTWORK = {
    "assets/download.svg": "9bb13ab09777aa397c3b20d2e6d8bf2734465e9380032b3f8cb9b4afd2574ae9",
    "assets/placement.svg": "12eadf8d940dc318cbcb35cab8ab65021739178bc80942e04285460fd7b3af27",
    "assets/shift.svg": "82ff0dad60ff79c05121849b83ffe5bbe41ca329c9d5f36be4d1d514c45ac458",
    "assets/walkthrough.svg": "4bbf6c4aabb4646e46b669192a312ffc0d1d62d9ff03f944f9225ef10b797eeb",
    "assets/workflow.svg": "8cfaf117293dfdb1e5b975649e611381577571a753df3abebbe2d2406a53f40b",
}
# During history checks only, retain exact path and content SHA-256 pairs for
# the pre-migration IDE profiles. Neither the old paths nor edited copies may
# enter the index. The manifest in each older tree uses those same paths.
RETIRED_PROFILES = {
    # shift.gg DataGrip.run.xml
    "4db041ee127048c2a106eef93457d3afce21b57dd7cf33bd06350b9e4d8e6062":
        "778fc133389f12e86081483084363936957381c8f20db1ff3c85871b9d4f52f7",
    # shift.gg Qodana.run.xml
    "23ef7fb8ed356bba97cb358a87b9eccbbf00166d8def8e0052249d62eb511a6d":
        "6051a84e429f46b0227e46d37bf47b7a75054e0e166644088a981655ff87aa40",
    # shift.gg Review Lab.run.xml
    "5d34858809cbaf9b66bf19cbf9ad2b2edbb1fce58a7ac9cb3159074ef69b6e22":
        "b882c05665cfb4ad6f958d583623557ab73868dbc967ecd2f1cd68d43167de82",
    # shift.gg Web Build.run.xml
    "c1d495c23f528dd6d7f4a35eb8f37c50352685703d9114f89500dee9288a5f1e":
        "cd81744c3db87709f707a3113a202f000296f84d95332c9ec9d2f847acd5c2ec",
    # shift.gg Web Tests.run.xml
    "c04328eda28e7cef4c538ce3a14bf684c5345c64b707e314184158c718e43d3f":
        "5167ec0bd0d70b8b1773a7cab675c5efad29cf35d54a0e3a89940b8c9375cd10",
    # shift.gg.xml
    "d30d163c1f7e8eddef4005e6b79ace8594defcf31fbb6a7fec3244dace3c4961":
        "d7207e3d41cfd6711eac16acde14ac3b8fad352babec5d9c3bc508757a7fde2d",
}
# Required and optional top-level fields in the few editable JSON files.
CONFIG = {
    "schema/review.json": ({"type", "properties", "required"}, {"additionalProperties", "$schema", "$defs"}),
    "desktop/package.json": (
        {"name", "version", "private", "description", "author", "license", "homepage", "desktopName", "main",
         "scripts", "devDependencies", "build"}, set()),
    "desktop/package-lock.json": ({"lockfileVersion", "packages"}, {"name", "version", "requires"}),
    "web/package.json": ({"name", "private", "scripts", "dependencies"}, {"version", "type", "devDependencies"}),
    "web/package-lock.json": ({"lockfileVersion", "packages"}, {"name", "version", "requires"}),
    "web/tsconfig.json": ({"compilerOptions"}, {"include", "exclude", "files", "extends", "references"}),
}
FILES = {
    ".gitignore", ".gitattributes", "README.md", "AGENTS.md", "AI_SHOWCASE.md",
    "SETUP.md", "SOURCE_FILES.txt", "LICENSE", "VERIFICATION.md", "THIRD_PARTY_NOTICES.txt",
    "requirements.txt", "requirements-dev.txt", "requirements-desktop.txt", ".github/pull_request_template.md",
    ".github/workflows/guard.yml", ".github/workflows/desktop.yml", ".github/workflows/pages.yml",
    "desktop/main.cjs", "desktop/smoke.cjs",
    "tools/shift.gg.xml", "web/index.html",
    "web/playwright.config.ts", "web/vite.config.ts", *HOOKS, *CONFIG, *PINS,
}
SOURCE = re.compile(
    r"(?:scout|tests|tools)/[a-zA-Z_]\w*\.py"
    r"|(?:docs|prompts)/[a-zA-Z0-9_][\w-]*\.md"
    r"|\.run/[a-zA-Z0-9][\w .-]*\.run\.xml"
    r"|web/(?:src/[\w.-]+\.(?:tsx?|css)|tests/[\w.-]+\.tsx?)", re.ASCII,
)
UNSAFE_NAME = re.compile(
    r"/(?:\.|(?:AGENTS|README|LICENSE[^/]*)\.md$)|\.\."
    r"|\.(?:csv|jsonl?|tsv|zst|parquet|sqlite\w*|log|zip|duckdb|env|db|pdf|key|pem)\.", re.I,
)
# Match material embedded in otherwise approved source, even in commit messages.
STARTER = re.compile(
    r"\bGRID\s+Data\s+Starter\b|Instructions\s+for AI coding agents and assistants working with the"
    r"|Data License\s*\(Proprietary\s*[-–—]\s*All Rights Reserved\)", re.I,
)
CREDENTIALS = re.compile(
    r"-----BEGIN (?:\w+ )*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk-)[\w-]{16,}"
    r"|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|https?://[^/\s@]+:[^/\s@]+@"
    r"|\bauthorization\s*:\s*(?:bearer|basic)\s+[\w./+=-]{8,}"
    r"""|(?:password|secret|token|api[_-]?key|access[_-]?key)\b['"]?\s*[:=]\s*['"]?[\w./+=-]{8,}""",
    re.I,
)
BINARY = re.compile(
    r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|[a-zA-Z0-9+/=]{512,}|version https://git-lfs\.github\.com/spec/v1"
)
# Look for literal values rather than mere mentions of fields in import code.
RECORD = re.compile(
    r"\bpoint\s*:\s*\[\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*,\s*[+-]?(?:\d|\.\d)|"
    r"""\b(?:grid_event_id|in_grid|seriesState|includesFullState|interpolated)['"]?\s*:\s*"""
    r"""(?:['"\d]|\{(?!\s*})|true|false|null)|"""
    r"""['"]type['"]\s*:\s*['"](?:grid|series|game|round|player|team)-!?[\w-]+['"]|"""
    r"""\b(?:series_?id|game_?id|player_?id|match)['"]?\s*:\s*['"]?\d{4,}|"""
    r"""\boccurredAt['"]?\s*:\s*['"]\d{4}-|['"]source['"]\s*:\s*['"]local['"]|"""
    r"""['"](?:team_?id|inventory)['"]\s*:\s*['"\d]|['"](?:rounds|events|entries)['"]\s*:\s*\[\s*[{\]]|"""
    r"""['"]point['"]\s*:\s*\[\s*-?\d""",
    re.I,
)
COLUMNS = set("""
    seriesid series_id gameid game_id playerid player_id grid_event_id team1_name team2_name
    session_valid match team game round side inventory agent ability point casts patch
    occurredat occurred_at in_grid quality events key event stage teamid team_id date maps
""".split())


class Blocked(Exception):
    """Only fixed, non-sensitive explanations belong here."""


def git(*args: str, data: bytes = b"") -> bytes:
    env = dict(os.environ, GIT_NO_REPLACE_OBJECTS="1", GIT_NO_LAZY_FETCH="1")
    return subprocess.run(
        ["git", *args], input=data, check=True, capture_output=True, env=env,
    ).stdout


def retired_pin(path: str) -> str | None:
    if path.endswith(".xml"):
        return RETIRED_PROFILES.get(hashlib.sha256(path.encode()).hexdigest())
    return RETIRED_ARTWORK.get(path)


def check_path(path, *, history_only=False):
    if retired_pin(path):
        if history_only:
            return
        raise Blocked("Use the current profile or artwork paths.")
    if path not in FILES and (not SOURCE.fullmatch(path) or UNSAFE_NAME.search(path)):
        raise Blocked("Path outside the source allowlist.")


def check_text(text: str) -> None:
    if BINARY.search(text):
        raise Blocked("Binary, encoded data or LFS pointer.")
    if STARTER.search(text):
        raise Blocked("Possible copy of organizer material.")
    if CREDENTIALS.search(text):
        raise Blocked("Possible credential.")
    if RECORD.search(text):
        raise Blocked("Possible event, supplement, index or extracted review.")
    for line in text.splitlines():
        cells = re.split(r"[,;\t|]", line.strip().strip("|").lower())
        if len(cells) >= 3 and re.fullmatch(r"\w[\w -]*", cells[0].strip(" '\"")):
            if len(COLUMNS.intersection(c.strip(" '\"") for c in cells)) >= 3:
                raise Blocked("Possible table of extracted data.")


def check_file(path: str, data: bytes, *, history_only=False) -> None:
    pin = PINS.get(path) or (retired_pin(path) if history_only else None)
    if pin:
        # Git can check out the same shared profile with Windows line endings.
        if path.startswith(".run/"):
            data = data.replace(b"\r\n", b"\n")
        digest = hashlib.sha256(data).hexdigest()
        if digest != pin and not (history_only and PREVIOUS_DEMO.get(path) == digest):
            raise Blocked("A reviewed file has changed. Check the pinned source.")
        return
    text = data.decode("utf-8-sig")
    check_text(text)
    if path.startswith(".run/"):
        try:
            root = ElementTree.fromstring(text)
        except ElementTree.ParseError:
            raise Blocked("Invalid IDE configuration.") from None
        for element in root.iter():
            if (element.tag not in {"component", "configuration", "module", "option", "method"}
                    or (element.text or "").strip() or (element.tail or "").strip()
                    or (element.tag == "option" and
                        (set(element.attrib) != {"name", "value"} or element.get("value") not in {
                            "", "--demo", "true", "false", "$PROJECT_DIR$", "scout.serve", "tools.verify"}))):
                raise Blocked("Keep IDE environment and machine-specific options private.")
    if path in CONFIG:
        value = json.loads(text)
        required, optional = CONFIG[path]
        if not isinstance(value, dict) or not required <= value.keys() <= required | optional:
            raise Blocked("Unexpected configuration format.")
    if path == "SOURCE_FILES.txt":
        for name in text.splitlines():
            check_path(name, history_only=history_only)


def size_limit(path):
    # The README recording is pinned, so only that exact file can use the larger limit.
    return {"web/src/cover.webp": 16 * 1024 * 1024, "assets/demo.gif": 4 * 1024 * 1024}.get(path, 512 * 1024)


def entries(raw: bytes, *, index: bool = False):
    """Decode NUL-delimited ls-files --stage or ls-tree -r records."""
    for record in raw.split(b"\0"):
        if not record:
            continue
        meta, name = record.split(b"\t", 1)
        mode, second, third = meta.split()
        if mode not in (b"100644", b"100755") or (third != b"0" if index else second != b"blob"):
            raise Blocked("Symlink, submodule, unresolved merge or non-file.")
        path = name.decode("ascii")
        check_path(path, history_only=not index)
        yield path, second if index else third


def check_blobs(files, *, history_only=False):
    # Check each distinct (path, object) pair. Read sizes before materializing
    # content, so even a forced add of a large data file fails cheaply.
    todo = sorted(set(files))
    for start in range(0, len(todo), 32):
        batch = todo[start:start + 32]
        query = b"".join(oid + b"\n" for _, oid in batch)
        headers = git("cat-file", "--batch-check", data=query).splitlines()
        for (path, oid), header in zip(batch, headers, strict=True):
            found, kind, size = header.split()
            if found != oid or kind != b"blob" or int(size) > size_limit(path):
                raise Blocked("Missing or oversized source blob.")
        stream = io.BytesIO(git("cat-file", "--batch", data=query))
        for (path, _), header in zip(batch, headers, strict=True):
            if stream.readline() != header + b"\n":
                raise Blocked("Cannot verify object.")
            data = stream.read(int(header.split()[-1]))
            # Earlier revisions shipped reviewed prompt files and a different exclusion list.
            if history_only and path == ".aiignore" and hashlib.sha256(data).hexdigest() == (
                    "eea1bfe7929d36bbc418c7ad0dc98cade9ccf8997338c77e0e6fccd72fe0d257"):
                pass
            else:
                if not history_only and path.startswith("prompts/"):
                    raise Blocked("Keep review prompts out of the index.")
                check_file(path, data, history_only=history_only)
            if stream.read(1) != b"\n":
                raise Blocked("Incomplete object.")


def hook_modes():
    records = git("ls-files", "--stage", "-z", "--", *HOOKS).split(b"\0")[:-1]
    if (len(records) != len(HOOKS) or
            any(not item.startswith(b"100755 ") or b" 0\t" not in item for item in records)):
        raise Blocked("Both Git hooks must be tracked as executable files.")


def hooks():
    hook_modes()
    if git("config", "--get", "core.hooksPath").strip() != b".githooks":
        raise Blocked("Unexpected hook directory. Run the install command.")
    runner = Path(os.fsdecode(git("config", "--local", "--get", "shiftgg.python").strip()))
    if runner != Path(sys.executable) or not runner.is_file():
        raise Blocked("Reinstall the hooks with the active project interpreter.")
    for hook in HOOKS:
        content = read_local(hook)
        if (content != git("show", ":" + hook) or not content.startswith(b"#!/bin/sh\n")
                or (os.name != "nt" and not os.access(hook, os.X_OK))):
            raise Blocked("Hook is inactive or differs from the staged source.")
    print("Both Git hooks use the project interpreter and match the executable index entries.")


def staged(show=True, *, preflight=False, check_manifest=False):
    names = git("diff", "--cached", "--name-only", "-z", "--no-renames", "--no-ext-diff")
    indexed = dict(entries(git("ls-files", "--stage", "-z"), index=True))
    check_blobs(indexed.items())
    if check_manifest:
        if "SOURCE_FILES.txt" not in indexed:
            raise Blocked("Missing staged source manifest.")
        listed = git("show", ":SOURCE_FILES.txt").decode("utf-8-sig").splitlines()
        if sorted(listed) != sorted(indexed):
            raise Blocked("The staged source manifest must list every indexed file exactly once.")
        print(f"Verified {len(indexed)} source manifest entries against the index.")
    if git("diff", "--cached", "--name-only", "--diff-filter=D", "--no-renames", "--", ".aiignore"):
        raise Blocked("Keep the JetBrains exclusions in the project.")
    if not preflight and git("ls-files", "--", ".aiignore"):
        check_file(".aiignore", read_local(".aiignore"))
    if not preflight and git("diff", "--cached", "--name-only", "--diff-filter=DMRT", "--", *HOOKS):
        hook_modes()
    if show:
        print("Checked staged source files")
        for name in names.split(b"\0"):
            if name:
                print(name.decode("ascii"))


def read_local(path: str) -> bytes:
    check_path(path)
    file = Path(path)
    if (any(p.is_symlink() or p.is_junction() for p in (file, *file.parents))
            or not file.is_file() or file.stat().st_size > size_limit(path)):
        raise Blocked("Expected an ordinary local source file.")
    return file.read_bytes()


def stage(paths, manifest, dry_run):
    if bool(paths) == bool(manifest):
        raise Blocked("Supply reviewed file paths or --manifest SOURCE_FILES.txt.")
    if manifest:
        paths = read_local(manifest).decode("utf-8-sig").splitlines()
    if not paths or len(paths) != len(set(paths)):
        raise Blocked("Empty or duplicate file list.")
    staged(show=False, preflight=True)
    for path in paths:
        if path.startswith("prompts/"):
            raise Blocked("Keep review prompts out of the index.")
        check_file(path, read_local(path))
    add = ("--literal-pathspecs", "add")
    git(*add, "--dry-run", "--", *paths)
    if dry_run:
        print("Reviewed paths for staging", *paths, sep="\n")
        return
    git(*add, "--", *paths)
    for hook in HOOKS:
        if hook in paths:
            git("update-index", "--chmod=+x", "--", hook)
    staged()


def install():
    for hook in HOOKS:
        read_local(hook)
        path = Path(hook)
        path.chmod(path.stat().st_mode | 0o111)
    # Git Bash can invoke this exact interpreter even when python is a Store alias.
    git("config", "--local", "shiftgg.python", Path(sys.executable).as_posix())
    git("config", "--local", "core.hooksPath", ".githooks")
    print("Installed local pre-commit and pre-push checks.")


def history(tips):
    if git("rev-parse", "--is-shallow-repository").strip() != b"false":
        raise Blocked("Complete history is required. Use a full clone.")
    grafts = Path(os.fsdecode(git("rev-parse", "--git-path", "info/grafts").strip()))
    if grafts.exists():
        raise Blocked("Cannot verify grafted history.")
    for tip in tips:
        # rev-list would silently skip refs pointing directly to blobs or trees.
        git("rev-parse", "--verify", "--end-of-options", tip + "^{commit}")
        while git("cat-file", "-t", tip).strip() == b"tag":
            tag = git("cat-file", "tag", tip).decode()
            check_text(tag)
            tip = tag.split("\n", 1)[0].removeprefix("object ")
    commits = git("rev-list", *tips, "--").decode("ascii").splitlines()
    files = set()
    for commit in commits:
        check_text(git("cat-file", "commit", commit).decode().partition("\n\n")[2])
        files.update(entries(git("ls-tree", "-r", "-z", commit)))
    check_blobs(files, history_only=True)
    print(f"Checked {len(commits)} commits including deleted files.")


def check_destination(url):
    match = re.fullmatch(
        r"(?:https://github\.com/|ssh://git@github\.com/|git@github\.com:)"
        r"([A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}?)(?:\.git)?/?", url,
    )
    if not match or match[1].split("/")[1] in {".", ".."}:
        raise Blocked("Only direct GitHub HTTPS or SSH destinations are allowed.")
    repo = match[1]

    def gh(*args: str) -> bytes:
        return subprocess.run(
            ["gh", *args, "--hostname", "github.com"], check=True,
            capture_output=True, stdin=subprocess.DEVNULL, timeout=20,
            env=dict(os.environ, GH_PROMPT_DISABLED="1"),
        ).stdout

    try:
        gh("auth", "status")
        result = json.loads(gh("api", "repos/" + repo))
    except (OSError, subprocess.SubprocessError, ValueError):
        raise Blocked("Cannot verify destination. Check gh auth status for github.com.") from None
    name = str(result.get("full_name")).lower() if isinstance(result, dict) else ""
    state = (result.get("private"), result.get("visibility")) if name == repo.lower() else None
    if state != (True, "private") and not (name == PUBLIC and state == (False, "public")):
        raise Blocked("The exact GitHub repository must be private or the published project.")


def pre_push(url):
    tips = set()
    for line in sys.stdin:
        _, oid, _, old = line.split()
        if not all(re.fullmatch(r"[0-9a-f]{40}(?:[0-9a-f]{24})?", sha) for sha in (oid, old)):
            raise Blocked("Unrecognized ref update.")
        if oid.strip("0"):  # Deletions have no outgoing objects.
            tips.add(oid)
    if tips:
        history(tips)
    check_destination(url)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    modes.add_parser("install")
    modes.add_parser("hooks")
    modes.add_parser("staged").add_argument("--check-manifest", action="store_true")
    modes.add_parser("history").add_argument("--all", action="store_true")
    add = modes.add_parser("stage")
    add.add_argument("--dry-run", action="store_true")
    add.add_argument("--manifest", choices=["SOURCE_FILES.txt"])
    add.add_argument("paths", nargs="*")
    push = modes.add_parser("pre-push")
    push.add_argument("remote")
    push.add_argument("url")
    args = parser.parse_args(argv)
    try:
        if git("rev-parse", "--show-prefix").strip():
            raise Blocked("Run from the repository root.")
        if args.mode == "install":
            install()
        elif args.mode == "hooks":
            hooks()
        elif args.mode == "staged":
            staged(check_manifest=args.check_manifest)
        elif args.mode == "stage":
            stage(args.paths, args.manifest, args.dry_run)
        elif args.mode == "history":
            tips = {"HEAD"}
            if args.all:
                tips.update(git("for-each-ref", "--format=%(objectname)").decode().splitlines())
            history(tips)
        else:
            pre_push(args.url)
        return 0
    except Blocked as error:
        print("Source check blocked.", error, file=sys.stderr)
    except (OSError, subprocess.SubprocessError, ValueError, RecursionError):
        print("Source check blocked. Git or content verification failed.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
