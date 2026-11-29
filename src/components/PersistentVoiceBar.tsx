import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Square,
  RotateCcw,
  Loader2,
  MessageSquare,
  Check,
} from 'lucide-react';
import { TtsProvider, VoiceState } from '../types/zeser';

interface PersistentVoiceBarProps {
  voiceState: VoiceState;
  isSpeaking: boolean;
  activeTtsProvider: TtsProvider;
  voiceRepliesEnabled: boolean;
  transcriptPreview: string;
  editableTranscript: string;
  onEditableTranscriptChange: (val: string) => void;
  onConfirmTranscript: () => void;
  onStartVoice: () => void;
  onStopListening: () => void;
  onStopSpeaking: () => void;
  onToggleVoiceReplies: () => void;
  onSubmitQuery: (text: string) => Promise<void>;
  onJumpToTranscript: () => void;
}

export const PersistentVoiceBar: React.FC<PersistentVoiceBarProps> = ({
  voiceState,
  isSpeaking,
  activeTtsProvider,
  voiceRepliesEnabled,
  transcriptPreview,
  editableTranscript,
  onEditableTranscriptChange,
  onConfirmTranscript,
  onStartVoice,
  onStopListening,
  onStopSpeaking,
  onToggleVoiceReplies,
  onSubmitQuery,
  onJumpToTranscript,
}) => {
  const [quickInput, setQuickInput] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickInput.trim();
    if (!cleaned) return;
    setQuickInput('');
    await onSubmitQuery(cleaned);
  };

  const statusText =
    voiceState === 'listening'
      ? transcriptPreview || 'Listening...'
      : voiceState === 'processing' || voiceState === 'requesting_permission'
      ? 'Processing...'
      : isSpeaking && activeTtsProvider === 'elevenlabs'
      ? 'Speaking (ElevenLabs)'
      : isSpeaking && activeTtsProvider === 'gemini_tts'
      ? 'Speaking (Charon)'
      : isSpeaking && activeTtsProvider === 'browser_speech'
      ? 'Speaking (Browser)'
      : voiceState === 'error'
      ? 'Mic error — retry or type'
      : 'Order with voice';

  return (
    <aside
      aria-label="Persistent ZESER voice bar"
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:w-[480px] z-40 rounded-2xl bg-[#0B1324]/95 text-[#FAF7F2] border border-[#FAF7F2]/15 shadow-2xl backdrop-blur-md px-3 py-2.5 space-y-2"
    >
      {voiceState === 'interpreted' && (
        <div className="flex items-center gap-1.5 border-b border-[#FAF7F2]/10 pb-2">
          <input
            type="text"
            aria-label="Edit heard command"
            value={editableTranscript}
            onChange={(e) => onEditableTranscriptChange(e.target.value)}
            className="flex-1 rounded-lg bg-[#131E36] border border-[#F5A623]/50 px-2.5 py-1.5 text-xs text-[#FAF7F2] focus:outline-none"
          />
          <button
            type="button"
            onClick={onConfirmTranscript}
            className="inline-flex items-center gap-1 rounded-lg bg-[#F5A623] px-2.5 py-1.5 text-xs font-semibold text-[#0B1324] hover:bg-[#fbb43b]"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
          <button
            type="button"
            onClick={onStartVoice}
            aria-label="Retry voice capture"
            className="rounded-lg border border-[#FAF7F2]/20 p-1.5 text-[#FAF7F2]/80 hover:bg-[#FAF7F2]/10"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-2">
        {/* Mic / Stop / Retry Trigger */}
        <button
          type="button"
          onClick={voiceState === 'listening' ? onStopListening : onStartVoice}
          disabled={voiceState === 'processing' || voiceState === 'requesting_permission'}
          aria-label={voiceState === 'listening' ? 'Stop listening' : 'Speak to ZESER'}
          className={`shrink-0 flex items-center justify-center w-10 h-10 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A623] ${
            voiceState === 'listening'
              ? 'bg-[#DC2626] text-white'
              : voiceState === 'error'
              ? 'bg-[#FAF7F2]/15 text-[#F5A623]'
              : 'bg-[#F5A623] text-[#0B1324] hover:bg-[#fbb43b]'
          }`}
        >
          {voiceState === 'processing' || voiceState === 'requesting_permission' ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : voiceState === 'listening' ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : voiceState === 'error' ? (
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {/* Inline Quick Command Input */}
        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-1.5 min-w-0">
          <label htmlFor="zeser-persistent-input" className="sr-only">
            Voice or quick command
          </label>
          <input
            id="zeser-persistent-input"
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder={statusText}
            className="w-full rounded-xl bg-[#131E36] border border-[#FAF7F2]/15 px-3 py-2 text-xs sm:text-sm text-[#FAF7F2] placeholder:text-[#FAF7F2]/65 focus:border-[#F5A623] focus:outline-none min-h-[40px]"
          />
          <button
            type="submit"
            disabled={!quickInput.trim() || voiceState === 'processing'}
            aria-label="Send command"
            className="shrink-0 rounded-xl bg-[#FAF7F2]/12 hover:bg-[#FAF7F2]/22 disabled:opacity-40 p-2.5 text-[#FAF7F2] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        {/* Interrupt / Voice Toggle / Transcript Jump */}
        {isSpeaking ? (
          <button
            type="button"
            onClick={onStopSpeaking}
            aria-label="Stop speaking"
            title="Interrupt / Stop speech"
            className="shrink-0 rounded-xl bg-[#DC2626]/90 hover:bg-[#DC2626] p-2.5 text-white transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleVoiceReplies}
            aria-label={voiceRepliesEnabled ? 'Mute voice replies' : 'Enable voice replies'}
            title={voiceRepliesEnabled ? 'Voice replies On' : 'Voice replies Off'}
            className="shrink-0 rounded-xl border border-[#FAF7F2]/15 hover:bg-[#FAF7F2]/10 p-2.5 text-[#FAF7F2] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {voiceRepliesEnabled ? (
              <Volume2 className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#FAF7F2]/55" aria-hidden="true" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onJumpToTranscript}
          aria-label="Jump to full voice console"
          title="Open voice console"
          className="hidden sm:flex shrink-0 rounded-xl border border-[#FAF7F2]/15 hover:bg-[#FAF7F2]/10 p-2.5 text-[#FAF7F2]/80 transition-colors min-h-[40px] min-w-[40px] items-center justify-center"
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
};
