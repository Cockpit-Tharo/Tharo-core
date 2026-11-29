'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

interface UsePipoVoiceRecorderOptions {
  onRecordingComplete: (audioBlob: Blob, durationSeconds?: number) => Promise<void>;
  keyboardShortcut?: string; // e.g. 'v' with Alt/Option
  maxDurationSeconds?: number;
  onMaxDurationReached?: () => void;
}

const DEFAULT_WAVEFORM_BARS = 20;
const EMPTY_WAVEFORM = Array.from({ length: DEFAULT_WAVEFORM_BARS }, () => 0.12);

export function usePipoVoiceRecorder({
  onRecordingComplete,
  keyboardShortcut = 'v',
  maxDurationSeconds,
  onMaxDurationReached,
}: UsePipoVoiceRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(EMPTY_WAVEFORM);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(0);

  const stopRecording = useCallback(() => {
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
    setWaveformLevels(EMPTY_WAVEFORM);
    setElapsedSeconds(0);
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    audioChunksRef.current = [];
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 44100,
        },
      });
      streamRef.current = stream;
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = setInterval(() => {
        if (startedAtRef.current) {
          setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
        }
      }, 250);

      // Setup audio analyzer for responsive visual ring & live bar waveform
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let lastBarUpdate = 0;
        const updateLevel = (ts: number) => {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          const normalized = Math.min(1, avg / 110);
          setAudioLevel(normalized);

          if (ts - lastBarUpdate >= 50) {
            lastBarUpdate = ts;
            const bars: number[] = [];
            const binCount = dataArray.length;
            for (let b = 0; b < DEFAULT_WAVEFORM_BARS; b++) {
              const idx = Math.min(binCount - 1, Math.floor((b / DEFAULT_WAVEFORM_BARS) * (binCount * 0.75)));
              const val = dataArray[idx] || 0;
              bars.push(Math.max(0.12, Math.min(1, val / 160 + normalized * 0.25)));
            }
            setWaveformLevels(bars);
          }

          animationFrameRef.current = requestAnimationFrame(updateLevel);
        };
        animationFrameRef.current = requestAnimationFrame(updateLevel);
      } catch {
        // AudioContext optional for visualizer
      }

      const candidateMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ];
      const mimeType =
        typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateMimes.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || ''
          : '';

      const mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        if (autoStopTimerRef.current) {
          clearTimeout(autoStopTimerRef.current);
          autoStopTimerRef.current = null;
        }
        if (elapsedTimerRef.current) {
          clearInterval(elapsedTimerRef.current);
          elapsedTimerRef.current = null;
        }
        // Stop all tracks to turn off mic indicator
        stream.getTracks().forEach((track) => track.stop());
        if (streamRef.current === stream) {
          streamRef.current = null;
        }

        const resolvedMime = mimeType || mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: resolvedMime });
        const durationSeconds = startedAtRef.current
          ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
          : 1;
        setElapsedSeconds(0);
        setWaveformLevels(EMPTY_WAVEFORM);
        if (audioBlob.size > 0) {
          setIsProcessing(true);
          try {
            await onRecordingComplete(audioBlob, durationSeconds);
          } finally {
            setIsProcessing(false);
          }
        }
      };

      mediaRecorder.start(250); // Slice chunks every 250ms
      setIsRecording(true);

      if (maxDurationSeconds && maxDurationSeconds > 0) {
        autoStopTimerRef.current = setTimeout(() => {
          onMaxDurationReached?.();
          stopRecording();
        }, maxDurationSeconds * 1000);
      }
    } catch (err: unknown) {
      console.warn('Microphone access error:', err);
      const message = err instanceof Error ? err.message : 'Microphone access denied';
      setError(message);
      setIsRecording(false);
    }
  }, [maxDurationSeconds, onMaxDurationReached, onRecordingComplete, stopRecording]);

  useEffect(() => {
    return () => {
      if (autoStopTimerRef.current) {
        clearTimeout(autoStopTimerRef.current);
        autoStopTimerRef.current = null;
      }
      if (elapsedTimerRef.current) {
        clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore unmount stop errors
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, []);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  // Global Alt + V / Option + V keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input / textarea
      const target = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable) {
        return;
      }

      if (e.altKey && e.key.toLowerCase() === keyboardShortcut) {
        e.preventDefault();
        toggleRecording();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [keyboardShortcut, toggleRecording]);

  return {
    isRecording,
    isProcessing,
    audioLevel,
    waveformLevels,
    elapsedSeconds,
    error,
    startRecording,
    stopRecording,
    toggleRecording,
  };
}
