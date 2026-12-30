"""Run the picker on generated inputs only, for the browser integration test."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Thread

from scout.catalog import Catalog
from scout.period import in_period
from scout.places import Places
from scout.serve import make_server
from tools.profile_backend import prepare_fictional


def main():
    if len(sys.argv) != 1:
        raise SystemExit('The fictional test server accepts no arguments.')
    if not in_period():
        print('closed', flush=True)
        return
    with TemporaryDirectory(prefix='shift-gg-fiction-') as folder:
        root = Path(folder).resolve()
        ids = prepare_fictional(root)
        catalog = Catalog(root)
        oldest = root / 'val' / f'events_{ids[0]}_grid.jsonl.zst'
        missing = oldest.rename(root / 'unavailable')
        with make_server(None, port=0, catalog=catalog, places=Places(root / 'names' / 'places.json')) as server:
            worker = Thread(target=server.serve_forever, args=(0.05,), daemon=True)
            worker.start()
            try:
                print(server.server_port, flush=True)
                if sys.stdin.readline().strip() == 'restore':
                    missing.rename(oldest)
                    print('ready', flush=True)
                    sys.stdin.readline()
            finally:
                server.shutdown()
                worker.join()


if __name__ == '__main__':
    main()
