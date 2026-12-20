#!/usr/bin/env python3
"""Publish the lab's built introduction and model guide in the Observatory."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAB_SITE = ROOT.parents[1] / "defenceeconomist/repos/game-theory/site"
DESTINATION = ROOT / "site/game-theory"
LAB_LINKS = {
    "progress.html": "/conflict-lab/",
    "research.html": "/conflict-lab/research.html",
    "simulator.html": "/conflict-lab/simulator.html",
    "docs/research/models-explained.html": "/conflict-lab/docs/research/models-explained.html",
    "docs/research/qlearning.html": "/conflict-lab/docs/research/qlearning.html",
}


def main():
    pages = {}
    for name in ("index.html", "models.html"):
        content = (LAB_SITE / name).read_text()
        pages[name] = re.sub(r'href="(/)">Portal</a>|href="([^"]+)"', rewrite_link, content)
        pages[name] = pages[name].replace(
            '<a href="/observatory/">Observatory</a>',
            '<a href="reading/">Papers and notes</a><a href="/observatory/">Observatory</a>',
            1,
        )
    for name in ("styles.css", "guide.css"):
        pages[name] = (LAB_SITE / name).read_text()
    DESTINATION.mkdir(exist_ok=True)
    for name, content in pages.items():
        (DESTINATION / name).write_text(content)


def rewrite_link(match):
    if match[1]:
        return 'href="/observatory/">Observatory</a>'
    return rewrite_href(match[2])


def rewrite_href(address):
    path, separator, fragment = address.partition("#")
    if path in LAB_LINKS:
        address = LAB_LINKS[path] + separator + fragment
    elif path == "index.html":
        address = "./" + separator + fragment
    elif path not in ("", "models.html", "styles.css", "guide.css") and not path.startswith("https://"):
        raise ValueError(f"Review new guide link before publishing: {address}")
    return f'href="{address}"'


if __name__ == "__main__":
    main()
