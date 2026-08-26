import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import OpenAI from 'openai';
import axios from 'axios';
import { Readable } from 'stream';
import { AppSettings, config } from '../config';

export interface VoiceOption {
  id: string;
  name: string;
  lang: string;
  gender?: string;
  provider: 'edge' | 'openai' | 'elevenlabs';
}

export class TTSService {
  private openai: OpenAI | null = null;
  private edgeTts: MsEdgeTTS;

  // Popular curated Edge voices
  public static readonly POPULAR_EDGE_VOICES: VoiceOption[] = [
    { id: 'en-US-AriaNeural', name: 'Aria (US English - Female)', lang: 'en-US', gender: 'Female', provider: 'edge' },
    { id: 'en-US-GuyNeural', name: 'Guy (US English - Male)', lang: 'en-US', gender: 'Male', provider: 'edge' },
    { id: 'en-US-JennyNeural', name: 'Jenny (US English - Female)', lang: 'en-US', gender: 'Female', provider: 'edge' },
    { id: 'en-GB-SoniaNeural', name: 'Sonia (UK English - Female)', lang: 'en-GB', gender: 'Female', provider: 'edge' },
    { id: 'en-GB-RyanNeural', name: 'Ryan (UK English - Male)', lang: 'en-GB', gender: 'Male', provider: 'edge' },
    { id: 'en-IN-NeerjaNeural', name: 'Neerja (Indian English - Female)', lang: 'en-IN', gender: 'Female', provider: 'edge' },
    { id: 'en-IN-PrabhatNeural', name: 'Prabhat (Indian English - Male)', lang: 'en-IN', gender: 'Male', provider: 'edge' },
    { id: 'hi-IN-SwaraNeural', name: 'Swara (Hindi - Female)', lang: 'hi-IN', gender: 'Female', provider: 'edge' },
    { id: 'hi-IN-MadhurNeural', name: 'Madhur (Hindi - Male)', lang: 'hi-IN', gender: 'Male', provider: 'edge' },
    { id: 'es-ES-ElviraNeural', name: 'Elvira (Spanish - Female)', lang: 'es-ES', gender: 'Female', provider: 'edge' },
    { id: 'es-MX-DaliaNeural', name: 'Dalia (Mexican Spanish - Female)', lang: 'es-MX', gender: 'Female', provider: 'edge' },
    { id: 'fr-FR-DeniseNeural', name: 'Denise (French - Female)', lang: 'fr-FR', gender: 'Female', provider: 'edge' },
    { id: 'de-DE-KatjaNeural', name: 'Katja (German - Female)', lang: 'de-DE', gender: 'Female', provider: 'edge' },
    { id: 'pt-BR-FranciscaNeural', name: 'Francisca (Portuguese - Female)', lang: 'pt-BR', gender: 'Female', provider: 'edge' },
    { id: 'ar-SA-ZariyahNeural', name: 'Zariyah (Arabic - Female)', lang: 'ar-SA', gender: 'Female', provider: 'edge' },
    { id: 'ja-JP-NanamiNeural', name: 'Nanami (Japanese - Female)', lang: 'ja-JP', gender: 'Female', provider: 'edge' },
  ];

  public static readonly OPENAI_VOICES: VoiceOption[] = [
    { id: 'alloy', name: 'Alloy (Neutral, versatile)', lang: 'en', provider: 'openai' },
    { id: 'echo', name: 'Echo (Warm, balanced)', lang: 'en', provider: 'openai' },
    { id: 'fable', name: 'Fable (British accent, expressive)', lang: 'en', provider: 'openai' },
    { id: 'onyx', name: 'Onyx (Deep, authoritative)', lang: 'en', provider: 'openai' },
    { id: 'nova', name: 'Nova (Energetic, bright)', lang: 'en', provider: 'openai' },
    { id: 'shimmer', name: 'Shimmer (Clear, emotional)', lang: 'en', provider: 'openai' },
  ];

  public static readonly ELEVENLABS_VOICES: VoiceOption[] = [
    { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella (Soft & Pleasant - Female)', lang: 'en-US', gender: 'Female', provider: 'elevenlabs' },
    { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah (Professional - Female)', lang: 'en-US', gender: 'Female', provider: 'elevenlabs' },
    { id: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice (Confident & Clear - Female)', lang: 'en-GB', gender: 'Female', provider: 'elevenlabs' },
    { id: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily (Warm British - Female)', lang: 'en-GB', gender: 'Female', provider: 'elevenlabs' },
    { id: 'cgSgspJ2msm6clMCkdW9', name: 'Jessica (Friendly American - Female)', lang: 'en-US', gender: 'Female', provider: 'elevenlabs' },
    { id: 'XrExE9yKIg1WjnnlVkGX', name: 'Matilda (Warm & Expressive - Female)', lang: 'en-US', gender: 'Female', provider: 'elevenlabs' },
    { id: 'FGY2WhTYpPnrIDTdsKH5', name: 'Laura (Enthusiastic - Female)', lang: 'en-US', gender: 'Female', provider: 'elevenlabs' },
  ];

  constructor() {
    this.edgeTts = new MsEdgeTTS();
    if (config.openaiApiKey) {
      this.openai = new OpenAI({ apiKey: config.openaiApiKey });
    }
  }

  public updateOpenAIKey(apiKey: string) {
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
    } else {
      this.openai = null;
    }
  }

  /**
   * Synthesize text to speech MP3 audio buffer
   */
  public async synthesize(text: string, settings: AppSettings): Promise<{ audioBuffer: Buffer; mimeType: string }> {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new Error('Text to synthesize cannot be empty');
    }

    switch (settings.ttsProvider) {
      case 'openai':
        return await this.synthesizeOpenAI(trimmed, settings);
      case 'elevenlabs':
        return await this.synthesizeElevenLabs(trimmed, settings);
      case 'edge':
      default:
        return await this.synthesizeEdge(trimmed, settings);
    }
  }

  /**
   * Synthesize using Free Microsoft Edge Neural TTS
   */
  private async synthesizeEdge(text: string, settings: AppSettings): Promise<{ audioBuffer: Buffer; mimeType: string }> {
    try {
      const voice = settings.edgeVoice || 'en-US-AriaNeural';
      await this.edgeTts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
      
      const { audioStream } = this.edgeTts.toStream(text, {
        rate: settings.speechRate || '+0%',
        pitch: settings.speechPitch || '+0Hz',
        volume: settings.speechVolume || '+0%',
      });

      const chunks: Buffer[] = [];
      return await new Promise((resolve, reject) => {
        audioStream.on('data', (chunk: Buffer) => chunks.push(chunk));
        audioStream.on('end', () => {
          const audioBuffer = Buffer.concat(chunks);
          resolve({ audioBuffer, mimeType: 'audio/mpeg' });
        });
        audioStream.on('error', (err: any) => reject(err));
      });
    } catch (err: any) {
      console.error('[TTS] Edge TTS error, falling back if possible:', err.message || err);
      throw new Error(`Edge TTS generation failed: ${err.message || err}`);
    }
  }

  /**
   * Synthesize using OpenAI TTS API
   */
  private async synthesizeOpenAI(text: string, settings: AppSettings): Promise<{ audioBuffer: Buffer; mimeType: string }> {
    if (!this.openai && !config.openaiApiKey) {
      throw new Error('OpenAI API Key is not configured. Please add OPENAI_API_KEY in settings or .env');
    }
    const client = this.openai || new OpenAI({ apiKey: config.openaiApiKey });
    const voice = (settings.openaiVoice || 'alloy') as any;

    const response = await client.audio.speech.create({
      model: 'tts-1',
      voice: voice,
      input: text,
      response_format: 'mp3',
    });

    const arrayBuffer = await response.arrayBuffer();
    return {
      audioBuffer: Buffer.from(arrayBuffer),
      mimeType: 'audio/mpeg',
    };
  }

  /**
   * Synthesize using ElevenLabs API
   */
  private async synthesizeElevenLabs(text: string, settings: AppSettings): Promise<{ audioBuffer: Buffer; mimeType: string }> {
    const apiKey = config.elevenlabsApiKey;
    if (!apiKey) {
      throw new Error('ElevenLabs API Key is not configured. Please add ELEVENLABS_API_KEY in settings or .env');
    }
    const voiceId = settings.elevenlabsVoiceId || 'EXAVITQu4vr4xnSDxMaL'; // Bella (Female default)

    const response = await axios.post(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        text: text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      },
      {
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        responseType: 'arraybuffer',
      }
    );

    return {
      audioBuffer: Buffer.from(response.data),
      mimeType: 'audio/mpeg',
    };
  }

  /**
   * Get all available voices by provider
   */
  public getVoices(provider: string = 'edge'): VoiceOption[] {
    if (provider === 'openai') {
      return TTSService.OPENAI_VOICES;
    }
    if (provider === 'elevenlabs') {
      return TTSService.ELEVENLABS_VOICES;
    }
    return TTSService.POPULAR_EDGE_VOICES;
  }
}
