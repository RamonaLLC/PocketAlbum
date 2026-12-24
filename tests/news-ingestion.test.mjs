import { test } from 'node:test';
import assert from 'node:assert/strict';

test('News refresh imports feeds once, skips disabled sources and records invalid feeds', async t => {
  const originalPath = process.env.POCKETALBUM_DB_PATH;
  process.env.POCKETALBUM_DB_PATH = ':memory:';
  const { db } = await import('../server/db.ts');
  const { NewsService } = await import('../server/newsService.ts');
  t.after(() => {
    db.close();
    if (originalPath === undefined) delete process.env.POCKETALBUM_DB_PATH;
    else process.env.POCKETALBUM_DB_PATH = originalPath;
  });
  db.exec('CREATE TABLE coin_series (id TEXT, name TEXT); CREATE TABLE users (id TEXT PRIMARY KEY)');
  NewsService.initTables();
  db.exec("UPDATE news_sources SET enabled = 0");
  db.prepare("UPDATE news_sources SET enabled = 1, endpoint = ? WHERE id = ?").run('https://example.test/rss', 'src_coinnews');
  db.prepare("UPDATE news_sources SET enabled = 1, endpoint = ? WHERE id = ?").run('https://example.test/bad', 'src_ans');
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.endsWith('/bad')) return new Response('<html>Not a feed</html>');
    return new Response('<rss><channel><item><title>New coin issue</title><link>https://example.test/story</link><pubDate>Thu, 24 Dec 2026 12:00:00 GMT</pubDate><description>Coin news</description></item></channel></rss>');
  });
  await NewsService.fetchFromConnectedSources();
  await NewsService.fetchFromConnectedSources();
  assert.equal(calls.length, 4);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM news_articles WHERE original_url = ?").get('https://example.test/story').n, 1);
  assert.equal(db.prepare("SELECT status FROM news_sources WHERE id = ?").get('src_coinnews').status, 'CONNECTED');
  assert.equal(db.prepare("SELECT status FROM news_sources WHERE id = ?").get('src_ans').status, 'FAILED');
});
