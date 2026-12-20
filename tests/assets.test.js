import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('the page and module imports share a cache version after feed changes',async()=>{
 const [html,app]=await Promise.all(['index.html','app.js'].map(file=>readFile(new URL('../site/'+file,import.meta.url),'utf8')));
 const version=html.match(/src="\.\/app\.js\?v=([^"\s]+)"/)?.[1];
 assert.ok(version,'the page must request a versioned application');
 const imports=[...app.matchAll(/from '\.\/[^']+\.js\?v=([^']+)'/g)];
 assert.equal(imports.length,2);
 for(const match of imports)assert.equal(match[1],version);
 assert.ok(html.includes(`styles.css?v=${version}`));
});
