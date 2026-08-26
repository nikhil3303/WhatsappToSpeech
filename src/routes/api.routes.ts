import { Router, Request, Response } from 'express';
import { SocketService } from '../services/socket.service';
import { WhatsAppService } from '../services/whatsapp.service';
import { TTSService } from '../services/tts.service';

export function createApiRouter(
  socketService: SocketService,
  whatsAppService: WhatsAppService,
  ttsService: TTSService
): Router {
  const router = Router();

  // Health check endpoint
  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      whatsappStatus: socketService.getStatus(),
    });
  });

  // Get current system status
  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      whatsappStatus: socketService.getStatus(),
      qr: socketService.getQR(),
      settings: socketService.getSettings(),
      recentMessagesCount: socketService.getRecentMessages().length,
    });
  });

  // Get current QR code
  router.get('/qr', (_req: Request, res: Response) => {
    res.json({
      qr: socketService.getQR(),
      status: socketService.getStatus(),
    });
  });

  // Restart WhatsApp connection
  router.post('/restart', async (_req: Request, res: Response) => {
    try {
      await whatsAppService.restart();
      res.json({ success: true, message: 'WhatsApp service restarting...' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Clear WhatsApp session and disconnect
  router.post('/clear-session', (_req: Request, res: Response) => {
    try {
      whatsAppService.clearSession();
      res.json({ success: true, message: 'Session cleared successfully.' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Get settings
  router.get('/settings', (_req: Request, res: Response) => {
    res.json(socketService.getSettings());
  });

  // Update settings
  router.post('/settings', (req: Request, res: Response) => {
    try {
      const updated = socketService.updateSettings(req.body);
      res.json({ success: true, settings: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  // List voices
  router.get('/voices', (req: Request, res: Response) => {
    const provider = (req.query.provider as string) || socketService.getSettings().ttsProvider;
    const voices = ttsService.getVoices(provider);
    res.json({ provider, voices });
  });

  // Direct TTS synthesize test endpoint
  router.post('/synthesize', async (req: Request, res: Response) => {
    try {
      const { text, voice, provider, rate, pitch, volume } = req.body;
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Field "text" is required.' });
        return;
      }

      const tempSettings = {
        ...socketService.getSettings(),
        ...(provider && { ttsProvider: provider }),
        ...(voice && { edgeVoice: voice, openaiVoice: voice }),
        ...(rate && { speechRate: rate }),
        ...(pitch && { speechPitch: pitch }),
        ...(volume && { speechVolume: volume }),
      };

      const { audioBuffer, mimeType } = await ttsService.synthesize(text, tempSettings);
      const audioBase64 = `data:${mimeType};base64,${audioBuffer.toString('base64')}`;

      res.json({
        success: true,
        text,
        audioBase64,
        mimeType,
      });
    } catch (err: any) {
      console.error('[API] /synthesize error:', err.message);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Simulate incoming WhatsApp message for testing and cloud demonstrations
  router.post('/test-message', async (req: Request, res: Response) => {
    try {
      const {
        sender = 'Sarah Jenkins',
        phone = '+15550192834',
        message = 'Hello! This is a test message to verify the loudspeaker voice reading in real time.',
        isGroup = false,
        groupName = '',
      } = req.body;

      const settings = socketService.getSettings();
      const spokenText = whatsAppService.formatSpokenText(sender, message, settings.announcementTemplate);

      const messagePayload: any = {
        id: `sim_${Date.now()}`,
        senderName: sender,
        senderPhone: phone,
        fromMe: false,
        isGroup: isGroup,
        groupName: isGroup ? (groupName || 'Team Chat') : undefined,
        text: message,
        spokenText: spokenText,
        timestamp: Date.now(),
        status: 'processing',
      };

      try {
        const { audioBuffer, mimeType } = await ttsService.synthesize(spokenText, settings);
        messagePayload.audioBase64 = `data:${mimeType};base64,${audioBuffer.toString('base64')}`;
        messagePayload.status = 'received';
      } catch (ttsErr: any) {
        console.error('[Test-Message] TTS error:', ttsErr.message);
        messagePayload.status = 'received';
        messagePayload.error = ttsErr.message;
      }

      socketService.broadcastMessage(messagePayload);
      res.json({ success: true, message: 'Simulated message emitted to all connected dashboards.', payload: messagePayload });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
