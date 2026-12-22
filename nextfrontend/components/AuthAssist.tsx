'use client';

/**
 * Small helpers shared by the login and register screens.
 *
 * Both exist for the same audience: farmers on an Android phone, often on a slow
 * connection, who may not read English. So both are sized for thumbs (48px targets)
 * and set in body-size text rather than the fine print the rest of the app uses.
 */

import Link from 'next/link';
import { Phone } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_E164 } from '@/lib/contact';

/**
 * Both auth screens now sit on light paper. The dark tone is kept for any screen that still needs it;
 * every control takes a tone and defaults to light.
 */
export type Tone = 'light' | 'dark';

/** The three languages the spec calls out. The rest stay one tap away on /select-language. */
const QUICK_LANGS = [
    { code: 'en' as const, label: 'English' },
    { code: 'te' as const, label: 'తెలుగు' },
    { code: 'hi' as const, label: 'हिंदी' },
];

export function LanguageQuickBar({ next, tone = 'light' }: { next: string; tone?: Tone }) {
    const { lang, setLang, markChosen, t } = useLanguage();
    const dark = tone === 'dark';

    return (
        <div className="mb-6">
            <div role="group" aria-label={t('auth.chooseLanguage')} className="grid grid-cols-3 gap-2">
                {QUICK_LANGS.map(l => {
                    const active = lang === l.code;
                    return (
                        <button
                            key={l.code}
                            type="button"
                            suppressHydrationWarning
                            aria-pressed={active}
                            onClick={() => { setLang(l.code); markChosen(); }}
                            className={`h-12 rounded-[10px] border text-base font-medium transition-colors duration-150 ${
                                active
                                    ? dark
                                        ? 'border-green-400 bg-green-600 text-white'
                                        : 'border-field bg-field-soft text-field ring-1 ring-field'
                                    : dark
                                      ? 'border-white/20 bg-white/5 text-green-50 hover:border-green-300 hover:bg-white/10'
                                      : 'border-ink/15 bg-paper-card text-ink hover:border-ink/30 hover:bg-paper-raised'
                            }`}
                        >
                            {l.label}
                        </button>
                    );
                })}
            </div>
            <Link
                href={`/select-language?next=${next}`}
                className={`mt-2 inline-flex h-11 items-center text-base underline decoration-current/30 underline-offset-4 ${
                    dark ? 'text-green-200 hover:text-white' : 'text-field hover:text-field-hover'
                }`}
            >
                {t('auth.moreLanguages')}
            </Link>
        </div>
    );
}

export function NeedHelpButton({ tone = 'light' }: { tone?: Tone } = {}) {
    const { t } = useLanguage();
    const dark = tone === 'dark';

    return (
        // Stacks on a narrow phone so the label and the number each stay on one line,
        // and sits inline once there is room for both.
        <a
            href={`tel:${SUPPORT_PHONE_E164}`}
            className={`mt-6 flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 rounded-[10px] border px-4 py-2 text-base font-medium transition-colors duration-150 sm:flex-row sm:gap-2 ${
                dark
                    ? 'border-white/20 bg-white/5 text-green-50 hover:border-green-300 hover:bg-white/10'
                    : 'border-ink/15 bg-paper-card text-ink hover:border-ink/30 hover:bg-paper-raised'
            }`}
        >
            <span className="flex items-center gap-2">
                <Phone className={`h-5 w-5 flex-shrink-0 ${dark ? 'text-green-300' : 'text-ink-2'}`} strokeWidth={1.5} aria-hidden="true" />
                {t('auth.needHelp')}
            </span>
            <span className={`whitespace-nowrap font-mono tabular-nums ${dark ? 'text-green-200' : 'text-ink'}`}>{SUPPORT_PHONE_DISPLAY}</span>
        </a>
    );
}
