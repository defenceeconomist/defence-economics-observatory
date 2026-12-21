# Defence Economics Observatory

The Observatory is a static catalogue of defence economics tools, data, and research. Its GitHub Pages release is published at `https://defenceeconomist.github.io/observatory/`.

## Build and publish

The page loads ten generated JSON feeds from `site/feeds/` in the published release. The knowledge feed is excluded. Feed snapshots are generated from the local workspace by the release scripts and committed with the static site.

From this checkout, run:

```sh
python3 scripts/publish-pages.py ../defenceeconomist.github.io
python3 ../defenceeconomist.github.io/scripts/validate-pages.py
```

The publish script rebuilds the module bundle and feeds, rewrites links for `/observatory/`, and replaces only the marked release directory. Review both repositories, then commit and push them. GitHub Actions validates the public site before deploying it.

## Develop the page

Edit `site/index.html`, `site/app.js`, `site/feeds.js`, and `site/catalogue.js`. Keep the cache version in `site/index.html` aligned with the imports in `site/app.js`. Feed transformations from source data are in `site/adapters.js`.

Run the project checks with:

```sh
npm test
```
