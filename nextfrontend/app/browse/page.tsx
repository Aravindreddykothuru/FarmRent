'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import EquipmentCard, { type EquipmentCardData } from '@/components/EquipmentCard';
import PhotoBackdrop, { ON_PHOTO_CARD } from '@/components/PhotoBackdrop';
import {
    Search, MapPin, SlidersHorizontal, LayoutGrid, List,
    Map, Loader2, Navigation, X, Star, ChevronDown,
    ArrowUpDown, Zap, Tractor,
} from 'lucide-react';
import { nodeApi } from '@/lib/api';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';
import { CATEGORY_IDS } from '@/lib/categories';
import { BACKDROPS } from '@/lib/photos';

const EquipmentMap = dynamic(() => import('@/components/EquipmentMap'), {
    ssr: false,
    loading: () => <div className="h-[560px] rounded-2xl bg-farm-night/60" />,
});

// SORT_OPTIONS labels are set inside BrowseContent using t() to support i18n

const RADIUS_OPTIONS = [
    { value: '10',  label: '10 km' },
    { value: '25',  label: '25 km' },
    { value: '50',  label: '50 km' },
    { value: '100', label: '100 km' },
    { value: '200', label: '200 km' },
];

const PRICE_PRESETS = [
    { label: 'Under ₹1,000', min: '', max: '1000' },
    { label: '₹1k–₹3k',     min: '1000', max: '3000' },
    { label: '₹3k–₹5k',     min: '3000', max: '5000' },
    { label: 'Above ₹5k',   min: '5000', max: '' },
];

// The page sits on a photograph, so every control is a see-through dark surface with white text,
// and a chosen option is FarmRent's light green.
const LABEL = 'mb-3 text-xs font-semibold uppercase tracking-wider text-white/60';
const CHIP = 'rounded-lg border text-xs font-semibold transition-colors';
const CHIP_ON = 'border-farm-leaf bg-farm-leaf text-farm-night';
const CHIP_OFF = 'border-white/20 text-white/80 hover:border-farm-leaf/60 hover:text-white';
const FIELD = 'border-white/15 bg-farm-night/60 text-white placeholder:text-white/55 focus-visible:ring-farm-leaf focus-visible:ring-offset-0';
const CONTROL = 'border-white/20 bg-farm-night/60 text-white hover:bg-white/10 hover:text-white';
const FILTER_BADGE = 'gap-1 border border-white/20 bg-farm-night/65 text-white hover:bg-farm-night/65';
const ON_PHOTO_TEXT = '[text-shadow:0_1px_16px_rgb(1_10_4_/_0.6)]';

function SkeletonCard() {
    return (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-farm-night/55">
            <Skeleton className="h-44 w-full rounded-none bg-white/10" />
            <div className="p-4 space-y-2.5">
                <Skeleton className="h-3 w-1/4 bg-white/10" />
                <Skeleton className="h-4 w-3/4 bg-white/10" />
                <Skeleton className="h-3 w-1/2 bg-white/10" />
                <Skeleton className="h-5 w-1/3 mt-1 bg-white/10" />
            </div>
        </div>
    );
}

function NoResults({ actionLabel, onClear }: { actionLabel: string; onClear: () => void }) {
    const { t } = useLanguage();
    return (
        <div className={cn('flex flex-col items-center rounded-xl px-6 py-16 text-center', ON_PHOTO_CARD)}>
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-farm-leaf/15 text-farm-leaf">
                <Tractor className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="mt-5 font-display text-xl font-semibold text-white">{t('browse.noEquipment')}</h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/75">{t('browse.tryFilters')}</p>
            <button type="button" onClick={onClear}
                className="mt-6 inline-flex items-center rounded-lg bg-farm-leaf px-5 py-2.5 text-sm font-bold text-farm-night transition-colors hover:bg-farm-sprout">
                {actionLabel}
            </button>
        </div>
    );
}

function FilterSidebar({
    category, setCategory,
    minPrice, setMinPrice, maxPrice, setMaxPrice,
    minRating, setMinRating,
    radius, setRadius,
    onClear,
    activeCount,
}: {
    category: string; setCategory: (v: string) => void;
    minPrice: string; setMinPrice: (v: string) => void;
    maxPrice: string; setMaxPrice: (v: string) => void;
    minRating: string; setMinRating: (v: string) => void;
    radius: string; setRadius: (v: string) => void;
    onClear: () => void; activeCount: number;
}) {
    const { t } = useLanguage();
    return (
        <aside className="w-64 flex-shrink-0 space-y-5 text-white">
            <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-white flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-farm-leaf" />
                    {t('browse.filters')}
                    {activeCount > 0 && (
                        <span className="bg-farm-leaf text-farm-night text-[10px] font-bold px-1.5 py-0.5 rounded-full">{activeCount}</span>
                    )}
                </h3>
                {activeCount > 0 && (
                    <button type="button" onClick={onClear} className="text-xs text-white/70 font-semibold hover:text-white flex items-center gap-1">
                        <X className="h-3 w-3" /> {t('browse.clearAll')}
                    </button>
                )}
            </div>

            {/* Category */}
            <div>
                <p className={LABEL}>{t('browse.category')}</p>
                <div className="space-y-0.5">
                    {CATEGORY_IDS.map(cat => (
                        <button key={cat.id} type="button"
                            onClick={() => setCategory(cat.id)}
                            aria-pressed={category === cat.id}
                            className={cn(
                                'w-full rounded-lg px-3 py-2 text-left text-sm transition-colors',
                                category === cat.id
                                    ? 'bg-farm-leaf font-semibold text-farm-night'
                                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                            )}>
                            {t(cat.labelKey)}
                        </button>
                    ))}
                </div>
            </div>

            {/* Price Range */}
            <div className="border-t border-white/10 pt-4">
                <p className={LABEL}>{t('browse.pricePerDay')}</p>
                <div className="flex gap-2 mb-2">
                    <Input type="number" placeholder="Min" value={minPrice} onChange={e => setMinPrice(e.target.value)}
                        className={cn('h-9 text-sm', FIELD)} />
                    <Input type="number" placeholder="Max" value={maxPrice} onChange={e => setMaxPrice(e.target.value)}
                        className={cn('h-9 text-sm', FIELD)} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {PRICE_PRESETS.map(p => (
                        <button key={p.label} type="button"
                            onClick={() => { setMinPrice(p.min); setMaxPrice(p.max); }}
                            className={cn(CHIP, 'px-2 py-1 text-[11px]', minPrice === p.min && maxPrice === p.max ? CHIP_ON : CHIP_OFF)}>
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Min Rating */}
            <div className="border-t border-white/10 pt-4">
                <p className={LABEL}>{t('browse.minRating')}</p>
                <div className="flex gap-2">
                    {['', '3', '4', '4.5'].map(r => (
                        <button key={r} type="button"
                            onClick={() => setMinRating(r)}
                            className={cn(CHIP, 'flex items-center gap-1 px-2.5 py-1.5', minRating === r ? CHIP_ON : CHIP_OFF)}>
                            {r ? <><Star className="h-3 w-3 fill-current" /> {r}+</> : t('browse.any')}
                        </button>
                    ))}
                </div>
            </div>

            {/* Search Radius */}
            <div className="border-t border-white/10 pt-4">
                <p className={LABEL}>{t('browse.searchRadius')}</p>
                <div className="grid grid-cols-3 gap-1.5">
                    {RADIUS_OPTIONS.map(r => (
                        <button key={r.value} type="button"
                            onClick={() => setRadius(r.value)}
                            className={cn(CHIP, 'py-1.5', radius === r.value ? CHIP_ON : CHIP_OFF)}>
                            {r.label}
                        </button>
                    ))}
                </div>
            </div>
        </aside>
    );
}

function BrowseContent() {
    const searchParams = useSearchParams();
    const { isAuthenticated } = useAuth();
    const { t } = useLanguage();

    const SORT_OPTIONS = [
        { value: 'distance',   label: t('browse.sortNearest') },
        { value: 'rating',     label: t('browse.sortRating') },
        { value: 'price_asc',  label: t('browse.sortPriceLow') },
        { value: 'price_desc', label: t('browse.sortPriceHigh') },
        { value: 'newest',     label: t('browse.sortNewest') },
    ];

    const [machines, setMachines]     = useState<EquipmentCardData[]>([]);
    const [favIds, setFavIds]         = useState<string[]>([]);
    const [isLoading, setIsLoading]   = useState(true);
    const [total, setTotal]           = useState(0);
    const [view, setView]             = useState<'grid' | 'list' | 'map'>('grid');
    const [showMobileFilters, setShowMobileFilters] = useState(false);

    const [search,    setSearch]    = useState(searchParams.get('q') ?? '');
    const [category,  setCategory]  = useState(searchParams.get('category') ?? '');
    const [minPrice,  setMinPrice]  = useState('');
    const [maxPrice,  setMaxPrice]  = useState('');
    const [minRating, setMinRating] = useState('');
    const [radius,    setRadius]    = useState('50');
    const [sort,      setSort]      = useState(searchParams.get('sort') ?? 'distance');

    const { state: geoState, request: requestLocation, reset: resetLocation } = useGeolocation();
    const [manualLoc, setManualLoc] = useState(searchParams.get('loc') ?? '');

    const activeFilterCount = [category, minPrice || maxPrice, minRating, radius !== '50' ? radius : ''].filter(Boolean).length;

    const clearFilters = () => {
        setCategory(''); setMinPrice(''); setMaxPrice('');
        setMinRating(''); setRadius('50');
    };

    // Fetch favorites IDs
    useEffect(() => {
        if (!isAuthenticated) return;
        nodeApi.get<any>('/favorites/ids').then(r => setFavIds(r?.ids ?? [])).catch(() => {});
    }, [isAuthenticated]);

    // Fetch machines (debounced)
    useEffect(() => {
        let stale = false;
        const timer = setTimeout(async () => {
            setIsLoading(true);
            const params: Record<string, string> = { status: 'available', sort, limit: '48' };
            if (search)    params.q        = search;
            if (category)  params.type     = category;
            if (minPrice)  params.minPrice = minPrice;
            if (maxPrice)  params.maxPrice = maxPrice;
            if (minRating) params.minRating = minRating;
            if (radius)    params.radius   = radius;
            if (geoState.status === 'resolved') {
                params.lat = String(geoState.position.lat);
                params.lng = String(geoState.position.lng);
            } else if (/^\d{6}$/.test(manualLoc.trim())) {
                params.pincode = manualLoc.trim();
            } else if (manualLoc.trim()) {
                params.district = manualLoc.trim();
            }
            try {
                const res: any = await nodeApi.get(`/search/machines?${new URLSearchParams(params)}`);
                if (stale) return;
                const list = res?.data?.machines ?? res?.machines ?? res?.data ?? [];
                setMachines(list);
                setTotal(res?.total ?? list.length);
            } catch {
                if (!stale) { setMachines([]); setTotal(0); }
            } finally {
                if (!stale) setIsLoading(false);
            }
        }, 350);
        return () => { stale = true; clearTimeout(timer); };
    }, [search, category, minPrice, maxPrice, minRating, sort, radius, geoState, manualLoc]);

    const locValue = geoState.status === 'resolved'
        ? (geoState.position.address?.district || geoState.position.address?.village || 'Your Location')
        : manualLoc;

    const clearEverything = () => { clearFilters(); setSearch(''); };

    return (
        <div className="flex gap-6">
            {/* ── Desktop sidebar ───────────────────────────────────────── */}
            <div className="hidden lg:block">
                {/* Scrolls on its own when it is taller than the screen, so the radius buttons stay reachable. */}
                <div className={cn('sticky top-20 max-h-[calc(100svh-6rem)] overflow-y-auto rounded-xl p-5 [scrollbar-width:thin]', ON_PHOTO_CARD, 'lg:bg-farm-night/60')}>
                    <FilterSidebar
                        category={category} setCategory={setCategory}
                        minPrice={minPrice} setMinPrice={setMinPrice}
                        maxPrice={maxPrice} setMaxPrice={setMaxPrice}
                        minRating={minRating} setMinRating={setMinRating}
                        radius={radius} setRadius={setRadius}
                        onClear={clearFilters} activeCount={activeFilterCount}
                    />
                </div>
            </div>

            {/* ── Main content ──────────────────────────────────────────── */}
            <div className="flex-1 min-w-0">
                {/* Search + Location bar */}
                <div className="flex flex-col sm:flex-row gap-3 mb-4">
                    <div className="relative flex-1">
                        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/60" />
                        <Input placeholder={t('browse.locationPlaceholder')}
                            value={locValue}
                            onChange={e => { if (geoState.status === 'resolved') resetLocation(); setManualLoc(e.target.value); }}
                            className={cn('pl-9 pr-10 h-11', FIELD)} />
                        <button type="button" onClick={() => geoState.status === 'resolved' ? resetLocation() : requestLocation()}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                            title={geoState.status === 'resolved' ? 'Clear location' : 'Detect location'}>
                            {geoState.status === 'requesting'
                                ? <Loader2 className="h-4 w-4 animate-spin text-farm-leaf" />
                                : <Navigation className={cn('h-4 w-4', geoState.status === 'resolved' ? 'text-farm-leaf' : 'text-white/60')} />}
                        </button>
                    </div>
                    <div className="relative flex-[1.5]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/60" />
                        <Input placeholder={t('browse.searchPlaceholder')}
                            value={search} onChange={e => setSearch(e.target.value)}
                            className={cn('pl-9 h-11', FIELD)} />
                        {search && (
                            <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-white/10">
                                <X className="h-3.5 w-3.5 text-white/60" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Toolbar */}
                <div className="flex items-center gap-3 mb-5 flex-wrap">
                    <div className={cn('flex items-center gap-2 text-sm text-white/85 font-medium flex-1', ON_PHOTO_TEXT)}>
                        {isLoading ? (
                            <><Loader2 className="h-3.5 w-3.5 animate-spin text-farm-leaf" /> {t('browse.searching')}</>
                        ) : (
                            <span className="text-white font-semibold">
                                {geoState.status === 'resolved'
                                    ? t('browse.resultsNear', { count: String(total), location: locValue })
                                    : t('browse.results', { count: String(total) })}
                            </span>
                        )}
                    </div>

                    {/* Mobile filter toggle */}
                    <Button variant="outline" size="sm" className={cn('lg:hidden gap-1.5', CONTROL)} onClick={() => setShowMobileFilters(true)}>
                        <SlidersHorizontal className="h-4 w-4" />
                        {t('browse.filters')} {activeFilterCount > 0 && <span className="bg-farm-leaf text-farm-night text-[10px] rounded-full px-1.5 py-px">{activeFilterCount}</span>}
                    </Button>

                    {/* Sort */}
                    <Select value={sort} onValueChange={setSort}>
                        <SelectTrigger className="h-9 w-44 text-sm border-white/15 bg-farm-night/60 text-white focus:ring-farm-leaf focus:ring-offset-0">
                            <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-white/60" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="border-white/15 bg-farm-deep text-white">
                            {SORT_OPTIONS.map(o => (
                                <SelectItem key={o.value} value={o.value} className="focus:bg-white/10 focus:text-white">{o.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* View toggle */}
                    <div className="flex rounded-lg border border-white/15 overflow-hidden">
                        {([{ v: 'grid' as const, Icon: LayoutGrid, label: t('browse.gridView') }, { v: 'list' as const, Icon: List, label: t('browse.listView') }, { v: 'map' as const, Icon: Map, label: t('browse.mapView') }]).map(({ v, Icon, label }) => (
                            <button key={v} type="button" aria-label={label} aria-pressed={view === v} onClick={() => setView(v)}
                                className={cn('px-3 py-2 transition-colors', view === v ? 'bg-farm-leaf text-farm-night' : 'bg-farm-night/60 text-white/70 hover:bg-white/10 hover:text-white')}>
                                <Icon className="h-4 w-4" />
                            </button>
                        ))}
                    </div>
                </div>

                {/* Active filter badges */}
                {activeFilterCount > 0 && (
                    <div className="flex flex-wrap gap-2 mb-4">
                        {category && <Badge variant="secondary" className={FILTER_BADGE}>
                            {(() => { const cat = CATEGORY_IDS.find(c => c.id === category); return cat ? t(cat.labelKey) : ''; })()}
                            <button type="button" aria-label="Remove category filter" onClick={() => setCategory('')}><X className="h-3 w-3" /></button>
                        </Badge>}
                        {(minPrice || maxPrice) && <Badge variant="secondary" className={FILTER_BADGE}>
                            ₹{minPrice||'0'} – ₹{maxPrice||'∞'}/day
                            <button type="button" aria-label="Remove price filter" onClick={() => { setMinPrice(''); setMaxPrice(''); }}><X className="h-3 w-3" /></button>
                        </Badge>}
                        {minRating && <Badge variant="secondary" className={FILTER_BADGE}>
                            <Star className="h-3 w-3 fill-current text-farm-leaf" /> {minRating}+ stars
                            <button type="button" aria-label="Remove rating filter" onClick={() => setMinRating('')}><X className="h-3 w-3" /></button>
                        </Badge>}
                        {radius !== '50' && <Badge variant="secondary" className={FILTER_BADGE}>
                            <Zap className="h-3 w-3 text-farm-leaf" /> Within {radius} km
                            <button type="button" aria-label="Remove radius filter" onClick={() => setRadius('50')}><X className="h-3 w-3" /></button>
                        </Badge>}
                    </div>
                )}

                {/* Map view */}
                {view === 'map' && (
                    <div className="relative rounded-2xl overflow-hidden">
                        {isLoading && <div className="absolute inset-0 z-10 bg-farm-night/50 flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-farm-leaf" /></div>}
                        <EquipmentMap machines={machines as any} />
                    </div>
                )}

                {/* List view */}
                {view === 'list' && !isLoading && (
                    machines.length === 0 ? (
                        <NoResults actionLabel={t('browse.clearFilters')} onClear={clearEverything} />
                    ) : (
                        <div className="space-y-3">
                            {machines.map(m => (
                                <EquipmentCard key={m._id ?? m.id} machine={m} variant="list" tone="dark"
                                    isFavorited={favIds.includes(m._id ?? m.id ?? '')} />
                            ))}
                        </div>
                    )
                )}

                {/* Grid view */}
                {view === 'grid' && (
                    isLoading ? (
                        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                            {[...Array(12)].map((_, i) => <SkeletonCard key={i} />)}
                        </div>
                    ) : machines.length === 0 ? (
                        <NoResults actionLabel={t('browse.clearAllFilters')} onClear={clearEverything} />
                    ) : (
                        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                            {machines.map(m => (
                                <EquipmentCard key={m._id ?? m.id} machine={m} variant="grid" tone="dark"
                                    isFavorited={favIds.includes(m._id ?? m.id ?? '')} />
                            ))}
                        </div>
                    )
                )}

                {/* Load more hint */}
                {!isLoading && machines.length > 0 && total > machines.length && (
                    <div className="mt-8 text-center">
                        <p className={cn('text-sm text-white/75 mb-2', ON_PHOTO_TEXT)}>{t('browse.showing', { shown: String(machines.length), total: String(total) })}</p>
                        <Button variant="outline" className={CONTROL}>
                            {t('browse.loadMore')} <ChevronDown className="h-4 w-4 ml-1" />
                        </Button>
                    </div>
                )}
            </div>

            {/* ── Mobile filter drawer ──────────────────────────────────── */}
            {showMobileFilters && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div className="absolute inset-0 bg-black/50" onClick={() => setShowMobileFilters(false)} />
                    <div className="absolute inset-y-0 left-0 w-80 max-w-[85vw] bg-farm-deep border-r border-white/10 shadow-2xl overflow-y-auto">
                        <div className="sticky top-0 z-10 bg-farm-deep border-b border-white/10 px-5 py-4 flex items-center justify-between">
                            <h3 className="font-display font-semibold text-white">{t('browse.filters')}</h3>
                            <button type="button" aria-label="Close filters" onClick={() => setShowMobileFilters(false)} className="p-2 rounded-lg text-white hover:bg-white/10">
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="p-5">
                            <FilterSidebar
                                category={category} setCategory={setCategory}
                                minPrice={minPrice} setMinPrice={setMinPrice}
                                maxPrice={maxPrice} setMaxPrice={setMaxPrice}
                                minRating={minRating} setMinRating={setMinRating}
                                radius={radius} setRadius={setRadius}
                                onClear={clearFilters} activeCount={activeFilterCount}
                            />
                        </div>
                        <div className="sticky bottom-0 bg-farm-deep border-t border-white/10 p-4">
                            <Button className="w-full bg-farm-leaf text-farm-night font-bold hover:bg-farm-sprout" onClick={() => setShowMobileFilters(false)}>
                                {t('browse.showResults')}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function BrowsePage() {
    const { t } = useLanguage();
    return (
        // The photo fills the page behind everything and stays put while the results scroll over it;
        // clip-path keeps it inside the page. The bottom padding leaves room for the footer's photo to dissolve in.
        <div className="on-dark relative isolate min-h-screen bg-farm-night pt-16 [clip-path:inset(0)]">
            <PhotoBackdrop src={BACKDROPS.browse} position="40% 50%" phonePosition="38% 50%" scrim="even" fixed eager />

            <div className="container mx-auto px-4 lg:px-8 pt-8 lg:pt-10 max-w-screen-xl">
                <h1 className={cn('font-display text-3xl lg:text-4xl font-bold tracking-tight text-white', ON_PHOTO_TEXT)}>{t('browse.title')}</h1>
                <p className={cn('mt-1 text-sm sm:text-base text-white/90', ON_PHOTO_TEXT)}>{t('browse.subtitle')}</p>
            </div>

            <div className="container mx-auto px-4 lg:px-8 pt-6 pb-20 lg:pb-28 max-w-screen-xl">
                <Suspense fallback={
                    <div className="flex items-center justify-center py-32">
                        <Loader2 className="h-10 w-10 animate-spin text-farm-leaf" />
                    </div>
                }>
                    <BrowseContent />
                </Suspense>
            </div>
        </div>
    );
}
