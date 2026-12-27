'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakable, speechChunks } from '@/lib/speech';

/**
 * Text to speech with the phone's own voices. Android ships Google voices for Hindi, Telugu, Tamil, Kannada,
 * Malayalam, Marathi, Bengali, Gujarati and more; when a language has no installed voice the text is still handed
 * to the engine with the right language tag, which on most phones picks the matching voice itself.
 */
export function useVoice() {
    const [speaking, setSpeaking] = useState(false);
    const [supported, setSupported] = useState(false);
    const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
    const runRef = useRef(0);

    useEffect(() => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        setSupported(true);
        const synth = window.speechSynthesis;
        // Voices load asynchronously; Chrome returns an empty list until this event fires.
        const load = () => {
            voicesRef.current = synth.getVoices();
        };
        load();
        synth.addEventListener('voiceschanged', load);
        return () => {
            synth.removeEventListener('voiceschanged', load);
            synth.cancel();
        };
    }, []);

    const voiceFor = useCallback((locale: string) => {
        const wanted = locale.toLowerCase();
        const base = wanted.split('-')[0];
        const voices = voicesRef.current;
        const tag = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
        return (
            voices.find((v) => tag(v) === wanted && v.localService) ??
            voices.find((v) => tag(v) === wanted) ??
            voices.find((v) => tag(v).split('-')[0] === base) ??
            null
        );
    }, []);

    const stop = useCallback(() => {
        runRef.current += 1;
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
        setSpeaking(false);
    }, []);

    /** Reads `text` aloud in `locale` (for example "te-IN"); `onDone` runs when it finishes, not when stopped. */
    const speak = useCallback(
        (text: string, locale: string, onDone?: () => void) => {
            if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
            const synth = window.speechSynthesis;
            synth.cancel();
            const chunks = speechChunks(speakable(text));
            if (!chunks.length) return;

            const run = ++runRef.current;
            const voice = voiceFor(locale);
            setSpeaking(true);
            chunks.forEach((chunk, i) => {
                const utter = new SpeechSynthesisUtterance(chunk);
                utter.lang = voice?.lang.replace('_', '-') ?? locale;
                if (voice) utter.voice = voice;
                utter.rate = 0.95;
                if (i === chunks.length - 1) {
                    const finish = (completed: boolean) => {
                        if (runRef.current !== run) return;
                        setSpeaking(false);
                        if (completed) onDone?.();
                    };
                    utter.onend = () => finish(true);
                    utter.onerror = () => finish(false);
                }
                synth.speak(utter);
            });
        },
        [voiceFor],
    );

    return { speak, stop, speaking, isSupported: supported };
}
