import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  RotateCcw,
  Pencil,
  ExternalLink,
  Loader2,
  Check,
} from 'lucide-react';
import { AssistantMessage, VoiceState } from '../types/zeser';
import { sanitizeExternalHttpUrl } from '../utils/safeUrl';

interface VoiceAssistantProps {
  messages: AssistantMessage[];
  voiceState: VoiceState;
  onSubmitQuery: (text: string) => Promise<void>;
  voiceRepliesEnabled: boolean;
  onToggleVoiceReplies: () => void;
  onReplayGreeting: () => void;
  onPreviewVoice: () => void;
  activeVoiceLabel: string;
  isSpeaking: boolean;
  onStopSpeaking: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  transcriptPreview: string;
  editableTranscript: string;
  onEditableTranscriptChange: (val: string) => void;
  voiceError: string | null;
  speechError: string | null;
  onRetrySpeech: () => void;
  onRetryPrimaryTts?: () => void;
  showRetryPrimaryButton?: boolean;
  onDismissSpeechError: () => void;
  speechEngineLabel: 'web_speech' | 'mediarecorder' | 'unsupported';
  onStartVoice: () => void;
  onStopListening: () => void;
  onConfirmTranscript: () => void;
}

const STARTER_PROMPTS = [
  'Find good biryani places near me',
  'Open the second one',
  'Add two chicken biryanis',
  'Compare the top two places',
  'What is my total?',
  'Book this',
];

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  messages,
  voiceState,
  onSubmitQuery,
  voiceRepliesEnabled,
  onToggleVoiceReplies,
  onReplayGreeting,
  onPreviewVoice,
  activeVoiceLabel,
  isSpeaking,
  onStopSpeaking,
  inputRef,
  transcriptPreview,
  editableTranscript,
  onEditableTranscriptChange,
  voiceError,
  speechError,
  onRetrySpeech,
  onRetryPrimaryTts,
  showRetryPrimaryButton = false,
  onDismissSpeechError,
  speechEngineLabel,
  onStartVoice,
  onStopListening,
  onConfirmTranscript,
}) => {
  const [textInput, setTextInput] = useState('');
  const historyContainerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef<number>(messages.length);

  useEffect(() => {
    const container = historyContainerRef.current;
    if (container && messages.length > prevMessageCountRef.current) {
      container.scrollTop = container.scrollHeight;
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = textInput.trim();
    if (!cleaned) return;
    setTextInput('');
    await onSubmitQuery(cleaned);
  };

  const stateLabel: Record<VoiceState, string> = {
    idle: 'Ready — speak or type any navigation, discovery, or ordering command',
    requesting_permission: 'Requesting microphone permission...',
    listening: transcriptPreview
      ? `Listening: "${transcriptPreview}"`
      : 'Listening... tap Stop when finished',
    processing: 'Executing your request...',
    interpreted: 'Review your spoken request before sending',
    responding: isSpeaking ? 'ZESER is speaking aloud' : 'ZESER responded',
    error: voiceError || 'Microphone error — retry or use text',
  };

  const browserCompatibilityNote =
    speechEngineLabel === 'web_speech'
      ? 'Voice input uses your browser’s free Web Speech API (Chrome, Edge, Safari). Text fallback is always active.'
      : speechEngineLabel === 'mediarecorder'
      ? 'Web Speech API is unavailable in this browser; using MediaRecorder + free-tier server transcription with text fallback.'
      : 'Live microphone speech recognition is unsupported in this browser; please use the text bar below.';

  return (
    <div className="rounded-3xl bg-[#0B1324] text-[#FAF7F2] p-5 sm:p-8 border border-[#0B1324]/15">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#FAF7F2]/10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F5A623]">
            ZESER Voice Concierge
          </p>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-[#FAF7F2]">
            Speak naturally, or type anytime
          </h2>
          <p className="mt-1 text-xs text-[#FAF7F2]/60">
            {browserCompatibilityNote} Voice: {activeVoiceLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReplayGreeting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FAF7F2]/20 bg-[#FAF7F2]/5 hover:bg-[#FAF7F2]/12 px-3 py-2 text-xs font-medium text-[#FAF7F2] transition-colors min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A623]"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#F5A623]" aria-hidden="true" />
            <span>Replay greeting</span>
          </button>

          <button
            type="button"
            onClick={onPreviewVoice}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FAF7F2]/20 bg-[#FAF7F2]/5 hover:bg-[#FAF7F2]/12 px-3 py-2 text-xs font-medium text-[#FAF7F2]/90 transition-colors min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A623]"
          >
            <span>Preview voice</span>
          </button>

          <button
            type="button"
            onClick={onToggleVoiceReplies}
            aria-pressed={voiceRepliesEnabled}
            className="inline-flex items-center gap-2 rounded-xl border border-[#FAF7F2]/20 bg-[#FAF7F2]/5 hover:bg-[#FAF7F2]/12 px-3.5 py-2 text-xs font-medium text-[#FAF7F2] transition-colors min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A623]"
          >
            {voiceRepliesEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
                <span>Voice replies: On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-[#FAF7F2]/60" aria-hidden="true" />
                <span>Voice replies: Off</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Central Microphone Stage */}
      <div className="py-6 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center">
          {voiceState === 'listening' && (
            <span
              aria-hidden="true"
              className="absolute inset-0 -m-3 rounded-full border-2 border-[#F5A623]/60 animate-ping"
            />
          )}
          <button
            type="button"
            onClick={onStartVoice}
            disabled={voiceState === 'requesting_permission' || voiceState === 'processing'}
            aria-label={voiceState === 'listening' ? 'Stop listening' : 'Start voice request'}
            className={`relative z-10 flex items-center justify-center w-20 h-20 rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5A623] ${
              voiceState === 'listening'
                ? 'bg-[#DC2626] text-white'
                : voiceState === 'error'
                ? 'bg-[#FAF7F2]/15 text-[#F5A623] border border-[#F5A623]/50'
                : 'bg-[#F5A623] text-[#0B1324] hover:bg-[#fbb43b]'
            }`}
          >
            {voiceState === 'processing' || voiceState === 'requesting_permission' ? (
              <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
            ) : voiceState === 'listening' ? (
              <MicOff className="w-8 h-8" aria-hidden="true" />
            ) : (
              <Mic className="w-8 h-8" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Accessible Status Text */}
        <p
          role="status"
          aria-live="polite"
          className="mt-4 text-sm font-medium text-[#FAF7F2]/90 max-w-lg"
        >
          {stateLabel[voiceState]}
        </p>

        {/* Stop / Retry controls when needed */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {voiceState === 'listening' && (
            <button
              type="button"
              onClick={onStopListening}
              className="rounded-lg border border-[#FAF7F2]/25 px-3 py-1.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#FAF7F2]/10"
            >
              Stop listening
            </button>
          )}
          {voiceState === 'error' && (
            <button
              type="button"
              onClick={onStartVoice}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF7F2]/15 px-3.5 py-2 text-xs font-semibold text-[#FAF7F2] hover:bg-[#FAF7F2]/25"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry microphone</span>
            </button>
          )}
          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="rounded-lg border border-[#FAF7F2]/25 px-3 py-1.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#FAF7F2]/10"
            >
              Interrupt / Stop audio
            </button>
          )}
        </div>

        {/* Interpreted Request Editor */}
        {voiceState === 'interpreted' && (
          <div className="mt-5 w-full max-w-xl rounded-2xl bg-[#131E36] border border-[#F5A623]/40 p-4 text-left">
            <label
              htmlFor="zeser-interpreted-input"
              className="block text-xs font-semibold text-[#F5A623]"
            >
              Heard request (edit if misheard):
            </label>
            <div className="mt-2 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Pencil
                  className="w-4 h-4 text-[#FAF7F2]/50 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="zeser-interpreted-input"
                  type="text"
                  value={editableTranscript}
                  onChange={(e) => onEditableTranscriptChange(e.target.value)}
                  className="w-full rounded-xl bg-[#0B1324] border border-[#FAF7F2]/20 pl-9 pr-3 py-2.5 text-sm text-[#FAF7F2] focus:border-[#F5A623] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onConfirmTranscript}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5A623] px-4 py-2.5 text-sm font-semibold text-[#0B1324] hover:bg-[#fbb43b] min-h-[42px]"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Send</span>
                </button>
                <button
                  type="button"
                  onClick={onStartVoice}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#FAF7F2]/20 px-3 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#FAF7F2]/10 min-h-[42px]"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Recoverable Speech Playback Notice / Error Banner */}
        {speechError && (
          <div
            role="alert"
            className="mt-4 w-full max-w-xl rounded-2xl bg-amber-950/60 border border-[#F5A623]/40 px-4 py-3 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <p className="text-xs text-[#FAF7F2]/90 leading-relaxed">{speechError}</p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRetrySpeech}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5A623] px-3 py-1.5 text-xs font-semibold text-[#0B1324] hover:bg-[#fbb43b]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry voice</span>
              </button>
              {showRetryPrimaryButton && onRetryPrimaryTts && (
                <button
                  type="button"
                  onClick={onRetryPrimaryTts}
                  className="rounded-lg border border-[#F5A623]/40 px-2.5 py-1.5 text-xs font-medium text-[#F5A623] hover:bg-[#F5A623]/10"
                >
                  Retry ElevenLabs
                </button>
              )}
              <button
                type="button"
                onClick={onDismissSpeechError}
                className="rounded-lg border border-[#FAF7F2]/20 px-2.5 py-1.5 text-xs text-[#FAF7F2]/80 hover:bg-[#FAF7F2]/10"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Conversation History */}
      {messages.length > 0 && (
        <div
          ref={historyContainerRef}
          className="mt-2 mb-5 max-h-72 overflow-y-auto space-y-3 pr-1"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[85%] bg-[#F5A623] text-[#0B1324] font-medium'
                  : 'mr-auto max-w-[92%] bg-[#131E36] text-[#FAF7F2] border border-[#FAF7F2]/10'
              }`}
            >
              <p>{msg.text}</p>

              {(msg.modelUsed ||
                (msg.executedTools && msg.executedTools.length > 0) ||
                (msg.ttsProvider && msg.ttsProvider !== 'none') ||
                msg.notice) && (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#FAF7F2]/65">
                  {msg.modelUsed && <span>AI: {msg.modelUsed}</span>}
                  {msg.executedTools && msg.executedTools.length > 0 && (
                    <>
                      {msg.modelUsed && <span aria-hidden="true">·</span>}
                      <span className="font-mono text-[#F5A623]/90">
                        Actions: {msg.executedTools.join(', ')}
                      </span>
                    </>
                  )}
                  {msg.ttsProvider && msg.ttsProvider !== 'none' && (
                    <>
                      {(msg.modelUsed || (msg.executedTools && msg.executedTools.length > 0)) && (
                        <span aria-hidden="true">·</span>
                      )}
                      <span className="text-[#F5A623]">
                        Audio:{' '}
                        {msg.voiceLabel ||
                          (msg.ttsProvider === 'elevenlabs'
                            ? 'ElevenLabs'
                            : msg.ttsProvider === 'gemini_tts'
                            ? 'Charon'
                            : 'Browser Speech')}
                      </span>
                    </>
                  )}
                  {msg.notice && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msg.notice}</span>
                    </>
                  )}
                </div>
              )}

              {msg.groundingLinks && msg.groundingLinks.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-[#FAF7F2]/10 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F5A623]">
                    Sources
                  </p>
                  <ul className="space-y-1.5">
                    {msg.groundingLinks.map((link, idx) => {
                      const safeHref = sanitizeExternalHttpUrl(link.uri);
                      if (!safeHref) return null;
                      return (
                        <li key={`${safeHref}-${idx}`} className="text-xs">
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[#FAF7F2] hover:text-[#F5A623] underline underline-offset-2"
                          >
                            <span>{link.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                          {link.reviewSnippet && (
                            <p className="text-[#FAF7F2]/65 mt-0.5 line-clamp-2">
                              {link.reviewSnippet}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Always-Available Text Input Fallback */}
      <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <label htmlFor="zeser-text-input" className="sr-only">
          Type your food craving or order command
        </label>
        <input
          ref={inputRef}
          id="zeser-text-input"
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder='Try "Find biryani near me", "Open the second one", or "Book this"'
          className="flex-1 rounded-xl bg-[#131E36] border border-[#FAF7F2]/20 px-4 py-3 text-sm text-[#FAF7F2] placeholder:text-[#FAF7F2]/45 focus:border-[#F5A623] focus:outline-none min-h-[46px]"
        />
        <button
          type="submit"
          disabled={voiceState === 'processing' || !textInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5A623] px-5 py-3 text-sm font-semibold text-[#0B1324] hover:bg-[#fbb43b] disabled:opacity-50 transition-colors min-h-[46px] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F2]"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>Ask ZESER</span>
        </button>
      </form>

      {/* Quick Conversational Prompt Buttons */}
      <div className="mt-4 flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSubmitQuery(prompt)}
            className="rounded-lg bg-[#FAF7F2]/8 hover:bg-[#FAF7F2]/15 border border-[#FAF7F2]/12 px-3 py-1.5 text-xs font-medium text-[#FAF7F2]/85 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A623]"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
};
