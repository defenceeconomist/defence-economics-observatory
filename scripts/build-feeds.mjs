import {execFileSync} from 'node:child_process';
import {mkdtemp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const [root, workspace] = process.argv.slice(2);
if (!root || !workspace) throw new Error('Usage: build-feeds.mjs <release-root> <workspace-root>');
const adaptersPath = join(workspace, 'defenceeconomist/repos/defence-economics-observatory/site/adapters.js');
const {
  armsTrade, conflictDeaths, defenceStatistics, evaluations, loadJournal, loadMonitoring,
  militarySpending, migrationFlows, parseCsv, prices, suppliers,
} = await import(pathToFileURL(adaptersPath).href);
const read = async file => JSON.parse(await readFile(join(root, file), 'utf8'));

const dpeRoot = 'dpe-index';
const release = await read(`${dpeRoot}/release.json`);
const manifest = await read(`${dpeRoot}/${release.manifest}`);
const dataset = `${dpeRoot}/${release.manifest.split('/').slice(0, -2).join('/')}`;
const evaluationCsv = join(workspace, 'defenceeconomist/repos/evaldb/ui/dist/evaluation_summaries.csv');

async function fetchLocal(address) {
  const {pathname, searchParams} = new URL(address, 'https://observatory.invalid');
  if (pathname.startsWith('/dis-toc/data/')) {
    return new Response(await readFile(join(root, pathname.slice(1)), 'utf8'));
  }
  if (pathname === '/evaluation-database/evaluation_summaries.csv') {
    return new Response(await readFile(evaluationCsv, 'utf8'));
  }
  if (pathname === '/dpe/api/catalog') return Response.json(await read(`${dataset}/data/catalog.json`));
  if (pathname === '/dpe/api/source') {
    const source = await read(`${dataset}/data/source.json`);
    return Response.json({synced_at: source.retrieved_at});
  }
  if (pathname === '/dpe/api/issue') {
    const key = `${searchParams.get('volume')}:${searchParams.get('number')}`;
    return Response.json(await read(`${dataset}/${manifest.issues[key]}`));
  }
  throw new Error(`No local feed input for ${pathname}`);
}

const statisticsTemp = await mkdtemp(join(tmpdir(), 'observatory-statistics-'));
try {
  const statisticsRoot = join(workspace, 'defenceeconomist/repos/uk-defence-statistics-dashboard/dashboard');
  const statisticsDb = join(workspace, 'defenceeconomist/repos/uk-defence-statistics-knowledge/processed-data/defence-statistics.sqlite');
  execFileSync('python3', [join(statisticsRoot, 'build.py'), '--database', statisticsDb, '--output', statisticsTemp], {stdio: 'inherit'});
  const index = await readFile(join(statisticsTemp, 'index.html'), 'utf8');
  const asset = index.match(/src=["']\.\/(assets\/[0-9a-f]{16}\/app\.js)["']/)?.[1];
  if (!asset) throw new Error('Statistics release asset could not be found');
  const statistics = await readFile(join(statisticsTemp, asset.replace(/app\.js$/, 'data.json')), 'utf8');
  const armsVersions = (await readdir(join(workspace, 'defenceeconomist/repos/armstrade/data/versions'))).sort();
  const armsRelease = join(workspace, 'defenceeconomist/repos/armstrade/data/versions', armsVersions.at(-1));
  const armsRecords = await readFile(join(armsRelease, 'network-1.json'), 'utf8').then(JSON.parse);
  const armsYear = Math.max(...armsRecords.map(record => record.year));
  const armsRecord = armsRecords.find(record => record.year === armsYear);

  const journal = await loadJournal({fetcher: fetchLocal});
  const evaluationText = await fetchLocal('/evaluation-database/evaluation_summaries.csv').then(response => response.text());
  journal.articles.forEach(article => {
    article.url = article.url.replace(/^\/dpe\//, '/dpe-index/');
  });
  const feeds = {
    statistics: defenceStatistics(JSON.parse(statistics)),
    prices: prices(await readFile(join(workspace, 'defenceeconomist/repos/ons-defence-prices/dist/data.json'), 'utf8').then(JSON.parse)),
    monitoring: await loadMonitoring({fetcher: fetchLocal}),
    suppliers: suppliers(await read('supplier-monitor/assets/dashboard.json')),
    journal,
    evaluations: evaluations(parseCsv(evaluationText, ['evaluation_id','source_title','country','source_report_date','review_date','selection_status','uk_mod_relevance'])),
    spending: militarySpending(await read('atlas/spending/data/sipri.json')),
    arms: armsTrade({data: armsRecord}, armsYear),
    conflict: conflictDeaths(await read('atlas/conflict/data/fatalities.json')),
    migration: migrationFlows(await read('atlas/migration/country-flow-summary.json')),
  };
  for (const entry of feeds.evaluations.entries) delete entry.url;
  await mkdir(join(root, 'feeds'), {recursive: true});
  await Promise.all(Object.entries(feeds).map(([key, data]) =>
    writeFile(join(root, 'feeds', `${key}.json`), JSON.stringify(data, null, 2) + '\n'),
  ));
} finally {
  await rm(statisticsTemp, {recursive: true, force: true});
}
