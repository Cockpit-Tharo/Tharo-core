import FormData from 'form-data';
import axios from 'axios';
import {
  isSonioxConfigured,
  transcribeAudioWithSonioxAsync,
  estimateAudioDurationSeconds,
  SonioxUtterance
} from './sonioxService';
import { logAiUsage } from '../ai/geminiService';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';

export interface ResilientTranscriptionResult {
  text: string;
  utterances: SonioxUtterance[];
  durationSeconds: number;
  providerUsed: 'soniox' | 'groq_whisper' | 'dev_fallback';
}

export function buildWhisperVocabularyPrompt(vertical?: string): string {
  const v = String(vertical || '').trim().toLowerCase();
  if (v === 'salon') {
    return 'Indian English and Hinglish Salon & Spa voice command (Roman Latin or Devanagari Hindi script ONLY — never Arabic or Urdu script). Examples: Book Keratin Hair Spa, French Balayage, HydraFacial, Mani-Pedi, Gel Polish, Bridal Makeup for Ananya Sharma 9820001001 with stylist Priya, aaj shaam 4 baje, kal subah 11 baje, VIP client, loyalty points, restock shampoo inventory, POS invoice.';
  }
  if (v === 'dental' || v === 'clinic') {
    return 'Indian English and Hinglish Dental Clinic voice command (Roman Latin or Devanagari Hindi script ONLY — never Arabic or Urdu script). Examples: Book root canal, scaling and polishing, dental implant consultation for Ramesh 9820001001 with Dr. Sneha tomorrow 4 PM, aaj shaam 5 baje.';
  }
  return 'Indian English and Hinglish real estate brokerage voice command (Roman Latin or Devanagari Hindi script ONLY — never Arabic or Urdu script). Examples: Add client Himank Lalani 9167672850, book site visit at Mumbai apartment in Worli or Bandra, 2BHK, 3BHK, 4BHK, budget 3 Cr, 85 Lakhs, aaj shaam 4 baje, kal subah 11 baje, CP tag, follow-up callback task.';
}

/**
 * Backup Transcription via Groq Whisper-large-v3 (Preserved cleanly as automatic failover).
 */
export async function transcribeWithGroqWhisperBackup(
  audioBuffer: Buffer,
  filename: string = 'voice_note.ogg',
  vertical?: string
): Promise<{ text: string; durationSeconds: number }> {
  const apiKey = process.env.GROQ_API_KEY || GROQ_API_KEY;
  if (!apiKey || !apiKey.trim() || apiKey === 'your_groq_api_key') {
    return { text: '', durationSeconds: estimateAudioDurationSeconds(audioBuffer, filename) };
  }

  const ext = filename.split('.').pop()?.toLowerCase();
  const contentType =
    ext === 'mp3'
      ? 'audio/mpeg'
      : ext === 'wav'
      ? 'audio/wav'
      : ext === 'm4a'
      ? 'audio/mp4'
      : ext === 'webm'
      ? 'audio/webm'
      : 'audio/ogg';

  const formData = new FormData();
  formData.append('file', audioBuffer, { filename, contentType });
  formData.append('model', 'whisper-large-v3');
  formData.append('response_format', 'verbose_json');
  formData.append('temperature', '0.0');
  formData.append('prompt', buildWhisperVocabularyPrompt(vertical));

  const response = await axios.post('https://api.groq.com/openai/v1/audio/transcriptions', formData, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...formData.getHeaders()
    },
    timeout: 30000
  });

  const text = String(response.data?.text || '').trim();
  const durationSeconds = Math.max(
    1,
    Math.round(Number(response.data?.duration || estimateAudioDurationSeconds(audioBuffer, filename)))
  );
  console.log(`[Whisper Backup] Transcribed audio (${durationSeconds}s): "${text.slice(0, 80)}"`);
  return { text, durationSeconds };
}

/**
 * Resilient STT entry point:
 * 1. Tries Soniox Async primary (free speaker diarization + Hinglish code-switching).
 * 2. Automatically fails over to Groq Whisper backup if Soniox errors, times out, or is unconfigured.
 */
export async function transcribeAudioResilient(
  audioBuffer: Buffer,
  filename: string = 'voice_note.ogg',
  options: { diarize?: boolean; languageHints?: string[]; maxDurationSeconds?: number; tenantId?: string; vertical?: string } = {}
): Promise<ResilientTranscriptionResult> {
  const estimatedDuration = estimateAudioDurationSeconds(audioBuffer, filename);
  const sttStartedAt = Date.now();

  if (isSonioxConfigured()) {
    try {
      const res = await transcribeAudioWithSonioxAsync(audioBuffer, filename, {
        diarize: options.diarize ?? true,
        languageHints: options.languageHints || ['en', 'hi']
      });
      if (options.tenantId) {
        void logAiUsage({
          tenantId: options.tenantId,
          mode: 'voice_analysis',
          operationType: 'stt',
          keySource: 'default_pipo',
          provider: 'soniox',
          model: process.env.SONIOX_ASYNC_MODEL || 'stt-async-v3',
          audioDurationSeconds: res.durationSeconds || estimatedDuration,
          latencyMs: Date.now() - sttStartedAt,
          succeeded: Boolean(res.fullText),
        });
      }
      if (res.fullText) {
        if (options.maxDurationSeconds && res.durationSeconds > options.maxDurationSeconds) {
          throw new Error(`AUDIO_DURATION_EXCEEDED:${res.durationSeconds}`);
        }
        return {
          text: res.fullText,
          utterances: res.utterances,
          durationSeconds: res.durationSeconds,
          providerUsed: 'soniox'
        };
      }
    } catch (err: any) {
      if (String(err?.message || '').startsWith('AUDIO_DURATION_EXCEEDED:')) {
        throw err;
      }
      if (options.tenantId) {
        void logAiUsage({
          tenantId: options.tenantId,
          mode: 'voice_analysis',
          operationType: 'stt',
          keySource: 'default_pipo',
          provider: 'soniox',
          model: process.env.SONIOX_ASYNC_MODEL || 'stt-async-v3',
          audioDurationSeconds: estimatedDuration,
          latencyMs: Date.now() - sttStartedAt,
          succeeded: false,
          errorMessage: err?.message,
        });
      }
      console.warn('[STT Failover] Soniox failed/unavailable, failing over to Groq Whisper backup:', err.message);
    }
  }

  const groqStartedAt = Date.now();
  try {
    const groqRes = await transcribeWithGroqWhisperBackup(audioBuffer, filename, options.vertical);
    if (options.tenantId) {
      void logAiUsage({
        tenantId: options.tenantId,
        mode: 'voice_analysis',
        operationType: 'stt',
        keySource: 'default_pipo',
        provider: 'groq',
        model: 'whisper-large-v3',
        audioDurationSeconds: groqRes.durationSeconds || estimatedDuration,
        latencyMs: Date.now() - groqStartedAt,
        succeeded: Boolean(groqRes.text),
      });
    }
    if (options.maxDurationSeconds && groqRes.durationSeconds > options.maxDurationSeconds) {
      throw new Error(`AUDIO_DURATION_EXCEEDED:${groqRes.durationSeconds}`);
    }
    if (groqRes.text) {
      return {
        text: groqRes.text,
        utterances: [],
        durationSeconds: groqRes.durationSeconds,
        providerUsed: 'groq_whisper'
      };
    }
  } catch (err: any) {
    if (String(err?.message || '').startsWith('AUDIO_DURATION_EXCEEDED:')) {
      throw err;
    }
    if (options.tenantId) {
      void logAiUsage({
        tenantId: options.tenantId,
        mode: 'voice_analysis',
        operationType: 'stt',
        keySource: 'default_pipo',
        provider: 'groq',
        model: 'whisper-large-v3',
        audioDurationSeconds: estimatedDuration,
        latencyMs: Date.now() - groqStartedAt,
        succeeded: false,
        errorMessage: err?.message,
      });
    }
    console.error('[Whisper Backup Error] Backup STT failed:', err.message);
  }

  return {
    text: '',
    utterances: [],
    durationSeconds: estimatedDuration,
    providerUsed: 'dev_fallback'
  };
}

/**
 * Legacy helper signature preserved for WhatsApp Inbound Voice Notes (webhookRouter.ts).
 */
export async function transcribeAudioStream(
  audioBuffer: Buffer,
  filename: string = 'voice_note.ogg',
  tenantId?: string
): Promise<string> {
  const result = await transcribeAudioResilient(audioBuffer, filename, { diarize: false, tenantId });
  return result.text;
}
