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
  const {demoArticleIds,productionNewsEndpointAllowed}=await import('../server/newsReleasePolicy.ts');
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM news_articles WHERE id=? AND status='PUBLISHED'").get(demoArticleIds[0]).n);
  NewsService.initTables({demo:false});
  assert.equal(db.prepare("SELECT status FROM news_articles WHERE id=?").get(demoArticleIds[0]).status,'DEMO_ONLY');
  const env={NODE_ENV:'production',POCKETALBUM_ENABLE_NEWS_INGESTION:'true',POCKETALBUM_APPROVED_NEWS_HOSTS:'example.com'};
  assert.equal(productionNewsEndpointAllowed('https://example.com/feed',env),true);
  for(const url of ['http://example.com/feed','https://example.com:8443/feed','https://example.com@evil.com/feed','https://example.com.evil.com/feed','https://127.0.0.1/feed','https://metadata.google.internal/'])assert.equal(productionNewsEndpointAllowed(url,env),false);
  assert.equal(productionNewsEndpointAllowed('https://example.com/feed',{...env,POCKETALBUM_ENABLE_NEWS_INGESTION:'false'}),false);
  const oldEnv={NODE_ENV:process.env.NODE_ENV,POCKETALBUM_ENABLE_NEWS_INGESTION:process.env.POCKETALBUM_ENABLE_NEWS_INGESTION,POCKETALBUM_APPROVED_NEWS_HOSTS:process.env.POCKETALBUM_APPROVED_NEWS_HOSTS,POCKETALBUM_NEWS_AUTO_PUBLISH:process.env.POCKETALBUM_NEWS_AUTO_PUBLISH};
  try{
    Object.assign(process.env,env,{POCKETALBUM_ENABLE_NEWS_INGESTION:'false',POCKETALBUM_NEWS_AUTO_PUBLISH:'false'});
    const before=calls.length;
    assert.equal((await NewsService.verifyEndpoint('https://example.com/feed','OFFICIAL_RSS')).success,false);
    assert.equal((await NewsService.ingestFromSource('src_coinnews')).success,false);
    assert.equal(calls.length,before);
    process.env.POCKETALBUM_ENABLE_NEWS_INGESTION='true';
    db.prepare("UPDATE news_sources SET endpoint=? WHERE id=?").run('https://example.com/rss','src_coinnews');
    t.mock.method(globalThis,'fetch',async (_url,opts)=>{
      assert.equal(opts.redirect,'error');
      return new Response('<rss><channel><item><title>Approved host story</title><link>https://example.com/story</link><pubDate>Thu, 24 Dec 2026 12:00:00 GMT</pubDate><description>Third-party excerpt</description></item></channel></rss>');
    });
    const result=await NewsService.ingestFromSource('src_coinnews');
    assert.ok(result.success,result.error);
    const article=db.prepare("SELECT status,summary,image_url FROM news_articles WHERE original_url='https://example.com/story'").get();
    assert.equal(article.status,'PENDING_REVIEW');
    assert.equal(article.image_url,null);
    assert.equal(article.summary,'Read the original story at the publisher.');
  }finally{for(const [key,value] of Object.entries(oldEnv)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
