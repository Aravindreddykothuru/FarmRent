'use client';

/**
 * Small helpers shared by the login and register screens.
 *
 * Both exist for the same audience: farmers on an Android phone, often on a slow connection, who may
 * not read English. So every control is at least 44px tall (Apple's and Google's touch-target floor)
 * and every field is set at 16px, which also stops iPhones zooming in when a field is tapped.
 */

import Link from 'next/link';
import { Phone } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_E164 } from '@/lib/contact';
import { cn } from '@/lib/utils';

/**
 * The one look for the sign-in and get-started cards (dark, over a photo), so both screens and every
 * field in them match. Controls are 44px, the main button 48px.
 */
export const AUTH = {
    /** See-through over the photo; the blur behind it is for laptops only, as it stutters on cheap phones. */
    card: 'rounded-2xl border border-white/15 bg-farm-night/75 p-5 sm:p-6 lg:bg-farm-night/60 lg:backdrop-blur-md',
    label: 'mb-1.5 block text-sm font-medium text-white/85',
    input: 'h-11 rounded-lg border-white/15 bg-white/[0.06] px-3.5 text-base text-white placeholder:text-white/35 focus-visible:border-farm-leaf/60 focus-visible:ring-2 focus-visible:ring-farm-leaf/30 focus-visible:ring-offset-0',
    invalid: 'border-red-400/80',
    primary: 'h-12 w-full rounded-lg bg-farm-leaf text-base font-semibold text-farm-night hover:bg-farm-sprout focus-visible:ring-farm-sprout focus-visible:ring-offset-2 focus-visible:ring-offset-farm-night disabled:opacity-50',
    /** The small button next to a field ("Send code", "Verify"). */
    action: 'h-11 shrink-0 rounded-lg bg-farm-leaf px-4 text-sm font-semibold text-farm-night hover:bg-farm-sprout focus-visible:ring-farm-sprout focus-visible:ring-offset-2 focus-visible:ring-offset-farm-night disabled:opacity-50',
    link: 'font-semibold text-farm-leaf underline-offset-2 hover:text-farm-sprout hover:underline',
    error: 'mt-1.5 flex items-center gap-1.5 text-sm text-red-300',
    /** Two-way switch (password or code, email or mobile): one control rather than two big buttons. */
    tabs: 'grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1',
    tab: (on: boolean) => cn(
        'flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors',
        on ? 'bg-farm-leaf text-farm-night' : 'text-white/75 hover:bg-white/[0.06] hover:text-white',
    ),
};

/**
 * Login sits on a dark glass card, register on white. Rather than two copies of each control, both take a
 * tone and default to light, so the register screen is untouched by the login restyle.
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

    // Dark (the sign-in cards): one compact row, the three languages as a switch and "More" beside it.
    if (dark) {
        return (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div role="group" aria-label={t('auth.chooseLanguage')} className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                    {QUICK_LANGS.map(l => {
                        const active = lang === l.code;
                        return (
                            <button
                                key={l.code}
                                type="button"
                                suppressHydrationWarning
                                aria-pressed={active}
                                onClick={() => { setLang(l.code); markChosen(); }}
                                className={cn(
                                    'h-9 rounded-lg px-3 text-sm font-semibold transition-colors',
                                    active ? 'bg-farm-leaf text-farm-night' : 'text-white/75 hover:bg-white/[0.06] hover:text-white',
                                )}
                            >
                                {l.label}
                            </button>
                        );
                    })}
                </div>
                <Link href={`/select-language?next=${next}`} className={cn('inline-flex h-9 items-center text-sm', AUTH.link)}>
                    {t('auth.moreLanguages')}
                </Link>
            </div>
        );
    }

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
                            className={`h-12 rounded-xl border-2 text-base font-bold transition-colors ${
                                active
                                    ? dark
                                        ? 'border-green-400 bg-green-600 text-white'
                                        : 'border-green-700 bg-green-700 text-white'
                                    : dark
                                      ? 'border-white/20 bg-white/5 text-green-50 hover:border-green-300 hover:bg-white/10'
                                      : 'border-gray-300 bg-white text-gray-800 hover:border-green-500 hover:bg-green-50'
                            }`}
                        >
                            {l.label}
                        </button>
                    );
                })}
            </div>
            <Link
                href={`/select-language?next=${next}`}
                className={`mt-2 inline-flex h-11 items-center text-base font-semibold underline underline-offset-2 ${
                    dark ? 'text-green-200 hover:text-white' : 'text-green-800'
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

    if (dark) {
        return (
            <a
                href={`tel:${SUPPORT_PHONE_E164}`}
                className="mt-5 flex min-h-11 flex-wrap items-center justify-center gap-x-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-white/80 transition-colors hover:border-white/20 hover:text-white"
            >
                <Phone className="h-4 w-4 flex-shrink-0 text-farm-leaf" aria-hidden="true" />
                {t('auth.needHelp')}
                <span className="whitespace-nowrap font-semibold text-farm-leaf">{SUPPORT_PHONE_DISPLAY}</span>
            </a>
        );
    }

    return (
        // Stacks on a narrow phone so the label and the number each stay on one line,
        // and sits inline once there is room for both.
        <a
            href={`tel:${SUPPORT_PHONE_E164}`}
            className={`mt-6 flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-4 py-2 text-base font-bold transition-colors sm:flex-row sm:gap-2 ${
                dark
                    ? 'border-white/20 bg-white/5 text-green-50 hover:border-green-300 hover:bg-white/10'
                    : 'border-gray-300 bg-gray-50 text-gray-800 hover:border-green-500 hover:bg-green-50 hover:text-green-800'
            }`}
        >
            <span className="flex items-center gap-2">
                <Phone className={`h-5 w-5 flex-shrink-0 ${dark ? 'text-green-300' : 'text-green-700'}`} aria-hidden="true" />
                {t('auth.needHelp')}
            </span>
            <span className={`whitespace-nowrap font-black ${dark ? 'text-green-200' : 'text-green-800'}`}>{SUPPORT_PHONE_DISPLAY}</span>
        </a>
    );
}
