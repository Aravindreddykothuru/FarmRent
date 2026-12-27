'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import EquipmentCard, { type EquipmentCardData } from '@/components/EquipmentCard';
import HeroSearch from '@/components/HeroSearch';
import PhotoBackdrop, { ON_PHOTO_CARD } from '@/components/PhotoBackdrop';
import { SectionHeading } from '@/components/SectionHeading';
import {
    MapPin, Loader2, ArrowRight, Check, Tractor,
    CreditCard, MapPinned, RotateCcw,
} from 'lucide-react';
import { nodeApi } from '@/lib/api';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { CATEGORY_IDS } from '@/lib/categories';
import { BACKDROPS, MACHINE_PHOTOS } from '@/lib/photos';
import { cn } from '@/lib/utils';

/** Machine types shown as photo cards; each id is a /browse category with a photo in lib/photos. */
const CATEGORIES = [
    { id: 'tractor',           labelKey: 'equipment.tractor',   descKey: 'home.cat.tractor' },
    { id: 'combine-harvester', labelKey: 'equipment.harvester', descKey: 'home.cat.harvester' },
    { id: 'rotavator',         labelKey: 'equipment.rotavator', descKey: 'home.cat.rotavator' },
    { id: 'boom-sprayer',      labelKey: 'equipment.sprayer',   descKey: 'home.cat.sprayer' },
    { id: 'seed-drill',        labelKey: 'equipment.seedDrill', descKey: 'home.cat.seedDrill' },
    { id: 'thresher',          labelKey: 'equipment.thresher',  descKey: 'home.cat.thresher' },
    { id: 'water-pump',        labelKey: 'equipment.waterPump', descKey: 'home.cat.waterPump' },
    { id: 'power-tiller',      labelKey: 'equipment.tiller',    descKey: 'home.cat.tiller' },
];

/** Machine types a renter can filter by on /browse ("All equipment" is not one). */
const MACHINE_TYPES = CATEGORY_IDS.filter(c => c.id).length;
/** Languages the site is translated into (messages/*.json). */
const LANGUAGES = 10;

const POPULAR_SEARCHES = ['Mahindra Tractor', 'Paddy Harvester', 'Rotavator 45 HP', 'Boom Sprayer', 'Seed Drill'];

/** Every section below the hero sits on its own photograph, pinned while the section scrolls past. */
const PHOTO_SECTION = 'relative overflow-x-clip py-20 lg:py-28';
const ON_PHOTO_TEXT = '[text-shadow:0_1px_16px_rgb(1_10_4_/_0.6)]';
const LINK_ON_PHOTO = cn('inline-flex items-center gap-2 text-sm font-semibold text-farm-leaf hover:text-farm-sprout', ON_PHOTO_TEXT);

function EquipmentCardSkeleton() {
    return (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-farm-night/55">
            <Skeleton className="h-44 w-full rounded-none bg-white/10" />
            <div className="p-4 space-y-2">
                <Skeleton className="h-3 w-1/3 bg-white/10" />
                <Skeleton className="h-4 w-3/4 bg-white/10" />
                <Skeleton className="h-3 w-1/2 bg-white/10" />
            </div>
        </div>
    );
}

export default function HomePage() {
    const router = useRouter();
    const { user, isAuthenticated } = useAuth();
    const { t } = useLanguage();
    const { state: geoState, request: requestLocation } = useGeolocation();
    const [featured, setFeatured]  = useState<EquipmentCardData[]>([]);
    const [nearby, setNearby]      = useState<EquipmentCardData[]>([]);
    const [loadingFeatured, setLF] = useState(true);
    const [loadingNearby, setLN]   = useState(false);

    useEffect(() => {
        nodeApi.get<any>('/machines?status=available&sort=rating&limit=8')
            .then(r => setFeatured(r?.data?.machines ?? r?.machines ?? r?.data ?? []))
            .catch(() => setFeatured([]))
            .finally(() => setLF(false));
    }, []);

    useEffect(() => {
        if (geoState.status !== 'resolved') return;
        setLN(true);
        nodeApi.get<any>(`/machines?status=available&sort=distance&lat=${geoState.position.lat}&lng=${geoState.position.lng}&limit=8`)
            .then(r => setNearby(r?.data?.machines ?? r?.machines ?? r?.data ?? []))
            .catch(() => setNearby([]))
            .finally(() => setLN(false));
    }, [geoState]);

    const locLabel = geoState.status === 'resolved'
        ? (geoState.position.address?.district || geoState.position.address?.village || 'Your Area')
        : null;

    const isOwner = isAuthenticated && user?.role === 'owner';
    const listHref = isOwner ? '/add-equipment' : '/register';

    const STEPS = [
        { title: t('home.step1Title'), desc: t('home.step1Desc') },
        { title: t('home.step2Title'), desc: t('home.step2Desc') },
        { title: t('home.step3Title'), desc: t('home.step3Desc') },
        { title: t('home.step4Title'), desc: t('home.step4Desc') },
    ];

    const SAFETY = [
        { icon: CreditCard, title: t('home.safe1Title'), desc: t('home.safe1Desc') },
        { icon: MapPinned,  title: t('home.safe2Title'), desc: t('home.safe2Desc') },
        { icon: RotateCcw,  title: t('home.safe3Title'), desc: t('home.safe3Desc') },
    ];

    const FACTS = [
        { value: String(MACHINE_TYPES), label: t('home.machineTypes') },
        { value: String(LANGUAGES),     label: t('home.languages') },
        { value: t('home.live'),        label: t('home.gpsTracking') },
    ];

    const showNearby = geoState.status === 'resolved' || geoState.status === 'requesting' || loadingNearby;

    return (
        <div className="on-dark relative isolate bg-farm-night [--seam:7rem] lg:[--seam:12rem]">
            {/* The page root is the one layer every section photo shares (`isolate` here, not on the sections),
                so each photo can dissolve a long way into the section above (`--seam`) and still sit under
                that section's cards and text. */}

            {/* ══════════════════════════════════ HERO ══ */}
            <section className="relative overflow-hidden pt-16 text-white">
                <PhotoBackdrop src={BACKDROPS.home} position="30% 60%" phonePosition="14% 60%" scrim="center" eager />

                <div className="container mx-auto flex min-h-[calc(100svh-4rem)] flex-col items-center justify-center px-4 py-16 text-center lg:px-8 lg:py-24">
                    <span className="inline-flex items-center gap-2 rounded-full border border-farm-leaf/50 bg-farm-night/65 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-farm-leaf">
                        <Tractor className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('home.agriMarket')}
                    </span>

                    <h1 className="mt-6 max-w-4xl [text-shadow:0_1px_16px_rgb(1_10_4_/_0.55)] font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
                        {t('home.heroLine1')} {t('home.heroLine2')}
                        <br />
                        <span className="text-farm-leaf">{t('home.heroLine3')}</span>
                    </h1>

                    <p className="mt-6 max-w-2xl text-base text-white/90 [text-shadow:0_1px_16px_rgb(1_10_4_/_0.55)] sm:text-lg">
                        {t('home.heroSubtitle')}
                    </p>

                    {/* Search, with voice: the Farm Assistant when it is on, voice search otherwise */}
                    <HeroSearch />

                    {/* Popular searches */}
                    <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                        {POPULAR_SEARCHES.map(s => (
                            <button
                                key={s}
                                type="button"
                                suppressHydrationWarning
                                onClick={() => router.push(`/browse?q=${encodeURIComponent(s)}`)}
                                className="rounded-full border border-white/25 bg-farm-night/50 px-3 py-1 text-xs font-medium text-white/90 transition-colors hover:border-farm-leaf/60 hover:text-white"
                            >
                                {s}
                            </button>
                        ))}
                    </div>

                    {/* Location */}
                    <button
                        type="button"
                        suppressHydrationWarning
                        onClick={requestLocation}
                        className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-farm-leaf [text-shadow:0_1px_16px_rgb(1_10_4_/_0.55)] transition-colors hover:text-farm-sprout"
                    >
                        {geoState.status === 'requesting'
                            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            : <MapPin className="h-4 w-4" aria-hidden="true" />}
                        {geoState.status === 'resolved'
                            ? t('home.showingNear', { location: locLabel ?? '' })
                            : t('home.useLocation')}
                    </button>

                    {/* Facts — fixed values, so nothing pops in or shifts once the page has loaded */}
                    <dl className="mt-14 grid w-full max-w-xl grid-cols-3 gap-4 [text-shadow:0_1px_16px_rgb(1_10_4_/_0.55)] sm:gap-10">
                        {FACTS.map(f => (
                            <div key={f.label}>
                                <dt className="sr-only">{f.label}</dt>
                                <dd className="font-display text-2xl font-bold text-farm-leaf sm:text-3xl">{f.value}</dd>
                                <dd className="mt-1 text-xs text-white/80 sm:text-sm">{f.label}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </section>

            {/* ══════════════════════════════════ CATEGORIES ══ */}
            <section id="equipment" className={PHOTO_SECTION}>
                <PhotoBackdrop src={BACKDROPS.fields} position="50% 50%" phonePosition="51% 50%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading onPhoto title={t('home.catTitle')} subtitle={t('home.findEquipment')} />

                    <div className="mx-auto mt-12 grid max-w-6xl grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
                        {CATEGORIES.map(cat => (
                            <Link
                                key={cat.id}
                                href={`/browse?category=${cat.id}`}
                                className={cn('group flex flex-col overflow-hidden rounded-xl transition-colors hover:border-farm-leaf/50', ON_PHOTO_CARD)}
                            >
                                <span className="relative aspect-[3/2] w-full bg-farm-deep">
                                    <Image
                                        src={MACHINE_PHOTOS[cat.id]}
                                        alt=""
                                        fill
                                        sizes="(min-width: 1024px) 280px, 50vw"
                                        placeholder="blur"
                                        className="object-cover"
                                    />
                                </span>
                                <span className="flex flex-1 flex-col p-4 sm:p-5">
                                    <span className="font-display text-base font-semibold text-white transition-colors group-hover:text-farm-leaf sm:text-lg">
                                        {t(cat.labelKey)}
                                    </span>
                                    <span className="mt-1 text-xs text-white/70 sm:text-sm">{t(cat.descKey)}</span>
                                </span>
                            </Link>
                        ))}
                    </div>

                    <div className="mt-10 text-center">
                        <Link
                            href="/browse"
                            className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-farm-night/60 px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-farm-leaf/60 hover:text-farm-leaf"
                        >
                            {t('home.browseEquipment')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </section>

            {/* ══════════════════════════════════ NEARBY ══ */}
            {showNearby && (
                <section className={PHOTO_SECTION}>
                    <PhotoBackdrop src={BACKDROPS.browse} position="40% 50%" phonePosition="38% 50%" scrim="even" pinned seam />
                    <div className="container mx-auto px-4 lg:px-8">
                        <SectionHeading
                            onPhoto
                            title={geoState.status === 'requesting' ? t('home.findingNearby') : t('home.nearYou', { location: locLabel ?? '' })}
                            subtitle={t('home.nearbySubtitle')}
                        />
                        <div className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                            {loadingNearby || geoState.status === 'requesting'
                                ? [...Array(4)].map((_, i) => <EquipmentCardSkeleton key={i} />)
                                : nearby.map(m => <EquipmentCard key={m._id ?? m.id} machine={m} tone="dark" />)}
                        </div>
                        {!loadingNearby && geoState.status === 'resolved' && nearby.length === 0 && (
                            <p className={cn('mt-8 text-center text-sm text-white/85', ON_PHOTO_TEXT)}>{t('home.noEquipment')}</p>
                        )}
                    </div>
                </section>
            )}

            {/* ══════════════════════════════════ TOP RATED ══ */}
            <section className={PHOTO_SECTION}>
                <PhotoBackdrop src={BACKDROPS.getStarted} position="45% 50%" phonePosition="22% 50%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading onPhoto title={t('home.topRatedTitle')} subtitle={t('home.highlyRated')} />

                    {loadingFeatured ? (
                        <div className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                            {[...Array(4)].map((_, i) => <EquipmentCardSkeleton key={i} />)}
                        </div>
                    ) : featured.length > 0 ? (
                        <>
                            <div className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                                {featured.map(m => <EquipmentCard key={m._id ?? m.id} machine={m} variant="featured" tone="dark" />)}
                            </div>
                            <div className="mt-10 text-center">
                                <Link href="/browse?sort=rating" className={LINK_ON_PHOTO}>
                                    {t('home.seeAll')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                            </div>
                        </>
                    ) : (
                        <div className={cn('mx-auto mt-12 max-w-3xl rounded-xl px-6 py-14 text-center', ON_PHOTO_CARD)}>
                            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-farm-leaf/15 text-farm-leaf">
                                <Tractor className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
                            </span>
                            <p className="mt-5 font-display text-lg font-semibold text-white">{t('home.noEquipment')}</p>
                            <p className="mt-1 text-sm text-white/75">{t('home.newListingsDaily')}</p>
                            <Link
                                href={listHref}
                                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-farm-leaf px-5 py-3 text-sm font-bold text-farm-night transition-colors hover:bg-farm-sprout"
                            >
                                {t('home.listYours')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                        </div>
                    )}
                </div>
            </section>

            {/* ══════════════════════════════════ HOW IT WORKS ══ */}
            <section id="how-it-works" className={PHOTO_SECTION}>
                <PhotoBackdrop src={BACKDROPS.renters} position="50% 55%" phonePosition="48% 50%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading onPhoto title={t('home.howTitle')} subtitle={t('home.howItWorksSubtitle')} />

                    <ol className="mx-auto mt-12 grid max-w-6xl gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                        {STEPS.map((s, i) => (
                            <li key={s.title} className={cn('rounded-xl p-6', ON_PHOTO_CARD)}>
                                <span className="font-display text-4xl font-bold text-farm-leaf/60" aria-hidden="true">
                                    {String(i + 1).padStart(2, '0')}
                                </span>
                                <h3 className="mt-2 font-display text-lg font-semibold text-white">{s.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-white/75">{s.desc}</p>
                            </li>
                        ))}
                    </ol>

                    <div className="mt-10 text-center">
                        <Link href="/how-it-works" className={LINK_ON_PHOTO}>
                            {t('home.learnMore')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </section>

            {/* ══════════════════════════════════ SAFE RENTALS ══ */}
            <section className={PHOTO_SECTION}>
                <PhotoBackdrop src={BACKDROPS.safety} position="50% 40%" phonePosition="40% 40%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading onPhoto eyebrow={t('home.safeBadge')} title={t('home.safeTitle')} subtitle={t('home.safeSub')} />

                    <div className="mx-auto mt-12 grid max-w-6xl gap-4 sm:gap-5 md:grid-cols-3">
                        {SAFETY.map((s, i) => (
                            <div key={s.title} className={cn('rounded-xl p-6 text-center sm:p-8', ON_PHOTO_CARD)}>
                                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-farm-leaf/15 text-farm-leaf">
                                    <s.icon className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <p className="mt-4 text-xs font-semibold text-farm-leaf">{t('home.stepLabel', { n: String(i + 1) })}</p>
                                <h3 className="mt-1 font-display text-lg font-semibold text-white">{s.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-white/75">{s.desc}</p>
                            </div>
                        ))}
                    </div>

                    <ul className="mt-10 flex flex-wrap justify-center gap-3">
                        {[t('home.verifiedOwners'), t('home.securePayments'), t('home.step4Title')].map(label => (
                            <li key={label} className="inline-flex items-center gap-1.5 rounded-full border border-farm-leaf/40 bg-farm-night/65 px-4 py-1.5 text-sm font-medium text-white">
                                <Check className="h-4 w-4 text-farm-leaf" aria-hidden="true" /> {label}
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            {/* ══════════════════════════════════ FARMERS / OWNERS ══ */}
            <section className={PHOTO_SECTION}>
                <PhotoBackdrop src={BACKDROPS.owners} position="50% 65%" phonePosition="70% 50%" scrim="even" pinned seam />
                <div className="container mx-auto grid max-w-6xl gap-5 px-4 md:grid-cols-2 lg:px-8">
                    <div className={cn('flex flex-col rounded-xl p-7 text-white sm:p-10', ON_PHOTO_CARD)}>
                        <span className="text-xs font-semibold uppercase tracking-wider text-farm-leaf">{t('home.forFarmers')}</span>
                        <h3 className="mt-3 font-display text-2xl font-bold sm:text-3xl">{t('home.rentToday')}</h3>
                        <p className="mt-3 flex-1 text-sm leading-relaxed text-white/75 sm:text-base">{t('home.rentTodayDesc')}</p>
                        <Link
                            href={isAuthenticated ? '/browse' : '/register'}
                            className="mt-7 inline-flex w-fit items-center gap-2 rounded-lg bg-farm-leaf px-6 py-3 text-sm font-bold text-farm-night transition-colors hover:bg-farm-sprout"
                        >
                            {isAuthenticated ? t('home.browseEquipment') : t('home.registerFarmer')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>

                    <div className={cn('flex flex-col rounded-xl p-7 text-white sm:p-10', ON_PHOTO_CARD)}>
                        <span className="text-xs font-semibold uppercase tracking-wider text-farm-leaf">{t('home.forOwners')}</span>
                        <h3 className="mt-3 font-display text-2xl font-bold sm:text-3xl">{t('home.earnFromFleet')}</h3>
                        <p className="mt-3 flex-1 text-sm leading-relaxed text-white/75 sm:text-base">{t('home.earnDesc')}</p>
                        <Link
                            href={listHref}
                            className="mt-7 inline-flex w-fit items-center gap-2 rounded-lg bg-farm-leaf px-6 py-3 text-sm font-bold text-farm-night transition-colors hover:bg-farm-sprout"
                        >
                            {isOwner ? t('home.listEquipment') : t('home.becomeOwner')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            </section>
        </div>
    );
}
