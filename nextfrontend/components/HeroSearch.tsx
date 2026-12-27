'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Mic, Search, Sprout, Square } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/context/LanguageContext';
import { useSpeechRecognition, type SpeechErrorKind } from '@/hooks/useSpeechRecognition';
import { SPEECH_LANG_KEY, askAssistant, assistantEnabled } from '@/lib/assistant';
import { findMachineCategory, isLatinText } from '@/lib/machineWords';
import { speechLocaleFor } from '@/lib/speech';
import { cn } from '@/lib/utils';

const SPEECH_ERRORS: Record<SpeechErrorKind, string> = {
    'not-allowed': 'assistant.errors.micBlocked',
    'no-speech': 'assistant.errors.noSpeech',
    network: 'assistant.errors.network',
    'language-not-supported': 'assistant.errors.langUnsupported',
    other: 'assistant.errors.noVoice',
};

const ON_PHOTO = '[text-shadow:0_1px_16px_rgb(1_10_4_/_0.6)]';

/**
 * The home page search bar, with a microphone in it.
 *
 * With the Farm Assistant switched on, the microphone opens the assistant already listening, and "Ask the Farm
 * Assistant" sends whatever is typed in the box: it answers in the same language and can book for the person.
 * Without it, the microphone is a voice search: it hears a machine name in any of the app's languages and opens
 * those machines.
 */
export default function HeroSearch() {
    const router = useRouter();
    const { t, lang } = useLanguage();
    const [search, setSearch] = useState('');
    const [aiOn, setAiOn] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        let cancelled = false;
        void assistantEnabled().then((on) => !cancelled && setAiOn(on));
        return () => {
            cancelled = true;
        };
    }, []);

    const onHeard = useCallback(
        (heard: string) => {
            setSearch(heard);
            const category = findMachineCategory(heard);
            if (category) router.push(`/browse?category=${category}`);
            else if (isLatinText(heard)) router.push(`/browse?q=${encodeURIComponent(heard)}`);
            else setMessage(t('assistant.hero.noMatch'));
        },
        [router, t],
    );
    const recognition = useSpeechRecognition(onHeard);
    const { error: speechError, clearError } = recognition;

    useEffect(() => {
        if (!speechError) return;
        setMessage(t(SPEECH_ERRORS[speechError]));
        clearError();
    }, [speechError, clearError, t]);

    const onMic = () => {
        if (recognition.listening) {
            recognition.stop();
            return;
        }
        setMessage('');
        if (aiOn) {
            askAssistant({ listen: true });
            return;
        }
        let code: string = lang;
        try {
            code = localStorage.getItem(SPEECH_LANG_KEY) || lang;
        } catch {
            /* storage unavailable */
        }
        setSearch('');
        recognition.start(speechLocaleFor(code));
    };

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        const q = search.trim();
        router.push(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
    };

    const listening = recognition.listening;
    const status = listening ? t('assistant.hero.sayMachine') : message;

    return (
        <div className="mt-10 flex w-full max-w-2xl flex-col items-center">
            <form onSubmit={onSubmit} className="flex w-full gap-2 sm:gap-3" role="search">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                    <Input
                        aria-label={t('home.search')}
                        placeholder={listening ? t('assistant.listening') : t('home.searchPlaceholder')}
                        value={listening ? recognition.interim : search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setMessage('');
                        }}
                        readOnly={listening}
                        className={cn(
                            'h-14 rounded-lg border-0 bg-white pl-12 text-base text-gray-900 focus-visible:ring-2 focus-visible:ring-farm-leaf',
                            recognition.supported ? 'pr-14' : 'pr-4',
                        )}
                    />
                    {recognition.supported ? (
                        <button
                            type="button"
                            onClick={onMic}
                            aria-label={t(listening ? 'assistant.stop' : aiOn ? 'assistant.hero.askByVoice' : 'assistant.hero.searchByVoice')}
                            title={t(listening ? 'assistant.stop' : aiOn ? 'assistant.hero.askByVoice' : 'assistant.hero.searchByVoice')}
                            className={cn(
                                'absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full transition-colors',
                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-farm-leaf',
                                listening ? 'bg-farm-green text-white ring-4 ring-farm-leaf/40' : 'text-farm-green hover:bg-farm-wash',
                            )}
                        >
                            {listening ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
                        </button>
                    ) : null}
                </div>
                <button
                    type="submit"
                    suppressHydrationWarning
                    className="h-14 flex-shrink-0 rounded-lg bg-farm-leaf px-5 text-base font-bold text-farm-night transition-colors hover:bg-farm-sprout sm:px-8"
                >
                    {t('home.search')}
                </button>
            </form>

            <p role="status" aria-live="polite" className={cn('min-h-0 text-sm text-white/90', ON_PHOTO, status ? 'mt-3' : 'sr-only')}>
                {status}
            </p>

            {aiOn ? (
                <button
                    type="button"
                    onClick={() => askAssistant({ input: search.trim() || undefined })}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-farm-leaf/50 bg-farm-night/70 px-4 text-sm font-semibold text-farm-leaf transition-colors hover:border-farm-leaf hover:text-farm-sprout"
                >
                    <Sprout className="h-4 w-4" aria-hidden />
                    {t('assistant.hero.ask')}
                </button>
            ) : null}
        </div>
    );
}
