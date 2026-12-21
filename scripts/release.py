#!/usr/bin/env python3
"""Assemble a static Observatory preview or validate a publishable tree."""

import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
from urllib.parse import unquote, urljoin, urlsplit


REPO = Path(__file__).resolve().parents[1]
WORKSPACE = REPO.parents[2]
MODULES = json.loads((REPO / "modules.json").read_text())
LOCAL_URL = re.compile(r"https?://(?:[\w.-]+\.local|localhost|127\.0\.0\.1)(?=[:/\s\"']|$)", re.I)
ATLAS_MAPS = ("spending", "conflict", "migration")
OBSERVATORY_LINK = '<a href="/">Defence Economics Observatory</a>'


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.targets = []

    def handle_starttag(self, tag, attrs):
        if tag in {"a", "link", "script", "img", "iframe", "source"}:
            self.targets.extend(value for key, value in attrs if key in {"src", "href"} and value)


def require_file(root, target):
    path = (root / target.lstrip("/")).resolve()
    if not path.is_relative_to(root):
        raise ValueError(f"Path escapes the site: {target}")
    if not (path.is_file() or (path / "index.html").is_file()):
        raise ValueError(f"Missing {target}")


def validate(root):
    root = root.resolve()
    require_file(root, "/index.html")
    for path in root.rglob("*"):
        hidden_release_files = {".nojekyll", ".observatory-release.json"}
        if path.is_symlink() or any(
            part.startswith(".") and part not in hidden_release_files
            for part in path.relative_to(root).parts
        ):
            raise ValueError(f"Unsafe deploy path: {path.relative_to(root)}")
        if path.is_file() and path.stat().st_size >= 95_000_000:
            raise ValueError(f"File exceeds the release size limit: {path.relative_to(root)}")
    if (root / "release.json").is_file():
        release = json.loads((root / "release.json").read_text())
        expected = {module["slug"]: module["probe"] for module in MODULES}
        if release.get("modules") != expected:
            raise ValueError("Release manifest differs from modules.json")
        for slug, probe in expected.items():
            require_file(root, f"/{slug}/index.html")
            require_file(root, f"/{slug}/{probe}")
            json.loads((root / slug / probe).read_text())
        fields = {
            "statistics": ("rows",), "prices": ("rows",),
            "suppliers": ("movers",), "monitoring": ("milestones", "metrics"),
            "journal": ("articles",), "evaluations": ("entries",),
            "arms": ("exports", "imports"),
            **{name: ("rows",) for name in ATLAS_MAPS},
        }
        for name, lists in fields.items():
            feed = json.loads((root / "feeds" / f"{name}.json").read_text())
            for field in lists:
                items = feed.get(field)
                if not isinstance(items, list) or not items:
                    raise ValueError(f"Empty or invalid {name} feed: {field}")
                for item in items:
                    if url := item.get("url"):
                        try:
                            require_file(root, unquote(urlsplit(url).path))
                        except ValueError:
                            if not urlsplit(url).path.startswith("/"):
                                raise
        require_file(root, "/atlas/index.html")
    else:
        if {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()} != {
            "index.html", "access-check.json"
        } or json.loads((root / "access-check.json").read_text()) != {"status": "placeholder"}:
            raise ValueError("Expected the access-check placeholder or a complete release")
    for page in root.rglob("*.html"):
        source = page.read_text()
        if LOCAL_URL.search(source):
            raise ValueError(f"Mac-only URL in {page.relative_to(root)}")
        links = Links()
        links.feed(source)
        location = "/" + page.relative_to(root).as_posix()
        for link in links.targets:
            parts = urlsplit(link)
            if not parts.scheme and not parts.netloc and parts.path:
                try:
                    require_file(root, unquote(urlsplit(urljoin(location, link)).path))
                except ValueError as error:
                    if not parts.path.startswith("/"):
                        raise ValueError(f"{location}: {error}") from error


def copy_web_output(source, destination, include=None):
    def copy_entry(entry, target):
        if entry.is_symlink():
            raise ValueError(f"Symlink in module output: {entry}")
        if entry.is_dir():
            shutil.copytree(
                entry, target,
                ignore=shutil.ignore_patterns(".*", "_site", "robots.txt", "sitemap.xml"),
                symlinks=True,
            )
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(entry, target)

    if include is None:
        copy_entry(source, destination)
    else:
        for item in include:
            copy_entry(source / item, destination / item)


def add_navigation(output):
    supplier = output / "supplier-monitor/index.html"
    parliament = output / "parliament-watch/index.html"
    parliament.write_text(parliament.read_text().replace(
        'class="portal" href="/">Mac mini portal', 'class="portal" href="/">Defence Economics Observatory'
    ))
    pages = [supplier, *(output / "dis-toc").glob("*.html")]
    pages.extend(output / "dpe-index" / route for route in (
        "index.html", "topics/index.html", "citations/index.html",
    ))
    for page in pages:
        content = page.read_text()
        if '<div class="top-bar-actions">' in content:
            content = content.replace('<div class="top-bar-actions">',
                                      '<div class="top-bar-actions">' + OBSERVATORY_LINK, 1)
        elif '</nav>' in content:
            content = content.replace('</nav>', OBSERVATORY_LINK + '</nav>', 1)
        else:
            content = re.sub(r'(<body\b[^>]*>)', r'\1' + '<nav aria-label="Observatory">'
                             + OBSERVATORY_LINK + '</nav>', content, count=1)
        page.write_text(content)

    for page in (output / "parliament-watch/briefings").glob("*.html"):
        content = page.read_text()
        if '</nav>' in content:
            page.write_text(content.replace('</nav>', OBSERVATORY_LINK + '</nav>', 1))

    dpe = output / "dpe-index"
    manifest = dpe / "release.json"
    release = json.loads(manifest.read_text())
    for name in list(release["files"]):
        path = dpe / name
        if not path.is_file():
            del release["files"][name]
        elif name in {"index.html", "topics/index.html", "citations/index.html"}:
            with path.open("rb") as handle:
                digest = hashlib.file_digest(handle, "sha256").hexdigest()
            release["files"][name] = {"bytes": path.stat().st_size, "sha256": digest}
    manifest.write_text(json.dumps(release, separators=(",", ":")) + "\n")


def assemble_atlas(workspace, output):
    source = workspace / "defenceeconomist/repos/defence-atlas/hub"
    atlas = output / "atlas"
    home = (REPO / "site/atlas.html").read_text()
    for name in ATLAS_MAPS:
        feed = json.loads((output / "feeds" / f"{name}.json").read_text())
        home = home.replace(f"{{{{{name}_year}}}}", str(int(feed["year"])))
        page = atlas / name / "index.html"
        page.write_text(re.sub(r"https?://[^/'\" ]+/defence-atlas/", "../", page.read_text()))
    (atlas / "index.html").write_text(home)
    shutil.copyfile(source / "hub.css", atlas / "hub.css")
    nav = (source / "nav.js").read_text()
    nav = nav.replace("      ['arms-trade', 'Arms trade'],\n", "")
    nav = nav.replace("link('Observatory', '/observatory/')", "link('Defence Economics Observatory', '/')")
    (atlas / "nav.js").write_text(nav)

    # Keep the spending map independent of the conflict map's deployed files.
    spending = atlas / "spending"
    (spending / "assets").mkdir()
    for name in ("leaflet.css", "leaflet.js", "leaflet-LICENSE.txt"):
        shutil.copyfile(atlas / "conflict/assets" / name, spending / "assets" / name)
    shutil.copyfile(atlas / "conflict/data/world.json", spending / "data/world.json")
    index = spending / "index.html"
    index.write_text(index.read_text().replace("../conflict/assets/", "./assets/"))
    app = spending / "app.js"
    app.write_text(app.read_text().replace("../conflict/data/world.json", "./data/world.json"))


def assemble(workspace, output):
    output = output.resolve()
    if output.exists():
        raise ValueError(f"Choose a new output directory: {output}")
    for module in MODULES:
        source = workspace / module["output"]
        require_file(source.resolve(), "/index.html")
        require_file(source.resolve(), module["probe"])
    output.mkdir(parents=True)
    for module in MODULES:
        source = workspace / module["output"]
        copy_web_output(source, output / module["slug"], module.get("include"))
    assets = REPO / "site"
    shutil.copytree(assets, output, dirs_exist_ok=True, ignore=shutil.ignore_patterns("atlas.html"))
    subprocess.run(
        ["node", str(REPO / "scripts/build-feeds.mjs"), str(output), str(workspace.resolve())],
        check=True,
    )
    add_navigation(output)
    assemble_atlas(workspace, output)
    release = {module["slug"]: module["probe"] for module in MODULES}
    (output / "release.json").write_text(json.dumps({"modules": release}, indent=2) + "\n")
    validate(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["assemble", "validate"])
    parser.add_argument("directory", type=Path)
    parser.add_argument("--workspace", type=Path, default=WORKSPACE)
    args = parser.parse_args()
    try:
        if args.action == "assemble":
            assemble(args.workspace, args.directory)
        else:
            validate(args.directory)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"{error}\n")
    print(f"Validated {args.directory}")


if __name__ == "__main__":
    main()
