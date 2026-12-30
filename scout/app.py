"""Serve one chosen match folder to the desktop window. Prints only the port."""
import os
from pathlib import Path
import sys
from threading import Thread

from .catalog import Catalog
from .period import in_period
from .places import Places, default_path
from .serve import INPUT_ERRORS, make_server

# Exit codes shared with desktop/main.cjs.
CLOSED = 3
UNREADABLE = 4


def main(argv=None):
    folders = sys.argv[1:] if argv is None else argv
    if len(folders) != 1 or 'CI' in os.environ or 'GITHUB_ACTIONS' in os.environ:
        return 2
    if not in_period():
        return CLOSED
    try:
        root = Path(folders[0])
        if not root.is_absolute():
            return UNREADABLE
        server = make_server(None, port=0, catalog=Catalog(root), places=Places(default_path()))
    except INPUT_ERRORS + (RuntimeError,):
        # Never pass on details. They can include local paths or records.
        return UNREADABLE
    with server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        print(server.server_port, flush=True)
        # The window holds this pipe open. It closes on exit, even after a crash.
        sys.stdin.read()
        server.shutdown()
        worker.join()
    return 0


if __name__ == '__main__':
    sys.exit(main())
