import express from 'express';
import http from 'http';
import path from 'path';
import cors from 'cors';
import { config } from './config';
import { SocketService } from './services/socket.service';
import { TTSService } from './services/tts.service';
import { WhatsAppService } from './services/whatsapp.service';
import { createApiRouter } from './routes/api.routes';
import { createWebhookRouter } from './routes/webhook.routes';

async function bootstrap() {
  const app = express();
  const server = http.createServer(app);

  // Global Middlewares
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Initialize Core Services
  const socketService = new SocketService(server);
  const ttsService = new TTSService();
  const whatsAppService = new WhatsAppService(socketService, ttsService);

  // API Routes
  app.use('/api', createApiRouter(socketService, whatsAppService, ttsService));
  app.use('/webhook', createWebhookRouter(socketService, whatsAppService, ttsService));

  // Serve Frontend Static Assets
  const publicPath = path.join(process.cwd(), 'public');
  app.use(express.static(publicPath));

  // Fallback to index.html for Single Page UI
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicPath, 'index.html'));
  });

  // Start WhatsApp Session
  whatsAppService.start().catch((err) => {
    console.error('[App] Failed to auto-start WhatsApp client:', err);
  });

  // Start HTTP & WebSocket Server
  server.listen(config.port, config.host, () => {
    console.log(`====================================================`);
    console.log(`🚀 WhatsApp TTS Loudspeaker Server running!`);
    console.log(`📡 Local Dashboard:  http://localhost:${config.port}`);
    console.log(`🌐 Network Address:   http://${config.host}:${config.port}`);
    console.log(`🔔 Webhook Endpoint: http://localhost:${config.port}/webhook`);
    console.log(`🔊 Default TTS:      ${socketService.getSettings().ttsProvider.toUpperCase()}`);
    console.log(`====================================================`);
  });

  // Graceful shutdown handling
  const shutdown = () => {
    console.log('\n[App] Gracefully shutting down...');
    server.close(() => {
      console.log('[App] HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[App] Fatal error during startup:', err);
  process.exit(1);
});
