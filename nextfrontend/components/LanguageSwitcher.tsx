'use client';

import { useEffect, useRef, useState } from 'react';
import { Globe, Check, ChevronDown, Volume2 } from 'lucide-react';
import { LANGUAGES, useLanguage, type LangCode } from '@/context/LanguageContext';
import { MAJOR_LOCALES, OTHER_LOCALES, LOCALE_META, SUPPORTED_LOCALES, type Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/brand/Logo';

// ── "Choose your language" phrase in each language (for the modal voice button) ─
const CHOOSE_PHRASE: Partial<Record<LangCode, string>> = {
    en:  'Choose your language',
    hi:  'अपनी भाषा चुनें',
    kn:  'ನಿಮ್ಮ ಭಾಷೆ ಆಯ್ಕೆ ಮಾಡಿ',
    te:  'మీ భాష ఎంచుకోండి',
    ta:  'உங்கள் மொழியை தேர்ந்தெடுக்கவும்',
    mr:  'आपली भाषा निवडा',
    pa:  'ਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ',
    bn:  'আপনার ভাষা বেছে নিন',
    gu:  'તમારી ભાષા પસંદ કરો',
    ml:  'നിങ്ങളുടെ ഭാഷ തിരഞ്ഞെടുക്കുക',
};

function speak(text: string, bcp47: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang  = bcp47;
    u.rate  = 0.85;
    const voices = window.speechSynthesis.getVoices();
    const match  = voices.find(v => v.lang.startsWith(bcp47.split('-')[0]));
    if (match) u.voice = match;
    window.speechSynthesis.speak(u);
}

// ── Full-screen first-launch modal ────────────────────────────────────────────
export function LanguageModal() {
    const { lang, setLang, hasChosen, markChosen, t } = useLanguage();
    const [visible, setVisible] = useState(false);

    // Show only after hydration (avoids SSR mismatch)
    useEffect(() => {
        if (!hasChosen) setVisible(true);
    }, [hasChosen]);

    if (!visible) return null;

    const pick = (code: LangCode) => {
        setLang(code);
        markChosen();
        setVisible(false);
    };

    const majorLangs = LANGUAGES.filter(l =>
        MAJOR_LOCALES.includes(l.code as Locale) || l.code === 'en'
    );
    const otherLangs = LANGUAGES.filter(l =>
        (OTHER_LOCALES.includes(l.code as Locale) && l.code !== 'en') ||
        l.code === 'raj' || l.code === 'or'
    );

    return (
        <div className="fixed inset-0 z-[9999] flex flex-col items-center overflow-y-auto bg-paper">
            <div className="w-full max-w-lg px-5 pb-8 pt-12">
                <LogoMark className="mb-8 h-8 w-8" />
                <h1 className="text-2xl font-medium leading-tight text-ink sm:text-3xl">
                    भाषा चुनें · Choose language
                </h1>
                <p className="mt-2 text-base text-ink-2">
                    మీ భాష ఎంచుకోండి · ನಿಮ್ಮ ಭಾಷೆ ಆಯ್ಕೆ ಮಾಡಿ
                </p>
            </div>

            <div className="w-full max-w-lg px-5 pb-8">
                <p className="mb-3 text-sm text-ink-3">{t('language.major')}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {majorLangs.map(l => (
                        <LanguageCard
                            key={l.code}
                            code={l.code}
                            native={l.name}
                            english={l.english}
                            selected={lang === l.code}
                            onPick={pick}
                        />
                    ))}
                </div>
            </div>

            {otherLangs.length > 0 && (
                <div className="w-full max-w-lg px-5 pb-8">
                    <p className="mb-3 text-sm text-ink-3">{t('language.other')}</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {otherLangs.map(l => (
                            <LanguageCard
                                key={l.code}
                                code={l.code}
                                native={l.name}
                                english={l.english}
                                selected={lang === l.code}
                                onPick={pick}
                                compact
                            />
                        ))}
                    </div>
                </div>
            )}

            <div className="w-full max-w-lg px-5 pb-12">
                <button
                    type="button"
                    onClick={() => pick('en')}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-ink/10 bg-paper-card text-base font-medium text-ink transition-colors duration-150 hover:bg-paper-raised"
                >
                    {t('language.continueEnglish')}
                </button>
            </div>
        </div>
    );
}

// ── Language card used inside the modal ───────────────────────────────────────
function LanguageCard({
    code, native, english, selected, onPick, compact = false,
}: {
    code: LangCode; native: string; english: string;
    selected: boolean; onPick: (c: LangCode) => void; compact?: boolean;
}) {
    const { t } = useLanguage();
    const bcp47 = SUPPORTED_LOCALES.includes(code as Locale)
        ? LOCALE_META[code as Locale].speech
        : 'hi-IN';
    const phrase = CHOOSE_PHRASE[code] ?? CHOOSE_PHRASE['en']!;

    return (
        <button
            type="button"
            onClick={() => onPick(code)}
            aria-pressed={selected}
            className={cn(
                'relative flex flex-col items-start gap-1 rounded-xl border bg-paper-card px-4 text-left transition-colors duration-150',
                compact ? 'py-3' : 'py-4',
                selected
                    ? 'border-field ring-1 ring-field'
                    : 'border-ink/10 hover:border-ink/20 hover:bg-[#fffdf9]',
            )}
        >
            {selected && (
                <Check className="absolute right-3 top-3 h-4 w-4 text-field" strokeWidth={2} aria-hidden="true" />
            )}

            <span className={cn('font-medium text-ink', compact ? 'text-base' : 'text-xl')}>
                {native}
            </span>
            <span className="text-sm text-ink-3">{english}</span>

            {/* Voice preview — span avoids button-inside-button nesting violation */}
            <span
                role="button"
                tabIndex={0}
                onClick={e => { e.stopPropagation(); speak(phrase, bcp47); }}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); speak(phrase, bcp47); } }}
                className="-mx-1 mt-1 flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-md px-1 text-sm text-ink-2 transition-colors duration-150 hover:text-field"
                aria-label={t('language.hearLang', { lang: english })}
            >
                <Volume2 className="h-4 w-4" strokeWidth={1.5} />
                <span>{t('language.listen')}</span>
            </span>
        </button>
    );
}

// ── Navbar dropdown ───────────────────────────────────────────────────────────
import { useClickOutside } from '@/hooks/useClickOutside';

export default function LanguageSwitcher() {
    const { lang, setLang, markChosen, currentLanguage } = useLanguage();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useClickOutside({
        refs: [ref],
        handler: () => setOpen(false),
        enabled: open,
    });

    const pick = (code: LangCode) => {
        setLang(code);
        markChosen();
        setOpen(false);
    };

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen(v => !v)}
                aria-expanded={open}
                className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-2 transition-colors duration-150 hover:bg-paper-raised hover:text-ink"
                aria-label="Select language"
            >
                <Globe className="h-4 w-4 text-ink-3" strokeWidth={1.5} />
                <span className="hidden max-w-[88px] truncate sm:block">
                    {currentLanguage.name}
                </span>
                <ChevronDown className={cn('h-4 w-4 text-ink-3 transition-transform duration-150', open && 'rotate-180')} strokeWidth={1.5} />
            </button>

            {open && (
                <div className="animate-fade-in absolute right-0 top-full z-50 mt-2 max-h-80 w-64 overflow-y-auto rounded-xl border border-ink/10 bg-paper-card p-2 shadow-[0_12px_32px_-12px_rgba(31,27,22,0.24)]">
                    <p className="px-3 pb-2 pt-1 text-sm text-ink-3">Language · भाषा</p>
                    {LANGUAGES.map(l => (
                        <button
                            key={l.code}
                            type="button"
                            onClick={() => pick(l.code)}
                            className={cn(
                                'flex h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-sm transition-colors duration-150',
                                lang === l.code ? 'bg-paper-raised text-ink' : 'text-ink-2 hover:bg-paper-raised hover:text-ink'
                            )}
                        >
                            <span className="flex min-w-0 items-baseline gap-2">
                                <span className="truncate font-medium">{l.name}</span>
                                <span className="shrink-0 text-ink-3">{l.english}</span>
                            </span>
                            {lang === l.code && <Check className="h-4 w-4 shrink-0 text-field" strokeWidth={2} />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
