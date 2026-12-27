import { cn } from '@/lib/utils';

/**
 * Renders a translated title in which the part between asterisks is set in FarmRent green,
 * e.g. "How *FarmRent* works". Each language places the asterisks around its own words, so the
 * accent lands on the right word whatever the word order.
 */
export function Accent({ text, className }: { text: string; className?: string }) {
    const parts = text.split('*');
    return (
        <>
            {parts.map((part, i) =>
                i % 2 === 1
                    ? <span key={i} className={cn('text-farm-green', className)}>{part}</span>
                    : <span key={i}>{part}</span>,
            )}
        </>
    );
}

/** Soft shadow that keeps white text readable on the bright parts of a photo. */
const ON_PHOTO_SHADOW = '[text-shadow:0_1px_16px_rgb(1_10_4_/_0.6)]';

/**
 * The centred section heading used on the public pages: optional pill, title, one line under it.
 * `onPhoto` is for a heading over a photograph: a filled pill and brighter text with a soft shadow.
 */
export function SectionHeading({
    eyebrow,
    title,
    subtitle,
    dark = false,
    onPhoto = false,
    className,
}: {
    eyebrow?: string;
    title: string;
    subtitle?: string;
    dark?: boolean;
    onPhoto?: boolean;
    className?: string;
}) {
    const isDark = dark || onPhoto;
    return (
        <div className={cn('mx-auto max-w-2xl text-center', className)}>
            {eyebrow && (
                <span className={cn(
                    'mb-4 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold',
                    onPhoto ? 'border-farm-leaf/50 bg-farm-night/65 text-farm-leaf'
                        : isDark ? 'border-farm-leaf/40 bg-farm-leaf/10 text-farm-leaf' : 'border-farm-green/25 bg-farm-green/5 text-farm-green',
                )}>
                    {eyebrow}
                </span>
            )}
            <h2 className={cn('font-display text-3xl font-bold tracking-tight sm:text-4xl', isDark ? 'text-white' : 'text-gray-900', onPhoto && ON_PHOTO_SHADOW)}>
                <Accent text={title} className={isDark ? 'text-farm-leaf' : undefined} />
            </h2>
            {subtitle && (
                <p className={cn('mt-3 text-base', onPhoto ? `text-white/90 ${ON_PHOTO_SHADOW}` : isDark ? 'text-white/60' : 'text-gray-500')}>{subtitle}</p>
            )}
        </div>
    );
}
