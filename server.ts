import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './server/db.ts';
import apiRouter from './server/routes.ts';
import { FacebookAutomationManager } from './server/facebookAutomation.ts';
import { NewsService } from './server/newsService.ts';
import { authConfiguration, createAccountAuth, initAccountTables } from './server/auth.ts';
import { authorizeAccount } from './server/accountAccess.ts';
import {publicPrivacyNotice} from './server/privacyNotice.ts';
import {androidAssetLinks} from './server/androidLinks.ts';
import { db } from './server/db.ts';

async function startServer() {
  // Initialize database schema and PCGS reference tables
  const authConfig = authConfiguration();
  if (authConfig) {
    // Refuse legacy data before running any migrations/seeding. No automatic
    // account claiming or rewriting of existing collections.
    const hasUsers = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").get();
    const hasIdentities = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_identities'").get();
    if (hasUsers && (!hasIdentities
      ? db.prepare('SELECT 1 FROM users LIMIT 1').get()
      : db.prepare('SELECT 1 FROM users WHERE id NOT IN (SELECT user_id FROM auth_identities) LIMIT 1').get())) {
      throw new Error('Existing demo/legacy accounts require an explicit migration before enabling real authentication. Use a fresh staging database.');
    }
  }
  initDatabase({ demo: !authConfig });
  if (authConfig) initAccountTables();
  NewsService.initTables({demo:!authConfig});

  const app = express();
  app.disable('x-powered-by');
  app.use((_req,res,next)=>{
    res.set('X-Content-Type-Options','nosniff');
    res.set('Referrer-Policy','strict-origin-when-cross-origin');
    res.set('X-Frame-Options','DENY');
    res.set('Permissions-Policy','camera=(self), microphone=(), geolocation=()');
    next();
  });
  const PORT = Number(process.env.PORT) || 3000;

  // Local real-account mode uses only the loopback interface and the exact
  // localhost host header (including the configured port).
  if (authConfig?.localOnly) {
    const allowedHost = new URL(authConfig.origin).host;
    app.use((req, res, next) => {
      if (req.get('host') !== allowedHost) return res.status(403).json({ error: 'Local preview only.' });
      next();
    });
  }
  // Body parsing middleware (supporting multi-photo uploads / base64)
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Do not return the SPA's HTML for an unconfigured Digital Asset Links file.
  app.get('/.well-known/assetlinks.json',(_req,res)=>{
    const links=androidAssetLinks(process.env.POCKETALBUM_ANDROID_PACKAGE,process.env.POCKETALBUM_ANDROID_SHA256);
    if(!links) return res.status(404).json({error:'Android signing association not configured.'});
    res.set('Cache-Control','public, max-age=300').json(links);
  });

  // API routes mounted FIRST
  app.get('/api/privacy-notice',(_req,res)=>{
    res.set('Cache-Control','no-store');
    const policy=publicPrivacyNotice(process.env.POCKETALBUM_PUBLIC_PRIVACY_NOTICE,process.env.POCKETALBUM_PRIVACY_APPROVED);
    if(!policy)return res.status(503).json({error:'Final privacy notice not published.'});
    return res.json(policy);
  });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'PocketAlbum' }));
  if (authConfig) {
    const accounts = createAccountAuth(authConfig);
    app.use('/api/auth', accounts.router);
    app.use('/api', ...accounts.guard, authorizeAccount(db), apiRouter);
    if (!authConfig.localOnly) {
      void accounts.processDeletion().catch(() => console.error('Account deletion worker failed.'));
      setInterval(() => void accounts.processDeletion().catch(() => console.error('Account deletion worker failed.')), 60000);
    }
  } else {
    app.get('/api/auth/config', (_req, res) => res.json({ mode: 'preview' }));
    app.use('/api', apiRouter);
  }
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));


  // Vite middleware for development vs static build for production
  if (!authConfig && process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use((req, res, next) => {
      try { if (/^\/server\.cjs(?:\.map)?$/i.test(decodeURIComponent(req.path))) return res.sendStatus(404); } catch { return res.sendStatus(400); }
      next();
    });
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const bindHost = authConfig?.localOnly ? '127.0.0.1'
    : authConfig ? (process.env.POCKETALBUM_BIND_HOST==='127.0.0.1'?'127.0.0.1':'0.0.0.0')
    : (process.env.POCKETALBUM_PREVIEW_BIND === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1');
  app.listen(PORT, bindHost, () => {
    console.log(`PocketAlbum server running at ${authConfig?.localOnly ? authConfig.origin : 'http://' + bindHost + ':' + PORT}`);
    // Do not activate publishing or other background jobs in real-auth local tests.
    if (authConfig?.localOnly) return;

    // Facebook Automation publishing queue background runner (runs every 30 seconds)
    setInterval(() => {
      FacebookAutomationManager.runScheduledPosts().catch((err) => {
        console.error('Facebook background queue runner error:', err);
      });
    }, 30000);

    // Fetch on startup and every 15 minutes while the server is running.
    let newsRefreshRunning = false;
    const refreshNews = async () => {
      if (newsRefreshRunning) return;
      newsRefreshRunning = true;
      try {
        await NewsService.fetchFromConnectedSources();
      } catch (err) {
        console.error('News background ingestion runner error:', err);
      } finally {
        newsRefreshRunning = false;
      }
    };
    if(process.env.NODE_ENV!=='production'||process.env.POCKETALBUM_ENABLE_NEWS_INGESTION==='true'){
      void refreshNews();
      setInterval(() => void refreshNews(), 15 * 60 * 1000);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
