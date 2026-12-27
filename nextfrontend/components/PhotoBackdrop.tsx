import type { CSSProperties } from 'react';
import Image, { type StaticImageData } from 'next/image';
import { cn } from '@/lib/utils';

/**
 * Where the text sits on the photo. Only that part is shaded, so the rest of the picture stays clear.
 * The shade is FarmRent's night green (#010a04) at different strengths.
 */
type Scrim = 'center' | 'left' | 'even' | 'footer';

const SHADE = (a: number) => `rgb(1 10 4 / ${a})`;

/** `lg` where the page only splits into columns at lg, so tablets get the stacked (phone) shade. */
const SCRIMS: Record<Scrim, { phone: string; wide: string; from: 'md' | 'lg' }> = {
    // Centred headline and search: an oval of shade behind them, fading out towards the edges.
    center: {
        phone: `linear-gradient(180deg, ${SHADE(0.25)}, ${SHADE(0.38)} 50%, ${SHADE(0.55)})`,
        wide: `radial-gradient(ellipse 60% 62% at 50% 50%, ${SHADE(0.6)}, ${SHADE(0.32)} 62%, ${SHADE(0.12)})`,
        from: 'md',
    },
    // Text on the left, a card on the right (sign in, get started).
    left: {
        phone: `linear-gradient(180deg, ${SHADE(0.3)}, ${SHADE(0.42)})`,
        wide: `linear-gradient(90deg, ${SHADE(0.58)}, ${SHADE(0.3)} 40%, ${SHADE(0.05)} 70%)`,
        from: 'lg',
    },
    // A heading at the top and see-through cards below it: a little more shade under the heading
    // (these photos have bright skies), and a light, even shade elsewhere because the cards carry their own.
    even: {
        phone: `linear-gradient(180deg, ${SHADE(0.5)}, ${SHADE(0.34)} 45%, ${SHADE(0.3)})`,
        wide: `linear-gradient(180deg, ${SHADE(0.52)}, ${SHADE(0.28)} 38%, ${SHADE(0.2)})`,
        from: 'md',
    },
    // The footer: small text all over it, so a steadier shade, lightest at the top where it meets the page.
    footer: {
        phone: `linear-gradient(180deg, ${SHADE(0.5)}, ${SHADE(0.72)} 30%, ${SHADE(0.8)})`,
        wide: `linear-gradient(180deg, ${SHADE(0.45)}, ${SHADE(0.68)} 40%, ${SHADE(0.78)})`,
        from: 'md',
    },
};

/**
 * A see-through dark card for content laid over a PhotoBackdrop, so the photo stays visible behind it.
 * The blur is for laptops and desktops only, so phones scroll smoothly.
 */
export const ON_PHOTO_CARD = 'border border-white/15 bg-farm-night/65 lg:bg-farm-night/50 lg:backdrop-blur';

/**
 * For `seam`: clear at the top edge, fully there one seam (`--seam`) further down, eased (smoothstep)
 * rather than linear so the dissolve has no visible start or end line.
 */
const SEAM_AT = (t: number, a: number) => `rgb(0 0 0 / ${a}) calc(var(--seam) * ${t})`;
const SEAM_MASK = `linear-gradient(180deg, transparent, ${SEAM_AT(0.2, 0.1)}, ${SEAM_AT(0.4, 0.35)}, ${SEAM_AT(0.6, 0.65)}, ${SEAM_AT(0.8, 0.9)}, #000 var(--seam))`;

type Props = {
    src: StaticImageData;
    /** CSS object-position on tablets and wider. */
    position?: string;
    /** CSS object-position on phones, where only a narrow slice of the photo shows: keep the machine in it. */
    phonePosition?: string;
    scrim?: Scrim;
    /** Load straight away: set it on the photo at the top of the page. */
    eager?: boolean;
    /**
     * Pin the photo to the screen (it runs up behind the see-through navbar) so a long form scrolls over
     * it instead of the photo stretching to the page's height. The parent then needs `[clip-path:inset(0)]`,
     * which keeps the pinned photo from showing outside it.
     */
    fixed?: boolean;
    /**
     * For a section taller than the screen: the photo is one screen high and stays in view (behind the
     * see-through navbar) while the section scrolls past, instead of being blown up to the section's full
     * height. The section needs `overflow-x-clip` (`overflow-hidden` would stop the photo staying in view).
     */
    pinned?: boolean;
    /**
     * Dissolve into the section above instead of meeting it at an edge: the photo reaches up by one seam
     * (`--seam`) and fades in across it, so one photo turns into the next with no dark band between them.
     * This section needs `overflow-x-clip` (overflow-hidden or overflow-clip would cut off the part reaching
     * up). Either the sections are not `isolate` and the page root is, so the photos share one layer and
     * this one stays under the section above's content (home, how it works: long seams); or, where the
     * section is isolated (the footer), the section above needs at least `--seam` of bottom padding.
     */
    seam?: boolean;
    className?: string;
};

/**
 * A photograph filling a dark section, with shade only where text sits on it. The parent needs `relative`
 * and an `isolate` on itself or the page root, and `overflow-hidden` (`overflow-x-clip` with `pinned` or
 * `seam`). It must not have a background colour of its own: that would paint over the photo.
 */
export default function PhotoBackdrop({
    src, position = 'center', phonePosition, scrim = 'center', eager = false, fixed = false, pinned = false, seam = false, className,
}: Props) {
    const s = SCRIMS[scrim];
    const photo = (
        <>
            <Image
                src={src}
                alt=""
                fill
                sizes="100vw"
                quality={75}
                placeholder="blur"
                loading={eager ? 'eager' : 'lazy'}
                fetchPriority={eager ? 'high' : 'auto'}
                className="object-cover [object-position:var(--pos-phone)] md:[object-position:var(--pos)]"
                style={{ '--pos': position, '--pos-phone': phonePosition ?? position } as CSSProperties}
            />
            <div className={cn('absolute inset-0', s.from === 'lg' ? 'lg:hidden' : 'md:hidden')} style={{ backgroundImage: s.phone }} />
            <div className={cn('absolute inset-0 hidden', s.from === 'lg' ? 'lg:block' : 'md:block')} style={{ backgroundImage: s.wide }} />
        </>
    );
    return (
        <div
            aria-hidden="true"
            className={cn(
                fixed ? 'fixed inset-0' : seam ? 'absolute inset-x-0 bottom-0 top-[calc(var(--seam)*-1)]' : 'absolute inset-0',
                'pointer-events-none -z-10 bg-farm-night',
                className,
            )}
            style={seam ? { maskImage: SEAM_MASK, WebkitMaskImage: SEAM_MASK } : undefined}
        >
            {pinned ? (
                // Sticky box, one screen high at most; the relative box inside is what next/image fills.
                <div className="sticky top-0 h-full max-h-svh">
                    <div className="relative h-full">{photo}</div>
                </div>
            ) : photo}
        </div>
    );
}
