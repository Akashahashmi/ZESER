export const ZESER_GREETING_TEXT =
  'Hello! Welcome to ZESER. What would you like to eat today?';

export const CHARON_VOICE_NAME = 'Charon' as const;

/**
 * Strips internal emotion markers ([calm], <breath>), stage directions,
 * or markdown characters so TTS never reads technical metadata aloud.
 */
export function sanitizeTextForSpeech(raw: string): string {
  return raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Selects an English browser SpeechSynthesis voice strictly as final fallback
 * when both server-side TTS providers (ElevenLabs and Gemini) are unavailable.
 */
export function selectBrowserFallbackVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const englishVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('en')
  );
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  return (
    pool.find((v) => v.lang.toLowerCase() === 'en-in') ||
    pool.find((v) => v.default) ||
    pool[0] ||
    null
  );
}
