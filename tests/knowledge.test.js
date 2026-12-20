import test from 'node:test';
import assert from 'node:assert/strict';
import {knowledgeArticles, loadKnowledgeArticles, refreshPanel} from '../site/adapters.js';

const paper = (name, date, overrides = {}) => ({
 title: name, date, section: 'Defence Economics', path: `defenceeconomics/notes/${name}.html`,
 ...overrides,
});

test('the Knowledge Base panel loads and ranks the latest three published articles', async () => {
 const current = paper('Field review', '2026-12-12', {
  section: 'Defence Economics', path: 'defenceeconomics/notes/main-topics.html',
 });
 const result = await loadKnowledgeArticles({fetcher: async (url, options) => {
  assert.equal(url, '/knowledgebase/data/latest-articles.json');
  assert.equal(options.cache, 'no-store');
  return {ok: true, json: async () => ({articles: [
   paper('older', '2026-10-01'), paper('second', '2026-12-02'), current,
   paper('third', '2026-11-28'), {...current},
   paper('general-journal', '2026-12-13', {section: 'Journal', path: 'journal/posts/ai/index.html'}),
   paper('wrong-section', '2026-12-13', {section: 'Journal'}),
   paper('wrong-path', '2026-12-13', {path: 'journal/posts/ai/index.html'}),
   paper('offsite', '2027-01-01', {path: '//example.com/article.html'}),
   paper('invalid-date', '2026-02-30'),
  ]})};
 }});
 assert.deepEqual(result.articles.map(entry => entry.title), ['Field review', 'second', 'third']);
 assert.equal(result.articles[0].url, '/knowledgebase/defenceeconomics/notes/main-topics.html');
 assert.equal(result.sourceDate, '2026-12-12');
});

test('the Knowledge Base panel distinguishes an empty collection from a failed refresh', async () => {
 assert.deepEqual(knowledgeArticles({articles: []}), {articles: [], sourceDate: null, warnings: []});
 const previous = {data: knowledgeArticles({articles: [paper('published', '2026-12-12')]}), retrievedAt: 'last check'};
 const result = await refreshPanel(previous, () => knowledgeArticles({}));
 assert.deepEqual(result, {...previous, failed: true});
});
