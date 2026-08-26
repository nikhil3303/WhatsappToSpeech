import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export interface AppSettings {
  ttsProvider: 'edge' | 'openai' | 'elevenlabs' | 'browser';
  edgeVoice: string;
  openaiVoice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';
  elevenlabsVoiceId: string;
  speechRate: string; // e.g. "+0%", "+10%", "-10%"
  speechPitch: string; // e.g. "+0Hz", "+5Hz"
  speechVolume: string; // e.g. "+0%", "+20%"
  announcementTemplate: string; // e.g. "Message from {sender}: {message}"
  filterContacts: string[]; // Whitelist of phone numbers / names (empty = allow all)
  ignoreGroups: boolean;
  minMessageLength: number;
  maxMessageLength: number;
  playChime: boolean;
  autoPlayLoudspeaker: boolean;
}

export const defaultSettings: AppSettings = {
  ttsProvider: (process.env.DEFAULT_TTS_PROVIDER as any) || 'elevenlabs',
  edgeVoice: process.env.EDGE_VOICE || 'en-US-AriaNeural',
  openaiVoice: (process.env.OPENAI_VOICE as any) || 'alloy',
  elevenlabsVoiceId: process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL', // Bella (Female)
  speechRate: '+0%',
  speechPitch: '+0Hz',
  speechVolume: '+0%',
  announcementTemplate: 'Message from {sender}: {message}',
  filterContacts: [],
  ignoreGroups: false,
  minMessageLength: 1,
  maxMessageLength: 500,
  playChime: true,
  autoPlayLoudspeaker: true,
};

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',
  sessionDir: process.env.SESSION_DIR || path.join(process.cwd(), 'data', 'auth_info'),
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || '',
  webhookVerifyToken: process.env.WEBHOOK_VERIFY_TOKEN || 'whatsapp_webhook_secret_token',
};
