#!/usr/bin/env python3
"""Build and replace the Observatory subtree in defenceeconomist.github.io."""

import argparse
import json
from pathlib import Path
import shutil
import tempfile

from release import WORKSPACE, assemble


BASE = "/observatory"
ROUTES = {
    "feeds": "feeds", "parliament-watch": "parliament-watch",
    "supplier-monitor": "supplier-monitor", "stockmonitor": "supplier-monitor",
    "dis-toc": "dis-toc", "atlas": "atlas", "dpe-index": "dpe-index",
    "dpe": "dpe-index",
}


def prefix(value):
    if value == "/":
        return BASE + "/"
    if value.startswith(BASE + "/"):
        return value
    if value == "/defence-atlas/":
        return BASE + "/atlas/"
    for route, target in ROUTES.items():
        if value == f"/{route}/" or value.startswith(f"/{route}/"):
            return f"{BASE}/{target}/" + value[len(f"/{route}/"):]
    return value


def rewrite_file(path):
    text = path.read_text()
    for route, target in ROUTES.items():
        for quote in ('"', "'", "`"):
            text = text.replace(f"{quote}/{route}/", f"{quote}{BASE}/{target}/")
    for quote in ('"', "'", "`"):
        text = text.replace(f"{quote}/defence-atlas/{quote}", f"{quote}{BASE}/atlas/{quote}")
    text = text.replace('href="/"', f'href="{BASE}/"')
    text = text.replace("href='/'", f"href='{BASE}/'")
    path.write_text(text)


def rewrite_feeds(root):
    for path in (root / "feeds").glob("*.json"):
        data = json.loads(path.read_text())

        def visit(value):
            if isinstance(value, dict):
                return {key: visit(item) for key, item in value.items()}
            if isinstance(value, list):
                return [visit(item) for item in value]
            if isinstance(value, str):
                return prefix(value)
            return value

        path.write_text(json.dumps(visit(data), indent=2) + "\n")


def publish(workspace, pages_repo):
    pages_repo = pages_repo.resolve()
    if not (pages_repo / ".git").is_dir():
        raise ValueError(f"Not a Git repository: {pages_repo}")
    target = pages_repo / "observatory"
    if target.exists() and not (target / ".observatory-release.json").is_file():
        raise ValueError(f"Refusing to replace an Observatory directory without its release marker: {target}")

    with tempfile.TemporaryDirectory(prefix="observatory-pages-") as scratch:
        release = Path(scratch) / "release"
        assemble(workspace, release)
        for path in release.rglob("*"):
            if path.is_file() and path.suffix.lower() in {".html", ".js", ".css"}:
                rewrite_file(path)
        rewrite_feeds(release)
        (release / ".nojekyll").touch()
        (release / ".observatory-release.json").write_text(
            json.dumps({"path": BASE, "source": "private.defenceeconomist.com"}, indent=2) + "\n"
        )
        stage = Path(tempfile.mkdtemp(prefix=".observatory-stage-", dir=pages_repo)) / "observatory"
        shutil.copytree(release, stage)
        if target.exists():
            shutil.rmtree(target)
        stage.rename(target)
        stage.parent.rmdir()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pages_repo", type=Path, help="checkout of defenceeconomist.github.io")
    parser.add_argument("--workspace", type=Path, default=WORKSPACE)
    args = parser.parse_args()
    publish(args.workspace, args.pages_repo)
    print(f"Published {args.pages_repo.resolve() / 'observatory'}")


if __name__ == "__main__":
    main()
