require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const ordersRouter = require('./routes/orders');
const uploadRouter = require('./routes/upload');
const extractRouter = require('./routes/extract');
const templatesRouter = require('./routes/templates');
const aiMapRouter = require('./routes/ai-map');
const exportRouter = require('./routes/export');
const { NacosRegistry } = require('./nacos');

const app = express();
const PORT = process.env.SERVER_PORT || 3000;

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const APP_KEY = process.env.APP_KEY || pkg.fde?.appKey || pkg.name || 'app';
const BASE_PATH = '/' + APP_KEY;

const baseRouter = express.Router();

baseRouter.use(cors());
baseRouter.use(express.json({ limit: '50mb' }));
baseRouter.use(express.urlencoded({ extended: true, limit: '50mb' }));

baseRouter.use('/order', ordersRouter);
baseRouter.use('/order', uploadRouter);
baseRouter.use('/order', extractRouter);
baseRouter.use('/template', templatesRouter);
baseRouter.use('/template', aiMapRouter);
baseRouter.use('/order', exportRouter);

const distPath = path.join(__dirname, '..', 'dist');
baseRouter.use(express.static(distPath, {
  maxAge: '1y',
  immutable: true,
  setHeaders: (res, filePath) => {
    if (!filePath.startsWith(path.join(distPath, 'assets'))) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

baseRouter.get('*', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.use(BASE_PATH, baseRouter);

// Nacos 注册
let nacosRegistry = null;

async function initNacos() {
  try {
    nacosRegistry = new NacosRegistry({
      port: PORT,
      serviceName: process.env.NACOS_SERVICE_NAME || APP_KEY,
    });

    const initialized = await nacosRegistry.init();
    if (initialized) {
      await nacosRegistry.register({
        appKey: APP_KEY,
        startTime: new Date().toISOString(),
      });
    }
  } catch (error) {
    console.error('[Nacos] 初始化失败:', error.message);
  }
}

const server = app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`  - App Key:  ${APP_KEY}`);
  console.log(`  - Base Path: ${BASE_PATH}`);

  await initNacos();
});

async function gracefulShutdown(signal) {
  console.log(`\nReceived ${signal}, starting graceful shutdown...`);
  server.close(async () => {
    console.log('HTTP server closed');
    if (nacosRegistry) {
      await nacosRegistry.close();
    }
    process.exit(0);
  });
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 30000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
