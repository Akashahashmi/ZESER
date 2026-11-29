import { useCallback, useEffect, useRef, useState } from 'react';
import { VoiceState } from '../types/zeser';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface UseVoiceInputOptions {
  voiceState: VoiceState;
  setVoiceState: (state: VoiceState) => void;
  onStopSpeaking: () => void;
  onSubmitQuery: (text: string) => Promise<void>;
  autoSendOnSpeechEnd?: boolean;
}

export function useVoiceInput({
  voiceState,
  setVoiceState,
  onStopSpeaking,
  onSubmitQuery,
  autoSendOnSpeechEnd = false,
}: UseVoiceInputOptions) {
  const [transcriptPreview, setTranscriptPreview] = useState('');
  const [editableTranscript, setEditableTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speechEngineLabel, setSpeechEngineLabel] = useState<'web_speech' | 'mediarecorder' | 'unsupported'>(() => {
    if (typeof window === 'undefined') return 'unsupported';
    const win = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) return 'web_speech';
    if (typeof MediaRecorder !== 'undefined') return 'mediarecorder';
    return 'unsupported';
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const hasErrorRef = useRef(false);
  const manualStopRef = useRef(false);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup error
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startVoice = useCallback(async () => {
    setVoiceError(null);
    hasErrorRef.current = false;
    manualStopRef.current = false;
    onStopSpeaking();

    if (voiceState === 'listening') {
      stopListening();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    setVoiceState('requesting_permission');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          'Microphone capture is not supported in this browser. Please type your request instead.'
        );
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      if (SpeechRec) {
        setSpeechEngineLabel('web_speech');
        stream.getTracks().forEach((t) => t.stop());

        const recognition = new SpeechRec();
        recognition.lang = 'en-IN';
        recognition.interimResults = true;
        recognition.continuous = false;

        let latestTranscript = '';

        recognition.onstart = () => {
          setTranscriptPreview('');
          setVoiceState('listening');
        };

        recognition.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0]?.transcript || '';
          }
          latestTranscript = combined.trim();
          setTranscriptPreview(latestTranscript);
        };

        recognition.onerror = (ev) => {
          hasErrorRef.current = true;
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setVoiceError('Microphone permission was denied. You can retry or type below.');
          } else if (ev.error === 'no-speech') {
            setVoiceError('No speech was detected. Tap the microphone to retry or type below.');
          } else {
            setVoiceError(`Speech recognition stopped (${ev.error}). Retry or type below.`);
          }
          setVoiceState('error');
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          if (latestTranscript) {
            if (autoSendOnSpeechEnd) {
              setTranscriptPreview('');
              setEditableTranscript('');
              void onSubmitQuery(latestTranscript);
            } else {
              setEditableTranscript(latestTranscript);
              setVoiceState('interpreted');
            }
          } else if (manualStopRef.current && !hasErrorRef.current) {
            setTranscriptPreview('');
            setVoiceState('idle');
          } else if (!hasErrorRef.current) {
            setVoiceError('Did not catch speech clearly. Please try again or type below.');
            setVoiceState('error');
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } else if (typeof MediaRecorder !== 'undefined') {
        setSpeechEngineLabel('mediarecorder');
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };

        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 200) {
            setVoiceError('Recording was too short. Please retry or type your request.');
            setVoiceState('error');
            return;
          }
          setVoiceState('processing');
          const reader = new FileReader();
          reader.onloadend = async () => {
            try {
              const base64 = String(reader.result || '').split(',')[1] || '';
              const resp = await fetch('/api/speech/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
              });
              const data = (await resp.json()) as { transcript?: string; error?: string };
              if (resp.ok && data.transcript) {
                setEditableTranscript(data.transcript);
                setVoiceState('interpreted');
              } else {
                setVoiceError(data.error || 'Could not transcribe audio. Please type your request.');
                setVoiceState('error');
              }
            } catch {
              setVoiceError('Audio transcription failed. Please continue using text.');
              setVoiceState('error');
            }
          };
          reader.readAsDataURL(blob);
        };

        setVoiceState('listening');
        recorder.start();
      } else {
        stream.getTracks().forEach((t) => t.stop());
        setSpeechEngineLabel('unsupported');
        throw new Error(
          'Browser speech recognition is unavailable here. Use Chrome/Edge/Safari or type below.'
        );
      }
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message.toLowerCase() : '';
      const msg =
        errName === 'NotAllowedError' || errMsg.includes('denied')
          ? 'Microphone permission was denied. Enable mic access in browser settings or type below.'
          : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
          ? 'No microphone device was detected. You can continue using text below.'
          : err instanceof Error
          ? err.message
          : 'Unable to access microphone. Please continue by typing.';
      setVoiceError(msg);
      setVoiceState('error');
    }
  }, [voiceState, setVoiceState, onStopSpeaking, stopListening, autoSendOnSpeechEnd, onSubmitQuery]);

  const confirmInterpretedTranscript = useCallback(async () => {
    const cleaned = editableTranscript.trim();
    if (!cleaned) return;
    setEditableTranscript('');
    setTranscriptPreview('');
    await onSubmitQuery(cleaned);
  }, [editableTranscript, onSubmitQuery]);

  return {
    transcriptPreview,
    editableTranscript,
    setEditableTranscript,
    voiceError,
    setVoiceError,
    speechEngineLabel,
    startVoice,
    stopListening,
    confirmInterpretedTranscript,
  };
}
