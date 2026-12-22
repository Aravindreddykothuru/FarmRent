'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import EquipmentCard, { type EquipmentCardData } from '@/components/EquipmentCard';
import HeroBookingCard from '@/components/home/HeroBookingCard';
import {
    Search, MapPin, Loader2, ArrowRight, ArrowUpRight,
    ShieldCheck, BadgeCheck, Phone, Navigation,
} from 'lucide-react';
import { nodeApi } from '@/lib/api';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

const CATEGORIES = [
    { id: 'tractor',           labelKey: 'equipment.tractor' },
    { id: 'combine-harvester', labelKey: 'equipment.harvester' },
    { id: 'rotavator',         labelKey: 'equipment.rotavator' },
    { id: 'boom-sprayer',      labelKey: 'equipment.sprayer' },
    { id: 'seed-drill',        labelKey: 'equipment.seedDrill' },
    { id: 'thresher',          labelKey: 'equipment.thresher' },
    { id: 'water-pump',        labelKey: 'equipment.waterPump' },
    { id: 'power-tiller',      labelKey: 'equipment.tiller' },
];

const POPULAR_SEARCHES = ['Mahindra tractor', 'Paddy harvester', 'Rotavator 45 HP', 'Boom sprayer', 'Seed drill'];

function EquipmentCardSkeleton() {
    return (
        <div className="overflow-hidden rounded-2xl border border-ink/[0.08] bg-paper-card">
            <Skeleton className="h-44 w-full rounded-none bg-paper-raised" />
            <div className="space-y-2 p-4">
                <Skeleton className="h-4 w-3/4 bg-paper-raised" />
                <Skeleton className="h-3 w-1/2 bg-paper-raised" />
                <Skeleton className="mt-3 h-4 w-1/3 bg-paper-raised" />
            </div>
        </div>
    );
}

function SectionHead({ title, subtitle, href, linkLabel }: { title: string; subtitle?: string; href?: string; linkLabel?: string }) {
    return (
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <h2 className="text-2xl font-medium leading-tight text-ink sm:text-[28px]">{title}</h2>
                {subtitle && <p className="mt-2 text-base text-ink-2">{subtitle}</p>}
            </div>
            {href && linkLabel && (
                <Link href={href} className="flex flex-shrink-0 items-center gap-1.5 text-sm text-field transition-colors duration-150 hover:text-field-hover">
                    {linkLabel} <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Link>
            )}
        </div>
    );
}

export default function HomePage() {
    const router = useRouter();
    const { user, isAuthenticated } = useAuth();
    const { t } = useLanguage();
    const { state: geoState, request: requestLocation } = useGeolocation();
    const [search, setSearch]           = useState('');
    const [featured, setFeatured]       = useState<EquipmentCardData[]>([]);
    const [nearby, setNearby]           = useState<EquipmentCardData[]>([]);
    const [loadingFeatured, setLF]      = useState(true);
    const [loadingNearby, setLN]        = useState(false);
    const [stats, setStats]             = useState<{ machines: number; renters: number; states: number; bookings: number } | null>(null);

    useEffect(() => {
        nodeApi.get<any>('/machines?status=available&sort=rating&limit=8')
            .then(r => setFeatured(r?.data?.machines ?? r?.machines ?? r?.data ?? []))
            .catch(() => setFeatured([]))
            .finally(() => setLF(false));

        // Real platform totals; the strip stays hidden rather than showing made-up numbers if this fails.
        nodeApi.get<{ machines: number; renters: number; states: number; bookings: number }>('/stats')
            .then(setStats)
            .catch(() => setStats(null));
    }, []);

    useEffect(() => {
        if (geoState.status !== 'resolved') return;
        setLN(true);
        nodeApi.get<any>(`/machines?status=available&sort=distance&lat=${geoState.position.lat}&lng=${geoState.position.lng}&limit=6`)
            .then(r => setNearby(r?.data?.machines ?? r?.machines ?? r?.data ?? []))
            .catch(() => setNearby([]))
            .finally(() => setLN(false));
    }, [geoState]);

    const locLabel = geoState.status === 'resolved'
        ? (geoState.position.address?.district || geoState.position.address?.village || 'Your Area')
        : null;

    const HOW_IT_WORKS = [
        { step: '01', title: t('home.step1Title'), desc: t('home.step1Desc') },
        { step: '02', title: t('home.step2Title'), desc: t('home.step2Desc') },
        { step: '03', title: t('home.step3Title'), desc: t('home.step3Desc') },
        { step: '04', title: t('home.step4Title'), desc: t('home.step4Desc') },
    ];

    const TRUST = [
        { icon: ShieldCheck, label: t('home.securePayments'), desc: t('home.securePaymentsDesc') },
        { icon: BadgeCheck,  label: t('home.verifiedOwners'), desc: t('home.verifiedOwnersDesc') },
        { icon: Phone,       label: t('home.support247'),     desc: t('home.support247Desc') },
        { icon: Navigation,  label: t('home.liveTracking'),   desc: t('home.liveTrackingDesc') },
    ];

    return (
        <div className="min-h-screen bg-paper text-ink">

            {/* ── Hero ── */}
            <section className="border-b border-ink/[0.08]">
                <div className="container mx-auto grid max-w-screen-xl items-center gap-12 px-4 py-12 sm:py-16 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-16 lg:px-8 lg:py-16 xl:gap-24">
                    <div className="animate-fade-in-up max-w-xl">
                        <h1 className="text-[40px] font-medium leading-[1.05] tracking-[-0.02em] text-ink sm:text-5xl lg:text-[64px]">
                            {t('home.heroLine1')} {t('home.heroLine2')} {t('home.heroLine3')}
                        </h1>

                        <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-2">
                            {t('home.heroSubtitle')}
                        </p>

                        <form
                            onSubmit={e => {
                                e.preventDefault();
                                router.push(search.trim() ? `/browse?q=${encodeURIComponent(search.trim())}` : '/browse');
                            }}
                            className="mt-8 flex max-w-lg gap-2"
                            role="search"
                        >
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-3" strokeWidth={1.5} />
                                <Input
                                    aria-label={t('home.search')}
                                    placeholder={t('home.searchPlaceholder')}
                                    value={search}
                                    onChange={e => setSearch(e.target.value)}
                                    className="h-14 rounded-[10px] border-ink/10 bg-paper-card pl-12 pr-4 text-base text-ink placeholder:text-ink-3 focus-visible:ring-2 focus-visible:ring-field focus-visible:ring-offset-0"
                                />
                            </div>
                            <Button type="submit" className="h-14 flex-shrink-0 rounded-[10px] px-6 text-base">
                                {t('home.search')}
                            </Button>
                        </form>

                        <div className="mt-4 flex max-w-lg flex-wrap items-baseline gap-x-4 gap-y-2 text-sm">
                            <span className="text-ink-3">{t('home.popular')}</span>
                            {POPULAR_SEARCHES.map(s => (
                                <button
                                    key={s}
                                    type="button"
                                    suppressHydrationWarning
                                    onClick={() => router.push(`/browse?q=${encodeURIComponent(s)}`)}
                                    className="text-ink-2 underline decoration-ink/20 underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-ink/60"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            suppressHydrationWarning
                            onClick={requestLocation}
                            className={cn(
                                'mt-6 flex min-h-[44px] items-center gap-2 text-sm transition-colors duration-150',
                                geoState.status === 'resolved' ? 'text-field' : 'text-ink-2 hover:text-ink'
                            )}
                        >
                            {geoState.status === 'requesting'
                                ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                                : <MapPin className="h-4 w-4" strokeWidth={1.5} />}
                            {geoState.status === 'resolved'
                                ? t('home.showingNear', { location: locLabel ?? '' })
                                : t('home.useLocation')}
                        </button>
                    </div>

                    <HeroBookingCard className="animate-fade-in-up animation-delay-100 w-full max-w-[460px] lg:justify-self-end" />
                </div>
            </section>

            {/* ── Live platform totals ── */}
            {stats && (
                <section className="border-b border-ink/[0.08] bg-paper-card">
                    <div className="container mx-auto max-w-screen-xl px-4 lg:px-8">
                        {/* gap-px over a hairline background draws the dividers between cells only */}
                        <dl className="grid grid-cols-2 gap-px bg-ink/[0.08] md:grid-cols-4">
                            {[
                                { value: stats.machines, label: t('home.equipmentListed') },
                                { value: stats.renters,  label: t('home.farmerServed') },
                                { value: stats.bookings, label: t('home.bookingsMade') },
                                { value: stats.states,   label: t('home.statesCovered') },
                            ].map(s => (
                                <div key={s.label} className="bg-paper-card py-6 pl-0 pr-4 even:pl-6 md:pl-6 md:first:pl-0">
                                    <dt className="text-sm text-ink-3">{s.label}</dt>
                                    <dd className="mt-1 font-mono text-[28px] leading-tight text-ink tabular-nums">{s.value.toLocaleString('en-IN')}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </section>
            )}

            <div className="container mx-auto max-w-screen-xl space-y-20 px-4 py-16 lg:px-8 lg:py-20">

                {/* ── Categories ── */}
                <section>
                    <SectionHead title={t('home.browseByCategory')} subtitle={t('home.findEquipment')} href="/browse" linkLabel={t('home.viewAll')} />
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {CATEGORIES.map(cat => (
                            <Link
                                key={cat.id}
                                href={`/browse?category=${cat.id}`}
                                className="group flex h-14 items-center justify-between rounded-xl border border-ink/[0.08] bg-paper-card px-4 text-base text-ink transition-colors duration-150 hover:border-ink/20 hover:bg-[#fffdf9]"
                            >
                                <span className="truncate">{t(cat.labelKey)}</span>
                                <ArrowUpRight className="h-4 w-4 flex-shrink-0 text-ink-3 transition-colors duration-150 group-hover:text-ink" strokeWidth={1.5} />
                            </Link>
                        ))}
                    </div>
                </section>

                {/* ── Nearby ── */}
                {(geoState.status === 'resolved' || geoState.status === 'requesting' || loadingNearby) && (
                    <section>
                        <SectionHead
                            title={geoState.status === 'requesting' ? t('home.findingNearby') : t('home.nearYou', { location: locLabel ?? '' })}
                            subtitle={t('home.nearbySubtitle')}
                            href="/browse?sort=distance"
                            linkLabel={t('home.seeAll')}
                        />
                        {loadingNearby ? (
                            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                                {[...Array(4)].map((_, i) => <EquipmentCardSkeleton key={i} />)}
                            </div>
                        ) : nearby.length > 0 ? (
                            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                                {nearby.map(m => <EquipmentCard key={m._id ?? m.id} machine={m} />)}
                            </div>
                        ) : null}
                    </section>
                )}

                {/* ── Top rated ── */}
                <section>
                    <SectionHead title={t('home.topRated')} subtitle={t('home.highlyRated')} href="/browse?sort=rating" linkLabel={t('home.seeAll')} />
                    {loadingFeatured ? (
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                            {[...Array(4)].map((_, i) => <EquipmentCardSkeleton key={i} />)}
                        </div>
                    ) : featured.length > 0 ? (
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                            {featured.map(m => <EquipmentCard key={m._id ?? m.id} machine={m} variant="featured" />)}
                        </div>
                    ) : (
                        <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-ink/15 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-base font-medium text-ink">{t('home.noEquipment')}</p>
                                <p className="mt-1 text-sm text-ink-2">{t('home.newListingsDaily')}</p>
                            </div>
                            <Button asChild variant="outline" className="h-11">
                                <Link href={isAuthenticated && user?.role === 'owner' ? '/add-equipment' : '/register'}>{t('home.becomeOwner')}</Link>
                            </Button>
                        </div>
                    )}
                </section>

                {/* ── What comes with a booking ── */}
                <section>
                    <SectionHead title={t('home.whyChoose')} subtitle={t('home.builtFor')} />
                    <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
                        {TRUST.map(b => (
                            <div key={b.label} className="border-t border-ink/10 py-6">
                                <b.icon className="h-[18px] w-[18px] text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                                <p className="mt-4 text-base font-medium text-ink">{b.label}</p>
                                <p className="mt-1 text-sm leading-relaxed text-ink-2">{b.desc}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ── How it works ── */}
                <section>
                    <SectionHead title={t('home.howItWorks')} subtitle={t('home.howItWorksSubtitle')} href="/how-it-works" linkLabel={t('home.learnMore')} />
                    <ol className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
                        {HOW_IT_WORKS.map(s => (
                            <li key={s.step} className="border-t border-ink/10 py-6">
                                <span className="font-mono text-sm text-ink-3 tabular-nums">{s.step}</span>
                                <p className="mt-4 text-base font-medium text-ink">{s.title}</p>
                                <p className="mt-1 text-sm leading-relaxed text-ink-2">{s.desc}</p>
                            </li>
                        ))}
                    </ol>
                </section>

                {/* ── Farmers and owners ── */}
                <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="flex flex-col rounded-2xl border border-ink/[0.08] bg-paper-card p-6 sm:p-8">
                        <p className="text-sm text-ink-3">{t('home.forFarmers')}</p>
                        <h3 className="mt-3 text-2xl font-medium leading-tight text-ink">{t('home.rentToday')}</h3>
                        <p className="mt-3 max-w-md text-base leading-relaxed text-ink-2">{t('home.rentTodayDesc')}</p>
                        <div className="mt-auto pt-8">
                            <Button asChild className="h-11 px-5">
                                <Link href={isAuthenticated ? '/browse' : '/register'}>
                                    {isAuthenticated ? t('home.browseEquipment') : t('home.registerFarmer')}
                                    <ArrowRight className="ml-2 h-4 w-4" strokeWidth={1.5} />
                                </Link>
                            </Button>
                        </div>
                    </div>

                    <div className="flex flex-col rounded-2xl border border-ink/[0.08] bg-paper-card p-6 sm:p-8">
                        <p className="text-sm text-ink-3">{t('home.forOwners')}</p>
                        <h3 className="mt-3 text-2xl font-medium leading-tight text-ink">{t('home.earnFromFleet')}</h3>
                        <p className="mt-3 max-w-md text-base leading-relaxed text-ink-2">{t('home.earnDesc')}</p>
                        <div className="mt-auto pt-8">
                            <Button asChild variant="outline" className="h-11 px-5">
                                <Link href={isAuthenticated && user?.role === 'owner' ? '/add-equipment' : '/register'}>
                                    {isAuthenticated && user?.role === 'owner' ? t('home.listEquipment') : t('home.becomeOwner')}
                                    <ArrowRight className="ml-2 h-4 w-4" strokeWidth={1.5} />
                                </Link>
                            </Button>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
