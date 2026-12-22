import { cn } from '@/lib/utils';

/**
 * The FarmRent mark: three ploughed furrows on a field-green tile, then the wordmark.
 * Flat on purpose: one solid colour, no gradient or glow.
 */
export function LogoMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('h-6 w-6 flex-shrink-0', className)}>
            <rect width="24" height="24" rx="6" fill="#2d6a2f" />
            <path
                d="M5 16.5c4.5-1.4 9.5-1.4 14 0M5 12c4.5-1.4 9.5-1.4 14 0M5 7.5c4.5-1.4 9.5-1.4 14 0"
                stroke="#f7f4ee"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
            />
        </svg>
    );
}

export default function Logo({ className, tone = 'ink' }: { className?: string; tone?: 'ink' | 'light' }) {
    return (
        <span className={cn('inline-flex items-center gap-2', className)}>
            <LogoMark />
            <span className={cn('text-lg font-semibold tracking-tight', tone === 'light' ? 'text-[#efe9de]' : 'text-ink')}>
                FarmRent
            </span>
        </span>
    );
}
