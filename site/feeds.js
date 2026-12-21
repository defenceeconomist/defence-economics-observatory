async function loadFeed(name) {
 const response = await fetch(new URL(`./feeds/${name}.json`, import.meta.url), {
  cache: 'no-store', signal: AbortSignal.timeout(12000),
 });
 if (!response.ok) throw new Error(`Feed unavailable: ${name}`);
 return response.json();
}

export const loaders = Object.fromEntries(
 ['statistics','prices','monitoring','suppliers','journal','evaluations']
  .map(name => [name, () => loadFeed(name)]),
);

export async function refreshPanel(previous, loader, now = () => new Date().toISOString()) {
 try { return {data: await loader(), retrievedAt: now(), failed: false}; }
 catch { return {...previous, failed: true}; }
}

export async function refreshAtlas(previous = {}) {
 const entries = await Promise.all(['spending','arms','conflict','migration'].map(async name => [
  name, await refreshPanel(previous[name], () => loadFeed(name)),
 ]));
 return Object.fromEntries(entries);
}
