'use client';

import { useLanguage } from '@/context/LanguageContext';

/*
 * The home page's one rich moment: an example booking, drawn in code.
 * A patchwork of paddy, red earth and fallow plots, a canal, the road out of the owner's village
 * and the route to the renter's field. Everything around it on the page stays quiet.
 */

// Plot boundaries: x positions on each of the four horizontal bund lines. Neighbouring rows share
// their corners, so the plots tile with slanted sides like real field boundaries.
const XS = [
    [0, 80, 152, 236, 306, 380, 440],
    [0, 70, 160, 228, 312, 372, 440],
    [0, 86, 146, 240, 300, 388, 440],
    [0, 76, 156, 232, 310, 378, 440],
];
const YS = [0, 62, 128, 200];

const PADDY = '#8faa62';
const PADDY_LIGHT = '#a9bd78';
const YOUNG = '#c4cb8c';
const EARTH = '#b86a43';
const EARTH_LIGHT = '#c98a60';
const FALLOW = '#d8c497';
const STUBBLE = '#e0cfa4';
const VILLAGE = '#e9dfc9';

const FILLS = [
    [PADDY, YOUNG, EARTH, PADDY_LIGHT, FALLOW, PADDY],
    [EARTH_LIGHT, PADDY, PADDY_LIGHT, STUBBLE, PADDY, YOUNG],
    [VILLAGE, FALLOW, YOUNG, EARTH, PADDY_LIGHT, EARTH_LIGHT],
];

const TARGET = { row: 1, col: 4 };

function plot(r: number, c: number) {
    return [
        `${XS[r][c]},${YS[r]}`,
        `${XS[r][c + 1]},${YS[r]}`,
        `${XS[r + 1][c + 1]},${YS[r + 1]}`,
        `${XS[r + 1][c]},${YS[r + 1]}`,
    ].join(' ');
}

const HOUSES = [
    [14, 146, 12, 9], [32, 140, 10, 8], [48, 150, 12, 9], [20, 164, 10, 8],
    [38, 168, 12, 9], [56, 172, 10, 8], [16, 182, 12, 8], [34, 186, 10, 8],
];

function FieldMap() {
    return (
        <svg viewBox="0 0 440 200" className="block h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="440" height="200" fill="#e6dcc6" />
            {FILLS.map((row, r) => row.map((fill, c) => (
                <polygon key={`${r}-${c}`} points={plot(r, c)} fill={fill} stroke="#e6dcc6" strokeWidth="3" strokeLinejoin="round" />
            )))}

            {/* crop rows on a few plots */}
            <g stroke="#7d9655" strokeWidth="1" opacity="0.5">
                {[8, 18, 28, 38, 48].map(y => <line key={y} x1="6" y1={y + 4} x2="72" y2={y + 2} />)}
            </g>
            <g stroke="#a65c37" strokeWidth="1" opacity="0.45">
                {[78, 90, 102, 114].map(y => <line key={y} x1="244" y1={y + 6} x2="306" y2={y} />)}
            </g>

            {/* canal */}
            <path d="M0 52 C 120 68, 250 38, 440 58" fill="none" stroke="#8fb0b2" strokeWidth="5" strokeLinecap="round" />
            <path d="M0 52 C 120 68, 250 38, 440 58" fill="none" stroke="#a9c6c6" strokeWidth="2" strokeLinecap="round" />

            {/* village */}
            {HOUSES.map(([x, y, w, h], i) => (
                <rect key={i} x={x} y={y} width={w} height={h} rx="1.5" fill="#d3c6ad" stroke="#a89a82" strokeWidth="0.75" />
            ))}

            {/* road */}
            <path d="M0 176 C 90 168, 160 152, 232 128 S 360 98, 440 90" fill="none" stroke="#c9bca3" strokeWidth="9" strokeLinecap="round" />
            <path d="M0 176 C 90 168, 160 152, 232 128 S 360 98, 440 90" fill="none" stroke="#f3ecdd" strokeWidth="7" strokeLinecap="round" />

            {/* the renter's field */}
            <polygon points={plot(TARGET.row, TARGET.col)} fill="none" stroke="#fdfbf7" strokeWidth="2.5" strokeLinejoin="round" />

            {/* route: owner's village to the field */}
            <path d="M44 164 C 110 160, 170 146, 232 127 S 300 104, 338 96" fill="none" stroke="#fdfbf7" strokeWidth="6" strokeLinecap="round" />
            <path d="M44 164 C 110 160, 170 146, 232 127 S 300 104, 338 96" fill="none" stroke="#1f1b16" strokeWidth="2.5" strokeLinecap="round" />

            <circle cx="44" cy="164" r="6" fill="#1f1b16" stroke="#fdfbf7" strokeWidth="2.5" />
            <circle cx="342" cy="94" r="8" fill="#2d6a2f" stroke="#fdfbf7" strokeWidth="2.5" />
            <circle cx="342" cy="94" r="2.5" fill="#fdfbf7" />
        </svg>
    );
}

export default function HeroBookingCard({ className }: { className?: string }) {
    const { t } = useLanguage();

    const rows = [
        { label: t('home.card.owner'),    value: <span>Ramesh Reddy, Chandragiri</span> },
        { label: t('home.card.dates'),    value: <span className="font-mono tabular-nums">5–7 Jan · {t('home.card.days', { count: '3' })}</span> },
        { label: t('home.card.distance'), value: <span className="font-mono tabular-nums">12 km</span> },
        { label: t('home.card.rate'),     value: <span className="font-mono tabular-nums">₹1,800/day</span> },
    ];

    return (
        <figure className={className}>
            <div
                role="img"
                aria-label="Example booking: a 45 HP tractor from Chandragiri, 12 km away, ₹1,800 a day for 3 days, ₹5,400 in total"
                className="overflow-hidden rounded-2xl border border-ink/10 bg-paper-card shadow-[0_32px_64px_-32px_rgba(31,27,22,0.35)]"
            >
                <div className="relative aspect-[440/200] w-full">
                    <FieldMap />
                    <span className="absolute bottom-3 left-3 rounded-md bg-paper-card/95 px-2 py-1 text-xs text-ink shadow-sm">
                        Chandragiri
                    </span>
                    <span className="absolute right-[9%] top-[16%] rounded-md bg-paper-card/95 px-2 py-1 text-xs text-ink shadow-sm">
                        {t('home.card.yourField')}
                    </span>
                    <span className="absolute left-[42%] top-[62%] rounded-md bg-ink px-2 py-1 font-mono text-xs text-paper tabular-nums">
                        12 km
                    </span>
                </div>

                <div className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                            <p className="text-lg font-medium leading-snug text-ink">Mahindra 575 DI</p>
                            <p className="mt-1 text-sm text-ink-3">{t('home.card.machine')}</p>
                        </div>
                        <span className="flex flex-shrink-0 items-center gap-2 pt-1 text-sm text-field">
                            <span className="h-2 w-2 rounded-full bg-field" aria-hidden="true" />
                            {t('home.card.available')}
                        </span>
                    </div>

                    <dl className="mt-5 divide-y divide-ink/[0.08] border-y border-ink/[0.08] text-sm">
                        {rows.map(r => (
                            <div key={r.label} className="flex items-center justify-between gap-4 py-3">
                                <dt className="text-ink-3">{r.label}</dt>
                                <dd className="text-right text-ink">{r.value}</dd>
                            </div>
                        ))}
                    </dl>

                    <div className="mt-5 flex items-end justify-between gap-4">
                        <div>
                            <p className="text-sm text-ink-3">{t('home.card.total')}</p>
                            <p className="mt-1 font-mono text-2xl leading-none text-ink tabular-nums">₹5,400</p>
                        </div>
                        <span className="inline-flex h-11 items-center rounded-lg bg-field px-5 text-sm font-medium text-white">
                            {t('home.card.request')}
                        </span>
                    </div>
                </div>
            </div>
            <figcaption className="mt-3 text-sm text-ink-3">{t('home.card.example')}</figcaption>
        </figure>
    );
}
