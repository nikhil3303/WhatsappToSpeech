import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  proto,
  WAMessage,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode';
import pino from 'pino';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { SocketService, WhatsAppMessagePayload } from './socket.service';
import { TTSService } from './tts.service';

export class WhatsAppService {
  private sock: any = null;
  private socketService: SocketService;
  private ttsService: TTSService;
  private isConnecting: boolean = false;
  private logger = pino({ level: 'silent' });

  constructor(socketService: SocketService, ttsService: TTSService) {
    this.socketService = socketService;
    this.ttsService = ttsService;
    
    // Ensure auth folder exists
    if (!fs.existsSync(config.sessionDir)) {
      fs.mkdirSync(config.sessionDir, { recursive: true });
    }
  }

  public async start(): Promise<void> {
    if (this.isConnecting) return;
    this.isConnecting = true;

    try {
      this.socketService.setStatus('connecting');
      const { state, saveCreds } = await useMultiFileAuthState(config.sessionDir);
      const { version } = await fetchLatestBaileysVersion();

      console.log(`[WhatsApp] Starting connection with WA version: ${version.join('.')}`);

      this.sock = makeWASocket({
        version,
        logger: this.logger,
        printQRInTerminal: false,
        auth: state,
        browser: ['WhatsApp Loudspeaker', 'Chrome', '1.0.0'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
      });

      // Save credentials update
      this.sock.ev.on('creds.update', saveCreds);

      // Connection update handler
      this.sock.ev.on('connection.update', async (update: any) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          try {
            const qrImageBase64 = await qrcode.toDataURL(qr, { margin: 2, scale: 7 });
            this.socketService.setQR(qrImageBase64);
            this.socketService.setStatus('qr_ready');
            console.log('[WhatsApp] New QR Code generated for pairing.');
          } catch (qrErr) {
            console.error('[WhatsApp] Failed to generate QR Code image:', qrErr);
          }
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
          const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
          console.log(`[WhatsApp] Connection closed. Status code: ${statusCode}. Reconnecting: ${shouldReconnect}`);
          
          this.socketService.setStatus('disconnected');
          this.socketService.setQR(null);
          this.isConnecting = false;

          if (shouldReconnect) {
            setTimeout(() => this.start(), 3000);
          } else {
            console.log('[WhatsApp] Logged out. Clearing session directory for fresh login.');
            this.clearSession();
            setTimeout(() => this.start(), 2000);
          }
        } else if (connection === 'open') {
          console.log('[WhatsApp] Connection established successfully!');
          this.socketService.setStatus('connected');
          this.socketService.setQR(null);
          this.isConnecting = false;
        }
      });

      // Messages upsert handler
      this.sock.ev.on('messages.upsert', async (m: { messages: WAMessage[]; type: string }) => {
        if (m.type !== 'notify') return;

        for (const msg of m.messages) {
          await this.handleIncomingMessage(msg);
        }
      });

    } catch (err: any) {
      console.error('[WhatsApp] Error during socket initialization:', err);
      this.isConnecting = false;
      this.socketService.setStatus('disconnected');
    }
  }

  /**
   * Process incoming WhatsApp message
   */
  public async handleIncomingMessage(msg: WAMessage): Promise<void> {
    try {
      if (!msg.message) return;
      // Skip status broadcast updates
      if (msg.key.remoteJid === 'status@broadcast') return;

      const fromMe = Boolean(msg.key.fromMe);
      if (fromMe) return; // Don't speak own sent messages by default

      const jid = msg.key.remoteJid || '';
      const isGroup = jid.endsWith('@g.us');
      const senderPhone = (msg.key.participant || jid).split('@')[0] || '';
      const pushName = msg.pushName || senderPhone || 'Someone';

      // Extract message text
      const text = this.extractTextContent(msg.message);
      if (!text || text.trim().length === 0) return;

      const settings = this.socketService.getSettings();

      // Check filters
      if (settings.ignoreGroups && isGroup) {
        console.log(`[WhatsApp] Skipping message from group ${jid} due to ignoreGroups rule`);
        return;
      }

      if (settings.filterContacts && settings.filterContacts.length > 0) {
        const allowed = settings.filterContacts.some(
          (c) => c.toLowerCase() === senderPhone.toLowerCase() || c.toLowerCase() === pushName.toLowerCase()
        );
        if (!allowed) {
          console.log(`[WhatsApp] Skipping message from ${pushName} (${senderPhone}) not in contact whitelist`);
          return;
        }
      }

      if (text.length < settings.minMessageLength) return;

      const cleanText = text.length > settings.maxMessageLength ? text.substring(0, settings.maxMessageLength) + '...' : text;
      const spokenText = this.formatSpokenText(pushName, cleanText, settings.announcementTemplate);

      const messagePayload: WhatsAppMessagePayload = {
        id: msg.key.id || `msg_${Date.now()}`,
        senderName: pushName,
        senderPhone: senderPhone,
        fromMe: fromMe,
        isGroup: isGroup,
        text: cleanText,
        spokenText: spokenText,
        timestamp: typeof msg.messageTimestamp === 'number' ? msg.messageTimestamp * 1000 : Date.now(),
        status: 'processing',
      };

      // Synthesize audio
      try {
        const { audioBuffer, mimeType } = await this.ttsService.synthesize(spokenText, settings);
        messagePayload.audioBase64 = `data:${mimeType};base64,${audioBuffer.toString('base64')}`;
        messagePayload.status = 'received';
      } catch (ttsErr: any) {
        console.error('[WhatsApp] TTS error for message:', ttsErr.message);
        messagePayload.status = 'received'; // Still deliver message text even if audio synthesis failed
        messagePayload.error = ttsErr.message;
      }

      // Broadcast to all connected web dashboards
      this.socketService.broadcastMessage(messagePayload);
    } catch (err: any) {
      console.error('[WhatsApp] Error handling incoming message:', err);
    }
  }

  /**
   * Extract text from various WhatsApp message types
   */
  private extractTextContent(message: proto.IMessage): string | null {
    if (message.conversation) return message.conversation;
    if (message.extendedTextMessage?.text) return message.extendedTextMessage.text;
    if (message.imageMessage?.caption) return `[Photo] ${message.imageMessage.caption}`;
    if (message.videoMessage?.caption) return `[Video] ${message.videoMessage.caption}`;
    if (message.documentMessage?.caption) return `[Document] ${message.documentMessage.caption}`;
    if (message.buttonsResponseMessage?.selectedDisplayText) return message.buttonsResponseMessage.selectedDisplayText;
    if (message.templateButtonReplyMessage?.selectedDisplayText) return message.templateButtonReplyMessage.selectedDisplayText;
    if (message.listResponseMessage?.title) return message.listResponseMessage.title;
    return null;
  }

  /**
   * Format the announcement using the user-defined template
   */
  public formatSpokenText(sender: string, message: string, template: string): string {
    return template
      .replace(/{sender}/g, sender)
      .replace(/{message}/g, message)
      .trim();
  }

  /**
   * Disconnect and clear session
   */
  public clearSession(): void {
    if (this.sock) {
      try {
        this.sock.logout();
      } catch {}
      this.sock = null;
    }
    if (fs.existsSync(config.sessionDir)) {
      try {
        fs.rmSync(config.sessionDir, { recursive: true, force: true });
      } catch (err) {
        console.error('[WhatsApp] Could not remove session directory:', err);
      }
    }
    this.socketService.setStatus('disconnected');
    this.socketService.setQR(null);
  }

  public async restart(): Promise<void> {
    this.clearSession();
    await this.start();
  }

  public getSocket(): any {
    return this.sock;
  }
}
