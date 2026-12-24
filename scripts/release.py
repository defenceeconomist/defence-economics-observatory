#!/usr/bin/env python3
"""Assemble or validate the lightweight Observatory homepage."""

import argparse
from html.parser import HTMLParser
from pathlib import Path
import shutil
from urllib.parse import unquote, urljoin, urlsplit

REPO = Path(__file__).resolve().parents[1]
RELEASE_FILES = ("index.html", "styles.css", "app.js", "adapters.js", "prices.js", "favicon.svg")


ATLAS_PATHS = ("/atlas/", "/atlas-spending/", "/atlas-arms-trade/", "/atlas-deployment/",
               "/atlas-conflict/", "/atlas-terrorism/", "/atlas-migration/")


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = []

    def handle_starttag(self, tag, attrs):
        if tag in {"a", "link", "script", "img", "source"}:
            self.targets.extend(value for key, value in attrs if key in {"src", "href"} and value)


def require_file(root, target):
    path = (root / target.lstrip("/")).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError(f"Missing or unsafe release file: {target}")


def validate(root):
    root = root.resolve()
    for name in RELEASE_FILES:
        require_file(root, name)
    for path in root.rglob("*"):
        if path.is_symlink() or any(part.startswith(".") and part not in {".nojekyll", ".observatory-release.json"}
                                     for part in path.relative_to(root).parts):
            raise ValueError(f"Unsafe deploy path: {path.relative_to(root)}")
        if path.is_file() and path.stat().st_size >= 95_000_000:
            raise ValueError(f"File exceeds the release size limit: {path.relative_to(root)}")
    for page in root.rglob("*.html"):
        links = Links()
        links.feed(page.read_text())
        location = "/" + page.relative_to(root).as_posix()
        for link in links.targets:
            parts = urlsplit(link)
            if parts.scheme or parts.netloc or not parts.path:
                continue
            path = unquote(urlsplit(urljoin(location, link)).path)
            if path.startswith("../") or path == "/":
                continue
            if link == "../atlas/" or path in ATLAS_PATHS:  # Sibling Pages projects on both hosts
                continue
            require_file(root, path)


def assemble(output):
    output = output.resolve()
    if output.exists():
        raise ValueError(f"Choose a new output directory: {output}")
    output.mkdir(parents=True)
    for name in RELEASE_FILES:
        shutil.copyfile(REPO / "site" / name, output / name)
    # Bookmarks from the earlier release used /observatory/atlas/<map>/.
    for target in ATLAS_PATHS:
        slug = target.removeprefix("/atlas-").strip("/") if target != "/atlas/" else ""
        folder = output / "atlas" / slug
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(
            f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Defence Atlas</title>\n'
            f'<script>location.replace("{target}" + location.search + location.hash)</script>\n'
            f'<noscript><meta http-equiv="refresh" content="0;url={target}"></noscript>\n'
            f'</head><body><a href="{target}">Continue to Defence Atlas</a></body></html>\n'
        )
    validate(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["assemble", "validate"])
    parser.add_argument("directory", type=Path)
    parser.add_argument("--workspace", type=Path, help="accepted for compatibility with the local release command")
    args = parser.parse_args()
    try:
        if args.action == "assemble":
            assemble(args.directory)
        else:
            validate(args.directory)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Validated {args.directory}")


if __name__ == "__main__":
    main()
