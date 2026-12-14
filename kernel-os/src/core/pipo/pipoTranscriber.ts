import { transcribeAudioResilient } from '../voice/whisperService';

/**
 * Transcribe Pipo voice commands using Soniox Primary + Groq Whisper Backup.
 * Supports Indian English, Hindi, and Hinglish.
 * Falls back gracefully to deterministic sandbox transcript in offline local dev.
 */
export async function transcribeAudioWithGroq(
  audioBuffer: Buffer,
  filename: string = 'audio.webm',
  vertical: string = 'clinic'
): Promise<string> {
  const result = await transcribeAudioResilient(audioBuffer, filename, {
    diarize: false,
    languageHints: ['en', 'hi'],
    vertical,
  });

  if (result.text) {
    return result.text;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Speech-to-text transcription unavailable in production');
  }

  // Offline local sandbox fallback when neither SONIOX_API_KEY nor GROQ_API_KEY is configured
  if (vertical === 'salon') {
    return 'Book Keratin Hair Spa for Kavita Sundaram tomorrow at 4 PM';
  }
  if (vertical === 'broker_os' || vertical === 'developer_os' || vertical === 'real_estate') {
    return 'Schedule site visit for Rohan at Skyline Elysium tomorrow 4 PM';
  }
  return 'Book consultation for Mrs. Gupta with Dr. Sneha tomorrow at 4 PM for tooth extraction';
}
