# Defence Economics Observatory

The Defence Economics Observatory brings defence economics tools, data and research together in a searchable static site. The published site is available at <https://defenceeconomist.github.io/observatory/>.

The home page combines a tool and research catalogue with published summary feeds. Each linked resource keeps its own data, methods and update schedule. The Observatory displays published snapshots; loading the page does not start data collection.

## Repository layout

- `site/` — home page, styles, catalogue entries, feed rendering and published briefings.
- `site/adapters.js` — transforms source data into the Observatory's summary feed format.
- `modules.json` — source paths and release probes for the sites included in the build.
- `scripts/release.py` — assembles and validates a complete static release.
- `scripts/build-feeds.mjs` — builds the JSON summaries from source project data.
- `scripts/publish-pages.py` — builds the deployable release into `public/`.
- `tests/` — Node.js test files for the site and feed adapters.

## Requirements

Use Node.js and Python 3. The scripts use Node.js built-ins and Python's standard library, so this repository does not need an `npm install` step. Building a complete release also requires the sibling source repositories and data listed in `modules.json` and `scripts/build-feeds.mjs` to be present in the workspace.

## Develop and check

From this repository, run the test suite with:

```sh
npm test
```

To assemble and validate a full release in a new directory:

```sh
python3 scripts/release.py assemble /tmp/observatory-release
```

The output directory must not already exist. To validate a release that has already been assembled:

```sh
python3 scripts/release.py validate /tmp/observatory-release
```

The release validator checks required module files, feed structure, local links, file sizes and deploy paths. Source inputs are read from the workspace by default; pass `--workspace /path/to/workspace` to use another workspace root.

## Publish to GitHub Pages

Build the complete static Observatory from the workspace into `public/`, then commit and push the generated release with the source changes:

```sh
python3 scripts/publish-pages.py public
```

GitHub Actions deploys `public/` directly to GitHub Pages when `main` changes. The repository is named `observatory`, so the site is served at <https://defenceeconomist.github.io/observatory/>. The complete release is generated locally because its source modules live in sibling workspace repositories.

## Updating the page

Edit `site/index.html`, `site/app.js`, `site/feeds.js`, `site/catalogue.js` or `site/styles.css` as appropriate. Update source adapters in `site/adapters.js` when feed inputs or transformations change. Keep the cache version in `site/index.html` aligned with the imports in `site/app.js` so browsers load the current assets.

To add or change a bundled site, update its entry in `modules.json` with the source output directory, slug and probe file. The probe is used to confirm that the source release exists before assembly. Update the feed builder or site catalogue separately when the new module needs a summary or catalogue entry.
