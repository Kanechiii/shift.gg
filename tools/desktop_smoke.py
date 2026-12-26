"""Check one packaged app with fictional inputs. Pass the path of its executable."""
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from tools.profile_backend import prepare_fictional

ROOT = Path(__file__).resolve().parents[1]


def main():
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_file():
        raise SystemExit('Pass the path of a packaged shift.gg executable.')
    node = shutil.which('node')
    if not node:
        raise SystemExit('Install Node.js before testing a packaged app.')
    with TemporaryDirectory(prefix='shift-gg-fiction-') as scratch:
        folder, empty = Path(scratch).resolve() / 'matches', Path(scratch).resolve() / 'empty'
        folder.mkdir()
        empty.mkdir()
        prepare_fictional(folder)
        subprocess.run([node, str(ROOT / 'desktop' / 'smoke.cjs'),
                        str(Path(sys.argv[1]).resolve()), str(folder), str(empty)], check=True, timeout=240)
    print('The packaged app passed.')


if __name__ == '__main__':
    main()
