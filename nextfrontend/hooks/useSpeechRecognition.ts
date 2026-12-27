'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Speech to text through the browser (Chrome and Edge on Android and desktop, Safari on iOS 14.5+). Free, and
 * it supports every Indian language FarmRent offers. Listens for one utterance and hands the final words to
 * `onFinal` when the person stops talking.
 */

export type SpeechErrorKind = 'not-allowed' | 'no-speech' | 'network' | 'language-not-supported' | 'other';

interface RecognitionAlternative {
    transcript: string;
}
interface RecognitionResult {
    isFinal: boolean;
    0: RecognitionAlternative;
}
interface RecognitionEvent {
    results: ArrayLike<RecognitionResult>;
}
interface Recognition {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    maxAlternatives: number;
    onresult: ((e: RecognitionEvent) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERROR_KINDS: Record<string, SpeechErrorKind> = {
    'not-allowed': 'not-allowed',
    'service-not-allowed': 'not-allowed',
    'audio-capture': 'not-allowed',
    'no-speech': 'no-speech',
    network: 'network',
    'language-not-supported': 'language-not-supported',
};

export function useSpeechRecognition(onFinal: (text: string) => void) {
    const [supported, setSupported] = useState(false);
    const [listening, setListening] = useState(false);
    const [interim, setInterim] = useState('');
    const [error, setError] = useState<SpeechErrorKind | null>(null);

    const recRef = useRef<Recognition | null>(null);
    const heardRef = useRef({ final: '', interim: '' });
    const abortedRef = useRef(false);
    const onFinalRef = useRef(onFinal);
    useEffect(() => {
        onFinalRef.current = onFinal;
    }, [onFinal]);

    useEffect(() => {
        setSupported(recognitionCtor() !== null);
        return () => recRef.current?.abort();
    }, []);

    const start = useCallback((locale: string) => {
        const Ctor = recognitionCtor();
        if (!Ctor) {
            setError('other');
            return;
        }
        recRef.current?.abort();

        const rec = new Ctor();
        rec.lang = locale;
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;
        heardRef.current = { final: '', interim: '' };
        abortedRef.current = false;
        setInterim('');
        setError(null);

        rec.onresult = (e) => {
            let final = '';
            let partial = '';
            for (let i = 0; i < e.results.length; i++) {
                const r = e.results[i];
                if (r.isFinal) final += r[0].transcript;
                else partial += r[0].transcript;
            }
            heardRef.current = { final, interim: partial };
            setInterim(`${final} ${partial}`.trim());
        };
        rec.onerror = (e) => {
            // "aborted" is our own abort(); it is not something to tell the person about.
            if (e.error !== 'aborted') setError(ERROR_KINDS[e.error] ?? 'other');
        };
        rec.onend = () => {
            recRef.current = null;
            setListening(false);
            setInterim('');
            // Some phones end without marking the last words final; what was heard still counts.
            const { final, interim: partial } = heardRef.current;
            const text = (final || partial).trim();
            if (text && !abortedRef.current) onFinalRef.current(text);
        };

        try {
            rec.start();
            recRef.current = rec;
            setListening(true);
        } catch {
            setError('other');
        }
    }, []);

    /** Stop listening and use what was heard so far. */
    const stop = useCallback(() => recRef.current?.stop(), []);

    /** Stop listening and throw away what was heard. */
    const abort = useCallback(() => {
        abortedRef.current = true;
        recRef.current?.abort();
    }, []);

    const clearError = useCallback(() => setError(null), []);

    return { supported, listening, interim, error, start, stop, abort, clearError };
}
