'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, CircleAlert, Keyboard, Languages, Loader2, Mic, RotateCcw, SendHorizontal, Sprout, Square, Volume2, VolumeX, X } from 'lucide-react';
import { LANGUAGES, useLanguage } from '@/context/LanguageContext';
import { useSpeechRecognition, type SpeechErrorKind } from '@/hooks/useSpeechRecognition';
import { useVoice } from '@/hooks/useVoice';
import { ApiError } from '@/lib/api';
import {
    assistantApi,
    assistantEnabled,
    onAskAssistant,
    SPEECH_LANG_KEY,
    type AssistantCard,
    type AssistantState,
    type CardStatus,
} from '@/lib/assistant';
import { SPEECH_LOCALES, isIndicScript, localeOfText, speechLocaleFor } from '@/lib/speech';
import { cn } from '@/lib/utils';
import { AssistantCards } from './AssistantCards';

/**
 * Farm Assistant: a voice-first helper on every page. The person speaks (or types) in their own language, the
 * server answers in that language using FarmRent's data, and the phone reads the answer aloud. Bookings and
 * cancellations it prepares appear as cards that only take effect when the person taps Confirm.
 */

type Entry =
    | { id: string; role: 'user'; text: string }
    | { id: string; role: 'assistant'; text: string; cards: AssistantCard[]; locale: string }
    | { id: string; role: 'notice'; text: string };

interface Saved {
    entries: Entry[];
    state: AssistantState | null;
    cardStatus: Record<string, CardStatus>;
}

const STORE_KEY = 'farmrent.assistant';
const VOICE_KEY = 'farmrent.assistant.voice';
const LANG_KEY = SPEECH_LANG_KEY;
const MAX_ENTRIES = 40;
const PHONE = '(max-width: 639px)';

const SPEECH_ERRORS: Record<SpeechErrorKind, string> = {
    'not-allowed': 'assistant.errors.micBlocked',
    'no-speech': 'assistant.errors.noSpeech',
    network: 'assistant.errors.network',
    'language-not-supported': 'assistant.errors.langUnsupported',
    other: 'assistant.errors.noVoice',
};

const SUGGESTIONS = ['find', 'bookings', 'weather', 'price'] as const;

const newId = () => Math.random().toString(36).slice(2, 10);
const isPhone = () => typeof window !== 'undefined' && window.matchMedia(PHONE).matches;
const langForLocale = (locale: string) => Object.entries(SPEECH_LOCALES).find(([code, l]) => l === locale && code !== 'raj')?.[0];

function errorKey(err: unknown): string {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'assistant.errors.offline';
    switch (err instanceof ApiError ? err.code : undefined) {
        case 'ASSISTANT_RATE_LIMITED':
        case 'ASSISTANT_DAILY_LIMIT':
        case 'RATE_LIMITED':
            return 'assistant.errors.limit';
        case 'ASSISTANT_BUSY':
        case 'ASSISTANT_OFF':
            return 'assistant.errors.busy';
        case 'ASSISTANT_STALE':
            return 'assistant.errors.stale';
        default:
            return 'assistant.errors.failed';
    }
}

export default function FarmAssistant() {
    const { t, lang } = useLanguage();
    const pathname = usePathname();
    const router = useRouter();
    const voice = useVoice();

    const [enabled, setEnabled] = useState(false);
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState<'voice' | 'text'>('voice');
    const [entries, setEntries] = useState<Entry[]>([]);
    const [convo, setConvo] = useState<AssistantState | null>(null);
    const [cardStatus, setCardStatus] = useState<Record<string, CardStatus>>({});
    const [busy, setBusy] = useState(false);
    const [draft, setDraft] = useState('');
    const [voiceOn, setVoiceOn] = useState(true);
    const [speechLang, setSpeechLang] = useState('');
    const [langMenu, setLangMenu] = useState(false);

    const listenLocale = speechLocaleFor(speechLang || lang);
    const speechLangCode = speechLang || lang;
    const speechLangName = LANGUAGES.find((l) => l.code === speechLangCode)?.name ?? 'English';

    // Values the speech callbacks read after they were created.
    const convoRef = useRef(convo);
    const busyRef = useRef(false);
    const openRef = useRef(open);
    const modeRef = useRef(mode);
    const langMenuRef = useRef(langMenu);
    const voiceOnRef = useRef(voiceOn);
    const spokenRef = useRef(false);
    const coordsRef = useRef<{ lat: number; lng: number } | null>(null);
    const listenLocaleRef = useRef(listenLocale);
    useEffect(() => {
        convoRef.current = convo;
        openRef.current = open;
        modeRef.current = mode;
        langMenuRef.current = langMenu;
        voiceOnRef.current = voiceOn;
        listenLocaleRef.current = listenLocale;
    }, [convo, open, mode, langMenu, voiceOn, listenLocale]);

    const fabRef = useRef<HTMLButtonElement>(null);
    const micRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const push = useCallback((entry: Entry) => setEntries((list) => [...list, entry].slice(-MAX_ENTRIES)), []);
    const notice = useCallback((key: string) => push({ id: newId(), role: 'notice', text: t(key) }), [push, t]);

    // ── Switched on? Saved conversation and preferences ──────────────────────
    useEffect(() => {
        let cancelled = false;
        void assistantEnabled().then((on) => !cancelled && setEnabled(on));
        try {
            const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null') as Saved | null;
            if (saved) {
                setEntries(saved.entries ?? []);
                setConvo(saved.state ?? null);
                setCardStatus(saved.cardStatus ?? {});
            }
            setVoiceOn(localStorage.getItem(VOICE_KEY) !== '0');
            setSpeechLang(localStorage.getItem(LANG_KEY) ?? '');
        } catch {
            /* storage unavailable (private mode): start fresh */
        }
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        try {
            sessionStorage.setItem(STORE_KEY, JSON.stringify({ entries, state: convo, cardStatus } satisfies Saved));
        } catch {
            /* storage full or unavailable */
        }
    }, [entries, convo, cardStatus]);

    const chooseSpeechLang = useCallback((code: string) => {
        setSpeechLang(code);
        try {
            localStorage.setItem(LANG_KEY, code);
        } catch {
            /* ignore */
        }
    }, []);

    // ── Talking to the server ────────────────────────────────────────────────
    const recognitionRef = useRef<{ start: (locale: string) => void; supported: boolean } | null>(null);

    const { speak, stop: stopSpeaking } = voice;
    const send = useCallback(
        async (req: { input?: string; confirm?: { id: string; approve: boolean }; spoken?: boolean }) => {
            const input = req.input?.trim();
            if (busyRef.current || (!input && !req.confirm)) return;
            stopSpeaking();

            const pending = convoRef.current?.pending;
            if (input) {
                spokenRef.current = Boolean(req.spoken);
                push({ id: newId(), role: 'user', text: input });
                // Saying something else closes the card that was waiting for a tap.
                if (pending) setCardStatus((s) => ({ ...s, [pending.id]: s[pending.id] ?? 'closed' }));
                // Typed in another Indian script than the microphone's language: listen in that one from now on.
                if (!req.spoken && isIndicScript(input)) {
                    const code = langForLocale(localeOfText(input, listenLocaleRef.current));
                    if (code && speechLocaleFor(code) !== listenLocaleRef.current) chooseSpeechLang(code);
                }
            }
            const confirmId = req.confirm?.id;
            if (confirmId) setCardStatus((s) => ({ ...s, [confirmId]: 'confirming' }));

            busyRef.current = true;
            setBusy(true);
            try {
                const res = await assistantApi.chat({
                    input,
                    confirm: req.confirm,
                    state: convoRef.current,
                    context: {
                        page: pathname ?? '/',
                        speechLang: spokenRef.current ? listenLocaleRef.current : undefined,
                        appLang: lang,
                        typed: !spokenRef.current,
                        ...(coordsRef.current ? { coords: coordsRef.current } : {}),
                    },
                });
                setConvo(res.state ?? null);
                if (confirmId) setCardStatus((s) => ({ ...s, [confirmId]: res.outcome ?? 'closed' }));
                if (res.refused) {
                    notice('assistant.errors.refused');
                    return;
                }

                const asksToConfirm = res.cards.some((c) => c.type === 'confirm');
                const reply = res.reply || (asksToConfirm ? t('assistant.confirmPrompt') : '');
                const locale = localeOfText(reply, listenLocaleRef.current);
                if (reply || res.cards.length) push({ id: newId(), role: 'assistant', text: reply, cards: res.cards, locale });

                if (reply && spokenRef.current && voiceOnRef.current) {
                    speak(reply, locale, () => {
                        // A question back to the person: listen for the answer, as a phone assistant does.
                        const rec = recognitionRef.current;
                        if (openRef.current && rec?.supported && !asksToConfirm && /[?？]\s*$/.test(reply)) rec.start(listenLocaleRef.current);
                    });
                }
                if (res.action?.type === 'navigate') {
                    router.push(res.action.href);
                    if (isPhone()) setOpen(false);
                }
            } catch (err) {
                if (confirmId) {
                    setCardStatus((s) => {
                        const next = { ...s };
                        if (err instanceof ApiError && err.code === 'ASSISTANT_STALE') next[confirmId] = 'closed';
                        else delete next[confirmId];
                        return next;
                    });
                }
                notice(errorKey(err));
            } finally {
                busyRef.current = false;
                setBusy(false);
            }
        },
        [speak, stopSpeaking, push, notice, chooseSpeechLang, pathname, lang, router, t],
    );

    const recognition = useSpeechRecognition(
        useCallback((heard: string) => void send({ input: heard, spoken: true }), [send]),
    );
    useEffect(() => {
        recognitionRef.current = { start: recognition.start, supported: recognition.supported };
    }, [recognition.start, recognition.supported]);

    // Speech errors become a line in the conversation; a blocked microphone moves the person to typing.
    const { error: speechError, clearError, abort: abortListening, supported: canListen } = recognition;
    useEffect(() => {
        if (!speechError) return;
        notice(SPEECH_ERRORS[speechError]);
        if (speechError === 'not-allowed' || speechError === 'language-not-supported') setMode('text');
        clearError();
    }, [speechError, clearError, notice]);

    useEffect(() => {
        if (enabled && !canListen) setMode('text');
    }, [enabled, canListen]);

    // The home page search bar opens the assistant: its mic starts listening here, its Ask button sends the typed text.
    useEffect(() => {
        if (!enabled) return;
        return onAskAssistant((ask) => {
            setOpen(true);
            setLangMenu(false);
            if (ask.input?.trim()) {
                setMode('text');
                void send({ input: ask.input, spoken: false });
            } else if (ask.listen) {
                const rec = recognitionRef.current;
                if (rec?.supported) {
                    stopSpeaking();
                    setMode('voice');
                    rec.start(listenLocaleRef.current);
                } else {
                    setMode('text');
                }
            }
        });
    }, [enabled, send, stopSpeaking]);

    // ── Opening and closing ──────────────────────────────────────────────────
    const close = useCallback(() => {
        setOpen(false);
        setLangMenu(false);
        abortListening();
        requestAnimationFrame(() => fabRef.current?.focus());
    }, [abortListening]);

    useEffect(() => {
        if (!open) return;
        (modeRef.current === 'voice' ? micRef : inputRef).current?.focus();

        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (langMenuRef.current) setLangMenu(false);
            else close();
        };
        document.addEventListener('keydown', onKey);

        // On a phone the sheet covers the page; the page behind it should not scroll.
        let restore: string | null = null;
        if (isPhone()) {
            restore = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        return () => {
            document.removeEventListener('keydown', onKey);
            if (restore !== null) document.body.style.overflow = restore;
        };
    }, [open, close]);

    // Weather for "here": use the phone's location only if the person already allowed it. Never prompts.
    useEffect(() => {
        if (!open || coordsRef.current || !navigator.permissions || !navigator.geolocation) return;
        navigator.permissions
            .query({ name: 'geolocation' as PermissionName })
            .then((p) => {
                if (p.state !== 'granted') return;
                navigator.geolocation.getCurrentPosition(
                    (pos) => {
                        // About a kilometre is plenty for weather; no need to send the exact spot.
                        coordsRef.current = {
                            lat: Math.round(pos.coords.latitude * 100) / 100,
                            lng: Math.round(pos.coords.longitude * 100) / 100,
                        };
                    },
                    () => {},
                    { maximumAge: 10 * 60 * 1000, timeout: 5000 },
                );
            })
            .catch(() => {});
    }, [open]);

    // Keep the newest line in view.
    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    }, [entries, busy, recognition.interim, open]);

    // ── Actions ──────────────────────────────────────────────────────────────
    const onMic = () => {
        if (recognition.listening) {
            recognition.stop();
            return;
        }
        voice.stop();
        if (!recognition.supported) {
            notice('assistant.errors.noVoice');
            setMode('text');
            return;
        }
        setMode('voice');
        recognition.start(listenLocale);
    };

    const onSubmit = (e: FormEvent) => {
        e.preventDefault();
        const text = draft.trim();
        if (!text) return;
        setDraft('');
        void send({ input: text, spoken: false });
    };

    const newConversation = () => {
        voice.stop();
        recognition.abort();
        setEntries([]);
        setConvo(null);
        setCardStatus({});
    };

    const toggleVoice = () => {
        const next = !voiceOn;
        setVoiceOn(next);
        if (!next) voice.stop();
        try {
            localStorage.setItem(VOICE_KEY, next ? '1' : '0');
        } catch {
            /* ignore */
        }
    };

    const onNavigate = () => {
        if (isPhone()) setOpen(false);
    };

    if (!enabled) return null;

    // The equipment page has its own bar along the bottom of a phone screen.
    const raised = pathname?.startsWith('/equipment/');
    const iconButton =
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white';

    return (
        <>
            {!open ? (
                <button
                    ref={fabRef}
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-label={t('assistant.open')}
                    className={cn(
                        'fixed z-40 inline-flex h-14 items-center justify-center gap-2 rounded-full bg-farm-leaf text-farm-night shadow-lg shadow-black/40 transition-colors hover:bg-farm-sprout',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-farm-sprout focus-visible:ring-offset-2 focus-visible:ring-offset-farm-night',
                        'right-4 w-14 sm:right-6 sm:w-auto sm:pl-4 sm:pr-5 lg:right-8',
                        raised
                            ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-8'
                            : 'bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:bottom-6 lg:bottom-8',
                    )}
                >
                    <Mic className="h-6 w-6" aria-hidden />
                    <span className="hidden text-sm font-semibold sm:inline">{t('assistant.fab')}</span>
                </button>
            ) : null}

            {open ? (
                <div className="fixed inset-0 z-[70] sm:inset-auto sm:bottom-6 sm:right-6 lg:bottom-8 lg:right-8">
                    <button type="button" aria-hidden tabIndex={-1} onClick={close} className="absolute inset-0 cursor-default bg-black/55 sm:hidden" />
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="assistant-title"
                        className={cn(
                            'assistant-in absolute inset-x-0 bottom-0 flex max-h-[88svh] min-h-[62svh] flex-col overflow-hidden rounded-t-2xl border-t border-white/10 bg-farm-deep text-white shadow-2xl shadow-black/50',
                            'sm:static sm:h-[min(640px,calc(100svh-6rem))] sm:max-h-none sm:min-h-0 sm:w-[400px] sm:rounded-2xl sm:border',
                        )}
                    >
                        {/* Header */}
                        <header className="relative flex items-center gap-2 border-b border-white/10 py-2.5 pl-4 pr-2">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-farm-leaf/15 text-farm-leaf">
                                <Sprout className="h-5 w-5" aria-hidden />
                            </span>
                            <div className="min-w-0 flex-1">
                                <h2 id="assistant-title" className="truncate font-display text-base font-semibold">
                                    {t('assistant.title')}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setLangMenu((v) => !v)}
                                    aria-expanded={langMenu}
                                    aria-haspopup="listbox"
                                    aria-label={`${t('assistant.speechLanguage')}: ${speechLangName}`}
                                    className="-ml-1 inline-flex max-w-full items-center gap-1 rounded px-1 text-xs text-white/65 transition-colors hover:text-white"
                                >
                                    <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden />
                                    <span className="truncate">{speechLangName}</span>
                                </button>
                            </div>
                            <button type="button" onClick={toggleVoice} aria-pressed={voiceOn} aria-label={t(voiceOn ? 'assistant.voiceOn' : 'assistant.voiceOff')} title={t(voiceOn ? 'assistant.voiceOn' : 'assistant.voiceOff')} className={iconButton}>
                                {voiceOn ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
                            </button>
                            {entries.length ? (
                                <button type="button" onClick={newConversation} aria-label={t('assistant.newChat')} title={t('assistant.newChat')} className={iconButton}>
                                    <RotateCcw className="h-[18px] w-[18px]" aria-hidden />
                                </button>
                            ) : null}
                            <button type="button" onClick={close} aria-label={t('assistant.close')} className={iconButton}>
                                <X className="h-5 w-5" aria-hidden />
                            </button>

                            {langMenu ? (
                                <>
                                    <button type="button" aria-hidden tabIndex={-1} onClick={() => setLangMenu(false)} className="fixed inset-0 z-10 cursor-default" />
                                    <ul
                                        role="listbox"
                                        aria-label={t('assistant.speechLanguage')}
                                        className="absolute left-3 right-3 top-full z-20 mt-1 grid max-h-72 grid-cols-2 gap-1 overflow-y-auto rounded-xl border border-white/10 bg-farm-night p-1.5 shadow-xl shadow-black/50"
                                    >
                                        <li className="col-span-2 px-2 pb-1 pt-0.5 text-xs text-white/55">{t('assistant.speechLanguage')}</li>
                                        {LANGUAGES.map((l) => {
                                            const active = l.code === speechLangCode;
                                            return (
                                                <li key={l.code}>
                                                    <button
                                                        type="button"
                                                        role="option"
                                                        aria-selected={active}
                                                        onClick={() => {
                                                            chooseSpeechLang(l.code);
                                                            setLangMenu(false);
                                                        }}
                                                        className={cn(
                                                            'flex h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition-colors',
                                                            active ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-white/85 hover:bg-white/[0.06]',
                                                        )}
                                                    >
                                                        <span className="truncate">{l.name}</span>
                                                        {active ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </>
                            ) : null}
                        </header>

                        {/* Conversation */}
                        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
                            {!entries.length ? (
                                <div>
                                    <p className="text-[15px] leading-relaxed text-white/85">{t('assistant.greeting')}</p>
                                    <p className="mt-5 text-xs font-medium text-white/50">{t('assistant.try')}</p>
                                    <div className="mt-2 flex flex-col gap-2">
                                        {SUGGESTIONS.map((key) => (
                                            <button
                                                key={key}
                                                type="button"
                                                disabled={busy}
                                                onClick={() => void send({ input: t(`assistant.suggestions.${key}`), spoken: false })}
                                                className="min-h-11 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-left text-sm text-white/85 transition-colors hover:border-farm-leaf/30 hover:bg-white/[0.07]"
                                            >
                                                {t(`assistant.suggestions.${key}`)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <ol className="space-y-4">
                                    {entries.map((entry) => (
                                        <li key={entry.id}>
                                            {entry.role === 'user' ? (
                                                <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-farm-leaf/15 px-3.5 py-2 text-[15px] leading-snug text-white">
                                                    {entry.text}
                                                </p>
                                            ) : entry.role === 'notice' ? (
                                                <p className="flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-sm text-amber-100">
                                                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                                                    {entry.text}
                                                </p>
                                            ) : (
                                                <div>
                                                    {entry.text ? (
                                                        <div className="flex items-start gap-1">
                                                            <p className="flex-1 whitespace-pre-wrap text-[15px] leading-relaxed text-white/90">{entry.text}</p>
                                                            {voice.isSupported ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => voice.speak(entry.text, entry.locale)}
                                                                    aria-label={t('assistant.replay')}
                                                                    title={t('assistant.replay')}
                                                                    className="-mr-2 -mt-1.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/[0.08] hover:text-white"
                                                                >
                                                                    <Volume2 className="h-4 w-4" aria-hidden />
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                    ) : null}
                                                    <AssistantCards
                                                        cards={entry.cards}
                                                        cardStatus={cardStatus}
                                                        onConfirm={(id, approve) => void send({ confirm: { id, approve } })}
                                                        onNavigate={onNavigate}
                                                    />
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ol>
                            )}
                            {busy ? (
                                <p className="mt-4 flex items-center gap-2 text-sm text-white/60">
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                                    {t('assistant.thinking')}
                                </p>
                            ) : null}
                        </div>

                        {/* Input */}
                        <footer className="border-t border-white/10 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
                            {mode === 'voice' ? (
                                <div>
                                    <p
                                        className={cn(
                                            'mb-2 min-h-[1.5rem] text-center text-sm',
                                            recognition.listening && recognition.interim ? 'text-base text-white' : 'text-white/60',
                                        )}
                                    >
                                        {recognition.listening
                                            ? recognition.interim || t('assistant.listening')
                                            : busy
                                              ? t('assistant.thinking')
                                              : t('assistant.speak')}
                                    </p>
                                    <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                recognition.abort();
                                                setMode('text');
                                                requestAnimationFrame(() => inputRef.current?.focus());
                                            }}
                                            aria-label={t('assistant.keyboard')}
                                            title={t('assistant.keyboard')}
                                            className={cn(iconButton, 'h-11 w-11')}
                                        >
                                            <Keyboard className="h-5 w-5" aria-hidden />
                                        </button>
                                        <button
                                            ref={micRef}
                                            type="button"
                                            onClick={onMic}
                                            disabled={busy && !recognition.listening}
                                            aria-label={t(recognition.listening ? 'assistant.stop' : 'assistant.speak')}
                                            className={cn(
                                                'mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full transition-colors disabled:opacity-50',
                                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-farm-sprout focus-visible:ring-offset-2 focus-visible:ring-offset-farm-deep',
                                                recognition.listening
                                                    ? 'bg-white text-farm-night ring-4 ring-farm-leaf/40'
                                                    : 'bg-farm-leaf text-farm-night hover:bg-farm-sprout',
                                            )}
                                        >
                                            {recognition.listening ? <Square className="h-6 w-6 fill-current" aria-hidden /> : <Mic className="h-7 w-7" aria-hidden />}
                                        </button>
                                        {voice.speaking ? (
                                            <button type="button" onClick={voice.stop} aria-label={t('assistant.stopSpeaking')} title={t('assistant.stopSpeaking')} className={cn(iconButton, 'h-11 w-11')}>
                                                <VolumeX className="h-5 w-5" aria-hidden />
                                            </button>
                                        ) : (
                                            <span />
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <form onSubmit={onSubmit} className="flex items-center gap-2">
                                    <button type="button" onClick={onMic} aria-label={t('assistant.useVoice')} title={t('assistant.useVoice')} className={cn(iconButton, 'h-11 w-11')}>
                                        <Mic className="h-5 w-5" aria-hidden />
                                    </button>
                                    <input
                                        ref={inputRef}
                                        value={draft}
                                        onChange={(e) => setDraft(e.target.value)}
                                        placeholder={t('assistant.placeholder')}
                                        aria-label={t('assistant.placeholder')}
                                        enterKeyHint="send"
                                        maxLength={1000}
                                        className="h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.06] px-4 text-base text-white placeholder:text-white/40 focus-visible:border-farm-leaf/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-farm-leaf/30"
                                    />
                                    <button
                                        type="submit"
                                        disabled={!draft.trim() || busy}
                                        aria-label={t('assistant.send')}
                                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-farm-leaf text-farm-night transition-colors hover:bg-farm-sprout disabled:bg-white/10 disabled:text-white/40"
                                    >
                                        <SendHorizontal className="h-5 w-5" aria-hidden />
                                    </button>
                                </form>
                            )}
                        </footer>
                    </section>
                </div>
            ) : null}
        </>
    );
}
