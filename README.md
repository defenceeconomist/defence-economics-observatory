# Defence Economics Observatory

The Defence Economics Observatory brings defence economics tools, data and research together in a searchable static site. The published site is available at <https://defenceeconomist.github.io/observatory/>.

The home page combines a tool and research catalogue with published summary feeds. Each linked resource keeps its own data, methods and update schedule. The Observatory displays published snapshots; loading the page does not start data collection.

## Defence Macro

The [Defence Macro widget](https://defenceeconomist.github.io/observatory/#panel-macro) reads the dashboard’s compact [summary](https://defenceeconomist.github.io/defencemacro/summary.json) and map preview. Choose an economy to see its military spending, GDP growth and inflation for the same year. The market figures have separate observation dates. The links preserve the selected economy and year. The LAN portal uses its local release. Public and tunnel hosts use GitHub Pages.

## Defence Supplier Prices

The supplier prices module reads quarterly factory-gate index values and the snapshot and expected update dates from [Defence Supplier Prices](https://defenceeconomist.github.io/defence-supplier-prices/data.json). It links directly to the scrollable dashboard and filtered explorer. Local deployments use `/ons-defence-prices/`.

## Repository layout

- `site/` — the small Observatory homepage, its five data widgets and styles.
- `site/adapters.js` — selects each module's public JSON URL or its Mac mini route.
- `scripts/release.py` — assembles and validates the lightweight Pages release.
- `scripts/publish-pages.py` — builds the deployable release into `public/`.

## Build and publish

From this repository, build the site and its `/observatory/` routes into `public/`:

```sh
python3 scripts/publish-pages.py public
```

Commit and push the generated release to `main`. GitHub Actions publishes `public/` to <https://defenceeconomist.github.io/observatory/>. The page fetches current JSON from Stock Monitor, DPE Index and Parliament Watch instead of bundling those modules. The Mac mini portal serves the same page with its local routes.

## Updating the page

Edit `site/index.html`, `site/app.js`, `site/adapters.js` or `site/styles.css`. The module URL map in `site/adapters.js` selects GitHub-hosted JSON for public deployments and the Mac mini portal route for local hosts. The static release contains only the homepage and its application assets.

## Defence Atlas

The header links to the sibling [Defence Atlas](https://defenceeconomist.github.io/atlas/) with `../atlas/` on both hosts. Old `/observatory/atlas/` map bookmarks redirect to independent `/atlas-*/` Pages projects. The map adapters use their published JSON on the same host.
