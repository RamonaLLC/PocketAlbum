import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './server/db.ts';
import apiRouter from './server/routes.ts';
import { FacebookAutomationManager } from './server/facebookAutomation.ts';
import { NewsService } from './server/newsService.ts';
import { authConfiguration, createAccountAuth, initAccountTables } from './server/auth.ts';
import { authorizeAccount } from './server/accountAccess.ts';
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
  NewsService.initTables();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Body parsing middleware (supporting multi-photo uploads / base64)
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // API routes mounted FIRST
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'PocketAlbum' }));
  if (authConfig) {
    const accounts = createAccountAuth(authConfig);
    app.use('/api/auth', accounts.router);
    app.use('/api', ...accounts.guard, authorizeAccount(db), apiRouter);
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

  app.listen(PORT, authConfig ? '0.0.0.0' : (process.env.POCKETALBUM_PREVIEW_BIND === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1'), () => {
    console.log(`Coin Collector server running at http://0.0.0.0:${PORT}`);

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
    void refreshNews();
    setInterval(() => void refreshNews(), 15 * 60 * 1000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
