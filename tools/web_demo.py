"""Prepare the fictional page for a public website. Accepts no arguments and publishes nothing."""
from html.parser import HTMLParser
from pathlib import Path
import shutil
import sys

from scout import demo

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / 'web' / 'dist' / 'index.html'
SITE = ROOT / 'build' / 'site'
# Everything is inline. No connect-src means the page cannot request or send anything.
POLICY = ('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
          "script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; "
          "base-uri 'none'; form-action 'none'\">")

# The app names its source in the brief and the match picker. A public page says it on every view.
LABEL = """<style>
header .brand { position: relative; }
header .brand::after {
  content: 'Fictional data'; padding: 2px 8px; border: 1px solid var(--sg-border-control);
  border-radius: 999px; color: var(--sg-text-secondary); font-size: 12px; font-weight: 600;
  line-height: 1.4; letter-spacing: 0; white-space: nowrap;
}
@media (max-width: 760px) {
  header .brand::after { position: absolute; top: 100%; left: 0; padding: 0; border: 0; }
}
</style>"""


class _Page(HTMLParser):
    """Reject the switches for match data, and any file outside the page."""

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        name = values.get('name') or ''
        if tag == 'meta' and name.endswith(('-source', '-picker')):
            raise ValueError('This page is prepared for match data.')
        if tag == 'link' or tag in {'script', 'img', 'iframe'} and 'src' in values:
            raise ValueError('The page must not load another file.')


def build(page: Path = PAGE, site: Path = SITE) -> Path:
    demo.verify(page)
    html = page.read_text(encoding='utf-8')
    if html.count('<head>', 0, 4096) != 1 or '</head>' not in html:
        raise ValueError('Unexpected page structure.')
    parser = _Page()
    parser.feed(html)
    parser.close()
    # Start empty so nothing left in the folder can be published with the page.
    if site.exists():
        shutil.rmtree(site)
    site.mkdir(parents=True)
    result = site / 'index.html'
    start, end = html.split('</head>', 1)
    # The label follows the app's own styles, which it reuses.
    html = start.replace('<head>', '<head>' + POLICY, 1) + LABEL + '</head>' + end
    result.write_text(html, encoding='utf-8', newline='\n')
    return result


def main():
    if len(sys.argv) != 1:
        raise SystemExit('This command accepts no arguments.')
    try:
        build()
    except (OSError, ValueError):
        raise SystemExit('Demo page not ready. Run npm --prefix web run build first.') from None
    print('Fictional page ready in build/site. Nothing was published.')


if __name__ == '__main__':
    main()
