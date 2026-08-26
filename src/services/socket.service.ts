import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { AppSettings, defaultSettings } from '../config';

export interface WhatsAppMessagePayload {
  id: string;
  senderName: string;
  senderPhone: string;
  fromMe: boolean;
  isGroup: boolean;
  groupName?: string;
  text: string;
  timestamp: number;
  audioBase64?: string; // mp3 base64 encoded for instant playback
  spokenText?: string;
  status: 'received' | 'processing' | 'played' | 'skipped' | 'error';
  error?: string;
}

export class SocketService {
  private io: SocketIOServer;
  private recentMessages: WhatsAppMessagePayload[] = [];
  private currentQR: string | null = null;
  private connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'qr_ready' = 'disconnected';
  private currentSettings: AppSettings = { ...defaultSettings };

  constructor(server: HTTPServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
      },
    });

    this.setupListeners();
  }

  private setupListeners() {
    this.io.on('connection', (socket: Socket) => {
      console.log(`[Socket] Client connected: ${socket.id}`);

      // Send initial state to newly connected client
      socket.emit('init:state', {
        status: this.connectionStatus,
        qr: this.currentQR,
        settings: this.currentSettings,
        recentMessages: this.recentMessages.slice(-30),
      });

      socket.on('disconnect', () => {
        console.log(`[Socket] Client disconnected: ${socket.id}`);
      });
    });
  }

  public setStatus(status: 'disconnected' | 'connecting' | 'connected' | 'qr_ready') {
    this.connectionStatus = status;
    this.io.emit('whatsapp:status', { status });
  }

  public getStatus() {
    return this.connectionStatus;
  }

  public setQR(qrBase64: string | null) {
    this.currentQR = qrBase64;
    this.io.emit('whatsapp:qr', { qr: qrBase64 });
  }

  public getQR() {
    return this.currentQR;
  }

  public broadcastMessage(message: WhatsAppMessagePayload) {
    // Add to in-memory history
    this.recentMessages.push(message);
    if (this.recentMessages.length > 100) {
      this.recentMessages.shift();
    }
    this.io.emit('message:received', message);
  }

  public updateMessageStatus(id: string, status: 'played' | 'skipped' | 'error', error?: string) {
    const msg = this.recentMessages.find((m) => m.id === id);
    if (msg) {
      msg.status = status;
      if (error) msg.error = error;
    }
    this.io.emit('message:status', { id, status, error });
  }

  public updateSettings(settings: Partial<AppSettings>) {
    this.currentSettings = { ...this.currentSettings, ...settings };
    this.io.emit('settings:updated', this.currentSettings);
    return this.currentSettings;
  }

  public getSettings(): AppSettings {
    return this.currentSettings;
  }

  public getRecentMessages(): WhatsAppMessagePayload[] {
    return this.recentMessages;
  }
}
