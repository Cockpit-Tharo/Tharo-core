import axios from 'axios';
import FormData from 'form-data';
import { logAiUsage } from '../ai/geminiService';

const SONIOX_BASE_URL = 'https://api.soniox.com/v1';

export interface SonioxUtterance {
  speaker: string;
  text: string;
  startMs?: number;
  endMs?: number;
}

export interface SonioxTranscriptionResult {
  fullText: string;
  utterances: SonioxUtterance[];
  durationSeconds: number;
}

export function isSonioxConfigured(): boolean {
  const key = process.env.SONIOX_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes('your_soniox'));
}

/**
 * Estimates audio duration in seconds cleanly when carrier/header metadata is omitted.
 */
export function estimateAudioDurationSeconds(audioBuffer: Buffer, filename: string = 'audio.mp3'): number {
  const ext = filename.split('.').pop()?.toLowerCase() || 'mp3';
  const bytesPerSecond = ext === 'wav' ? 32000 : ext === 'webm' ? 16000 : ext === 'ogg' ? 6000 : 12000;
  return Math.max(1, Math.round(audioBuffer.length / bytesPerSecond));
}

function buildUtterancesFromTokens(tokens: Array<{ text?: string; speaker?: string; start_ms?: number; end_ms?: number }>): {
  fullText: string;
  utterances: SonioxUtterance[];
} {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { fullText: '', utterances: [] };
  }

  const utterances: SonioxUtterance[] = [];
  let currentSpeaker = String(tokens[0]?.speaker || '1');
  let bufferText = '';
  let startMs = tokens[0]?.start_ms;
  let endMs = tokens[0]?.end_ms;

  for (const tok of tokens) {
    const spk = String(tok.speaker || currentSpeaker);
    const piece = String(tok.text || '');
    if (spk !== currentSpeaker && bufferText.trim()) {
      utterances.push({
        speaker: `Speaker ${currentSpeaker}`,
        text: bufferText.trim(),
        startMs,
        endMs
      });
      currentSpeaker = spk;
      bufferText = piece;
      startMs = tok.start_ms;
      endMs = tok.end_ms;
    } else {
      bufferText += piece;
      if (typeof tok.end_ms === 'number') endMs = tok.end_ms;
    }
  }

  if (bufferText.trim()) {
    utterances.push({
      speaker: `Speaker ${currentSpeaker}`,
      text: bufferText.trim(),
      startMs,
      endMs
    });
  }

  const fullText = utterances.length > 0
    ? utterances.map((u) => `${u.speaker}: ${u.text}`).join('\n')
    : tokens.map((t) => String(t.text || '')).join('').trim();

  return { fullText, utterances };
}

/**
 * Primary Speech-to-Text engine using Soniox Async REST API.
 * Includes free speaker diarization & native Hinglish / Indian code-switching.
 */
export async function transcribeAudioWithSonioxAsync(
  audioBuffer: Buffer,
  filename: string = 'audio.mp3',
  options: { diarize?: boolean; languageHints?: string[]; timeoutMs?: number } = {}
): Promise<SonioxTranscriptionResult> {
  const apiKey = process.env.SONIOX_API_KEY;
  if (!apiKey || !isSonioxConfigured()) {
    throw new Error('SONIOX_API_KEY is not configured.');
  }

  const headers = { Authorization: `Bearer ${apiKey}` };
  let uploadedFileId: string | null = null;
  let transcriptionId: string | null = null;

  try {
    // 1. Upload audio buffer
    const form = new FormData();
    form.append('file', audioBuffer, { filename });

    const uploadRes = await axios.post(`${SONIOX_BASE_URL}/files`, form, {
      headers: { ...headers, ...form.getHeaders() },
      timeout: 20000
    });
    uploadedFileId = uploadRes.data?.id;
    if (!uploadedFileId) {
      throw new Error('Soniox upload did not return file id.');
    }

    // 2. Create async transcription job
    const createRes = await axios.post(
      `${SONIOX_BASE_URL}/transcriptions`,
      {
        file_id: uploadedFileId,
        model: process.env.SONIOX_ASYNC_MODEL || 'stt-async-v3',
        language_hints: options.languageHints || ['en', 'hi'],
        enable_speaker_diarization: options.diarize ?? true
      },
      { headers: { ...headers, 'Content-Type': 'application/json' }, timeout: 15000 }
    );
    transcriptionId = createRes.data?.id;
    if (!transcriptionId) {
      throw new Error('Soniox transcription job did not return id.');
    }

    // 3. Poll until completed or bounded timeout
    const deadline = Date.now() + (options.timeoutMs ?? 45000);
    let audioDurationMs = 0;
    let completed = false;

    while (Date.now() < deadline) {
      const statusRes = await axios.get(`${SONIOX_BASE_URL}/transcriptions/${transcriptionId}`, {
        headers,
        timeout: 10000
      });
      const status = String(statusRes.data?.status || '').toLowerCase();
      if (typeof statusRes.data?.audio_duration_ms === 'number') {
        audioDurationMs = statusRes.data.audio_duration_ms;
      }

      if (status === 'completed') {
        completed = true;
        break;
      }
      if (status === 'error' || status === 'failed') {
        throw new Error(statusRes.data?.error_message || 'Soniox async transcription failed.');
      }

      await new Promise((resolve) => setTimeout(resolve, 900));
    }

    if (!completed) {
      throw new Error('Soniox async transcription timed out before reaching completed status.');
    }

    // 4. Fetch structured tokens & transcript text
    const txRes = await axios.get(`${SONIOX_BASE_URL}/transcriptions/${transcriptionId}/transcript`, {
      headers,
      timeout: 15000
    });

    const tokens = txRes.data?.tokens;
    const rawText = String(txRes.data?.text || '').trim();
    const built = buildUtterancesFromTokens(tokens);
    const fullText = (options.diarize ?? true) && built.utterances.length > 1
      ? built.fullText
      : rawText || built.fullText;

    const durationSeconds = audioDurationMs > 0
      ? Math.max(1, Math.round(audioDurationMs / 1000))
      : estimateAudioDurationSeconds(audioBuffer, filename);

    return {
      fullText: fullText.trim(),
      utterances: built.utterances,
      durationSeconds
    };
  } finally {
    // Best-effort Soniox storage cleanup
    if (transcriptionId) {
      axios.delete(`${SONIOX_BASE_URL}/transcriptions/${transcriptionId}`, { headers }).catch(() => {});
    }
    if (uploadedFileId) {
      axios.delete(`${SONIOX_BASE_URL}/files/${uploadedFileId}`, { headers }).catch(() => {});
    }
  }
}

/**
 * Issues a short-lived temporary WebSocket key for direct live browser mic streaming.
 */
export async function issueSonioxTemporaryKey(
  maxDurationSeconds: number = 60,
  tenantId?: string
): Promise<{
  available: boolean;
  apiKey?: string;
  websocketUrl: string;
  expiresInSeconds: number;
  maxDurationSeconds: number;
  fallbackMode: 'multipart_upload';
}> {
  const websocketUrl = 'wss://stt-rt.soniox.com/transcribe-websocket';
  if (!isSonioxConfigured()) {
    return {
      available: false,
      websocketUrl,
      expiresInSeconds: 0,
      maxDurationSeconds,
      fallbackMode: 'multipart_upload'
    };
  }

  const startedAt = Date.now();
  try {
    const res = await axios.post(
      `${SONIOX_BASE_URL}/auth/temporary-api-key`,
      {
        usage_type: 'transcribe_websocket',
        expires_in_seconds: 120,
        client_reference_id: tenantId ? `tharo_${tenantId}_${Date.now()}` : `tharo_${Date.now()}`
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.SONIOX_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 8000
      }
    );

    if (res.data?.api_key) {
      if (tenantId) {
        void logAiUsage({
          tenantId,
          mode: 'voice_analysis',
          operationType: 'stt',
          keySource: 'default_pipo',
          provider: 'soniox',
          model: 'stt-rt-v3',
          audioDurationSeconds: maxDurationSeconds,
          latencyMs: Date.now() - startedAt,
          succeeded: true,
        });
      }
      return {
        available: true,
        apiKey: String(res.data.api_key),
        websocketUrl,
        expiresInSeconds: 120,
        maxDurationSeconds,
        fallbackMode: 'multipart_upload'
      };
    }
  } catch (err: any) {
    if (tenantId) {
      void logAiUsage({
        tenantId,
        mode: 'voice_analysis',
        operationType: 'stt',
        keySource: 'default_pipo',
        provider: 'soniox',
        model: 'stt-rt-v3',
        audioDurationSeconds: 0,
        latencyMs: Date.now() - startedAt,
        succeeded: false,
        errorMessage: err?.message,
      });
    }
    console.warn('[Soniox] Temporary WS key request failed, falling back to multipart upload:', err.message);
  }

  return {
    available: false,
    websocketUrl,
    expiresInSeconds: 0,
    maxDurationSeconds,
    fallbackMode: 'multipart_upload'
  };
}
