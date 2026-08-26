import { Router, Request, Response } from 'express';
import { SocketService, WhatsAppMessagePayload } from '../services/socket.service';
import { WhatsAppService } from '../services/whatsapp.service';
import { TTSService } from '../services/tts.service';
import { config } from '../config';

export function createWebhookRouter(
  socketService: SocketService,
  whatsAppService: WhatsAppService,
  ttsService: TTSService
): Router {
  const router = Router();

  // Webhook verification endpoint (Meta WhatsApp Cloud API)
  router.get('/', (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === config.webhookVerifyToken) {
      console.log('[Webhook] Meta WhatsApp Webhook verified successfully.');
      res.status(200).send(challenge);
    } else {
      console.warn('[Webhook] Webhook verification failed. Invalid token.');
      res.sendStatus(403);
    }
  });

  // Webhook message receiver (Meta WhatsApp Cloud API & Twilio)
  router.post('/', async (req: Request, res: Response) => {
    try {
      const body = req.body;
      res.status(200).json({ status: 'received' }); // Immediately acknowledge receipt

      // Check if it is Meta Cloud API format
      if (body.object === 'whatsapp_business_account' && body.entry) {
        for (const entry of body.entry) {
          for (const change of entry.changes || []) {
            if (change.field === 'messages' && change.value?.messages) {
              const contacts = change.value.contacts || [];
              const contactMap = new Map<string, string>();
              for (const c of contacts) {
                contactMap.set(c.wa_id, c.profile?.name || c.wa_id);
              }

              for (const msg of change.value.messages) {
                const senderPhone = msg.from;
                const senderName = contactMap.get(senderPhone) || senderPhone;
                let text = '';

                if (msg.type === 'text') {
                  text = msg.text?.body || '';
                } else if (msg.type === 'image') {
                  text = `[Photo] ${msg.image?.caption || ''}`;
                } else if (msg.type === 'video') {
                  text = `[Video] ${msg.video?.caption || ''}`;
                } else if (msg.type === 'audio') {
                  text = '[Voice Note]';
                }

                if (!text.trim()) continue;

                await processIncomingWebhookMessage(
                  msg.id,
                  senderName,
                  senderPhone,
                  text,
                  parseInt(msg.timestamp || '0', 10) * 1000 || Date.now(),
                  false
                );
              }
            }
          }
        }
      }
      // Check if it is Twilio Webhook format
      else if (body.From && body.Body) {
        const senderPhone = body.From.replace('whatsapp:', '');
        const senderName = body.ProfileName || senderPhone;
        const text = body.Body;
        await processIncomingWebhookMessage(
          body.MessageSid || `twilio_${Date.now()}`,
          senderName,
          senderPhone,
          text,
          Date.now(),
          false
        );
      }
    } catch (err: any) {
      console.error('[Webhook] Error processing webhook event:', err);
    }
  });

  async function processIncomingWebhookMessage(
    id: string,
    senderName: string,
    senderPhone: string,
    text: string,
    timestamp: number,
    isGroup: boolean
  ) {
    const settings = socketService.getSettings();

    // Check filters
    if (settings.filterContacts && settings.filterContacts.length > 0) {
      const allowed = settings.filterContacts.some(
        (c) => c.toLowerCase() === senderPhone.toLowerCase() || c.toLowerCase() === senderName.toLowerCase()
      );
      if (!allowed) return;
    }

    if (text.length < settings.minMessageLength) return;

    const cleanText = text.length > settings.maxMessageLength ? text.substring(0, settings.maxMessageLength) + '...' : text;
    const spokenText = whatsAppService.formatSpokenText(senderName, cleanText, settings.announcementTemplate);

    const messagePayload: WhatsAppMessagePayload = {
      id,
      senderName,
      senderPhone,
      fromMe: false,
      isGroup,
      text: cleanText,
      spokenText,
      timestamp,
      status: 'processing',
    };

    try {
      const { audioBuffer, mimeType } = await ttsService.synthesize(spokenText, settings);
      messagePayload.audioBase64 = `data:${mimeType};base64,${audioBuffer.toString('base64')}`;
      messagePayload.status = 'received';
    } catch (ttsErr: any) {
      console.error('[Webhook] TTS error:', ttsErr.message);
      messagePayload.status = 'received';
      messagePayload.error = ttsErr.message;
    }

    socketService.broadcastMessage(messagePayload);
  }

  return router;
}
