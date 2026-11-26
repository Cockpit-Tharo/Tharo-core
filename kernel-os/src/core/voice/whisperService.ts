import FormData from 'form-data';
import axios from 'axios';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';

/**
 * Auto-Transcribes Inbound WhatsApp Audio Voice Notes (.ogg) using Groq Whisper-large-v3.
 * Free tier provides 7,200 seconds of audio transcription per day at ₹0 cost.
 */
export async function transcribeAudioStream(audioBuffer: Buffer, filename: string = 'voice_note.ogg'): Promise<string> {
  if (!GROQ_API_KEY) {
    console.warn('[Whisper] GROQ_API_KEY not configured. Skipping voice transcription.');
    return '';
  }

  try {
    const ext = filename.split('.').pop()?.toLowerCase();
    const contentType =
      ext === 'mp3'
        ? 'audio/mpeg'
        : ext === 'wav'
        ? 'audio/wav'
        : ext === 'm4a'
        ? 'audio/mp4'
        : 'audio/ogg';

    // Build form data for Groq Audio API
    const formData = new FormData();
    formData.append('file', audioBuffer, {
      filename,
      contentType
    });
    formData.append('model', 'whisper-large-v3');
    formData.append('response_format', 'verbose_json');
    formData.append('temperature', '0.0');

    const response = await axios.post('https://api.groq.com/openai/v1/audio/transcriptions', formData, {
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        ...formData.getHeaders()
      },
      timeout: 30000 // 30 second timeout for longer call recordings
    });

    const transcription = response.data?.text || '';
    console.log(`[Whisper] Transcribed audio in ${response.data?.duration || 0}s: "${transcription}"`);
    return transcription.trim();
  } catch (err: any) {
    console.error('[Whisper Error] Voice transcription failed:', err.response?.data || err.message);
    return '';
  }
}
