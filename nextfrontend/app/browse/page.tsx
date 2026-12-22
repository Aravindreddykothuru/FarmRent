'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import EquipmentCard, { type EquipmentCardData } from '@/components/EquipmentCard';
import EmptyState from '@/components/EmptyState';
import {
    Search, MapPin, SlidersHorizontal, LayoutGrid, List,
    Map, Loader2, Navigation, X, Star, ChevronDown,
    ArrowUpDown, Tractor,
} from 'lucide-react';
import { nodeApi } from '@/lib/api';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

const EquipmentMap = dynamic(() => import('@/components/EquipmentMap'), {
    ssr: false,
    loading: () => <div className="h-[560px] animate-pulse rounded-2xl bg-paper-raised" />,
});

export const CATEGORY_IDS = [
    { id: '',                  labelKey: 'browse.allEquipment' },
    { id: 'tractor',           labelKey: 'equipment.tractor' },
    { id: 'combine-harvester', labelKey: 'equipment.harvester' },
    { id: 'rotavator',         labelKey: 'equipment.rotavator' },
    { id: 'boom-sprayer',      labelKey: 'equipment.sprayer' },
    { id: 'seed-drill',        labelKey: 'equipment.seedDrill' },
    { id: 'power-tiller',      labelKey: 'equipment.tiller' },
    { id: 'thresher',          labelKey: 'equipment.thresher' },
    { id: 'water-pump',        labelKey: 'equipment.waterPump' },
    { id: 'reaper',            labelKey: 'equipment.reaper' },
    { id: 'cultivator',        labelKey: 'equipment.cultivator' },
    { id: 'disc-plough',       labelKey: 'equipment.plough' },
    { id: 'transport',         labelKey: 'equipment.transport' },
    { id: 'power-equipment',   labelKey: 'equipment.powerEquipment' },
    { id: 'livestock',         labelKey: 'equipment.livestock' },
    { id: 'storage',           labelKey: 'equipment.storage' },
];

// SORT_OPTIONS labels are set inside BrowseContent using t() to support i18n

const RADIUS_OPTIONS = [
    { value: '10',  label: '10 km' },
    { value: '25',  label: '25 km' },
    { value: '50',  label: '50 km' },
    { value: '100', label: '100 km' },
    { value: '200', label: '200 km' },
];

const PRICE_PRESETS = [
    { label: 'Under ₹1,000',    min: '',     max: '1000' },
    { label: '₹1,000–3,000',    min: '1000', max: '3000' },
    { label: '₹3,000–5,000',    min: '3000', max: '5000' },
    { label: 'Over ₹5,000',     min: '5000', max: '' },
];

function SkeletonCard() {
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
    const label = 'mb-3 text-sm text-ink-3';
    const chip = (active: boolean) => cn(
        'flex h-9 items-center justify-center gap-1 rounded-lg border px-3 text-sm transition-colors duration-150',
        active
            ? 'border-field bg-field-soft text-field'
            : 'border-ink/10 bg-paper-card text-ink-2 hover:border-ink/20 hover:text-ink'
    );
    return (
        <aside className="w-64 flex-shrink-0 space-y-6">
            <div className="flex h-8 items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-medium text-ink">
                    <SlidersHorizontal className="h-4 w-4 text-ink-3" strokeWidth={1.5} />
                    {t('browse.filters')}
                    {activeCount > 0 && <span className="font-mono text-sm text-ink-3 tabular-nums">{activeCount}</span>}
                </h3>
                {activeCount > 0 && (
                    <button type="button" onClick={onClear} className="text-sm text-ink-2 underline decoration-ink/20 underline-offset-4 transition-colors duration-150 hover:text-ink">
                        {t('browse.clearAll')}
                    </button>
                )}
            </div>

            <div>
                <p className={label}>{t('browse.category')}</p>
                <div className="space-y-0.5">
                    {CATEGORY_IDS.map(cat => (
                        <button key={cat.id} type="button"
                            onClick={() => setCategory(cat.id)}
                            aria-pressed={category === cat.id}
                            className={cn(
                                'flex h-9 w-full items-center rounded-lg px-3 text-left text-sm transition-colors duration-150',
                                category === cat.id
                                    ? 'bg-paper-raised font-medium text-ink'
                                    : 'text-ink-2 hover:bg-paper-raised hover:text-ink'
                            )}>
                            {t(cat.labelKey)}
                        </button>
                    ))}
                </div>
            </div>

            <div className="border-t border-ink/[0.08] pt-6">
                <p className={label}>{t('browse.pricePerDay')}</p>
                <div className="mb-3 flex gap-2">
                    <Input type="number" inputMode="numeric" placeholder="Min" aria-label="Minimum price per day" value={minPrice} onChange={e => setMinPrice(e.target.value)}
                        className="h-10 rounded-lg border-ink/10 bg-paper-card font-mono text-sm tabular-nums" />
                    <Input type="number" inputMode="numeric" placeholder="Max" aria-label="Maximum price per day" value={maxPrice} onChange={e => setMaxPrice(e.target.value)}
                        className="h-10 rounded-lg border-ink/10 bg-paper-card font-mono text-sm tabular-nums" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    {PRICE_PRESETS.map(p => (
                        <button key={p.label} type="button"
                            onClick={() => { setMinPrice(p.min); setMaxPrice(p.max); }}
                            aria-pressed={minPrice === p.min && maxPrice === p.max}
                            className={chip(minPrice === p.min && maxPrice === p.max)}>
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="border-t border-ink/[0.08] pt-6">
                <p className={label}>{t('browse.minRating')}</p>
                <div className="grid grid-cols-4 gap-2">
                    {['', '3', '4', '4.5'].map(r => (
                        <button key={r} type="button"
                            onClick={() => setMinRating(r)}
                            aria-pressed={minRating === r}
                            className={cn(chip(minRating === r), 'px-0')}>
                            {r ? <><Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} /><span className="font-mono tabular-nums">{r}</span></> : t('browse.any')}
                        </button>
                    ))}
                </div>
            </div>

            <div className="border-t border-ink/[0.08] pt-6">
                <p className={label}>{t('browse.searchRadius')}</p>
                <div className="grid grid-cols-3 gap-2">
                    {RADIUS_OPTIONS.map(r => (
                        <button key={r.value} type="button"
                            onClick={() => setRadius(r.value)}
                            aria-pressed={radius === r.value}
                            className={cn(chip(radius === r.value), 'px-0 font-mono tabular-nums')}>
                            {r.label}
                        </button>
                    ))}
                </div>
            </div>
        </aside>
    );
}

function FilterChip({ label, onRemove, removeLabel, mono }: { label: string; onRemove: () => void; removeLabel: string; mono?: boolean }) {
    return (
        <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-ink/10 bg-paper-card pl-3 pr-1 text-sm text-ink-2">
            <span className={cn(mono && 'font-mono tabular-nums')}>{label}</span>
            <button type="button" aria-label={removeLabel} onClick={onRemove}
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-paper-raised hover:text-ink">
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
        </span>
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

    return (
        <div className="flex gap-6">
            {/* ── Desktop sidebar ───────────────────────────────────────── */}
            <div className="hidden lg:block">
                <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl border border-ink/[0.08] bg-paper-card p-5">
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
                        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" strokeWidth={1.5} />
                        <Input placeholder={t('browse.locationPlaceholder')}
                            value={locValue}
                            onChange={e => { if (geoState.status === 'resolved') resetLocation(); setManualLoc(e.target.value); }}
                            className="h-11 rounded-[10px] border-ink/10 bg-paper-card pl-9 pr-11 text-base text-ink placeholder:text-ink-3 focus-visible:ring-field" />
                        <button type="button" onClick={() => geoState.status === 'resolved' ? resetLocation() : requestLocation()}
                            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-paper-raised"
                            title={geoState.status === 'resolved' ? 'Clear location' : 'Detect location'}>
                            {geoState.status === 'requesting'
                                ? <Loader2 className="h-4 w-4 animate-spin text-ink-2" strokeWidth={1.5} />
                                : <Navigation className={cn('h-4 w-4', geoState.status === 'resolved' ? 'text-field' : 'text-ink-3')} strokeWidth={1.5} />}
                        </button>
                    </div>
                    <div className="relative flex-[1.5]">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" strokeWidth={1.5} />
                        <Input placeholder={t('browse.searchPlaceholder')}
                            value={search} onChange={e => setSearch(e.target.value)}
                            className="h-11 rounded-[10px] border-ink/10 bg-paper-card pl-9 pr-11 text-base text-ink placeholder:text-ink-3 focus-visible:ring-field" />
                        {search && (
                            <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-paper-raised">
                                <X className="h-4 w-4 text-ink-3" strokeWidth={1.5} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Toolbar */}
                <div className="mb-5 flex flex-wrap items-center gap-3">
                    <div className="flex flex-1 items-center gap-2 text-sm text-ink-2" aria-live="polite">
                        {isLoading ? (
                            <><Loader2 className="h-4 w-4 animate-spin text-ink-3" strokeWidth={1.5} /> {t('browse.searching')}</>
                        ) : (
                            <span className="text-base font-medium text-ink">
                                {geoState.status === 'resolved'
                                    ? t('browse.resultsNear', { count: String(total), location: locValue })
                                    : t('browse.results', { count: String(total) })}
                            </span>
                        )}
                    </div>

                    {/* Mobile filter toggle */}
                    <Button variant="outline" className="h-10 gap-2 lg:hidden" onClick={() => setShowMobileFilters(true)}>
                        <SlidersHorizontal className="h-4 w-4 text-ink-3" strokeWidth={1.5} />
                        {t('browse.filters')} {activeFilterCount > 0 && <span className="font-mono text-ink-3 tabular-nums">{activeFilterCount}</span>}
                    </Button>

                    {/* Sort */}
                    <Select value={sort} onValueChange={setSort}>
                        <SelectTrigger className="h-10 w-48 rounded-lg border-ink/10 bg-paper-card text-sm text-ink">
                            <ArrowUpDown className="mr-2 h-4 w-4 text-ink-3" strokeWidth={1.5} />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {SORT_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                        </SelectContent>
                    </Select>

                    {/* View toggle */}
                    <div className="flex gap-0.5 rounded-lg border border-ink/10 bg-paper-card p-0.5" role="group" aria-label="View">
                        {([{ v: 'grid' as const, Icon: LayoutGrid, label: t('browse.gridView') }, { v: 'list' as const, Icon: List, label: t('browse.listView') }, { v: 'map' as const, Icon: Map, label: t('browse.mapView') }]).map(({ v, Icon, label }) => (
                            <button key={v} type="button" aria-label={label} aria-pressed={view === v} onClick={() => setView(v)}
                                className={cn('flex h-8 w-9 items-center justify-center rounded-md transition-colors duration-150', view === v ? 'bg-paper-raised text-ink' : 'text-ink-3 hover:text-ink')}>
                                <Icon className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                        ))}
                    </div>
                </div>

                {/* Active filters */}
                {activeFilterCount > 0 && (
                    <div className="mb-5 flex flex-wrap gap-2">
                        {category && (
                            <FilterChip label={(() => { const cat = CATEGORY_IDS.find(c => c.id === category); return cat ? t(cat.labelKey) : ''; })()}
                                removeLabel="Remove category filter" onRemove={() => setCategory('')} />
                        )}
                        {(minPrice || maxPrice) && (
                            <FilterChip mono label={`₹${minPrice || '0'}–${maxPrice ? `₹${maxPrice}` : '∞'}/day`}
                                removeLabel="Remove price filter" onRemove={() => { setMinPrice(''); setMaxPrice(''); }} />
                        )}
                        {minRating && (
                            <FilterChip label={`${minRating}+ stars`} removeLabel="Remove rating filter" onRemove={() => setMinRating('')} />
                        )}
                        {radius !== '50' && (
                            <FilterChip mono label={`Within ${radius} km`} removeLabel="Remove radius filter" onRemove={() => setRadius('50')} />
                        )}
                    </div>
                )}

                {/* Map view */}
                {view === 'map' && (
                    <div className="relative rounded-2xl overflow-hidden">
                        {isLoading && <div className="absolute inset-0 z-10 flex items-center justify-center bg-paper/60"><Loader2 className="h-6 w-6 animate-spin text-ink-2" strokeWidth={1.5} /></div>}
                        <EquipmentMap machines={machines as any} />
                    </div>
                )}

                {/* List view */}
                {view === 'list' && !isLoading && (
                    machines.length === 0 ? (
                        <EmptyState icon={Tractor} title={t('browse.noEquipment')} description={t('browse.tryFilters')}
                            action={{ label: t('browse.clearFilters'), onClick: () => { clearFilters(); setSearch(''); } }} />
                    ) : (
                        <div className="space-y-3">
                            {machines.map(m => (
                                <EquipmentCard key={m._id ?? m.id} machine={m} variant="list"
                                    isFavorited={favIds.includes(m._id ?? m.id ?? '')} />
                            ))}
                        </div>
                    )
                )}

                {/* Grid view */}
                {view === 'grid' && (
                    isLoading ? (
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                            {[...Array(12)].map((_, i) => <SkeletonCard key={i} />)}
                        </div>
                    ) : machines.length === 0 ? (
                        <EmptyState icon={Tractor} title={t('browse.noEquipment')}
                            description={t('browse.tryFilters')}
                            action={{ label: t('browse.clearAllFilters'), onClick: () => { clearFilters(); setSearch(''); } }} />
                    ) : (
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                            {machines.map(m => (
                                <EquipmentCard key={m._id ?? m.id} machine={m} variant="grid"
                                    isFavorited={favIds.includes(m._id ?? m.id ?? '')} />
                            ))}
                        </div>
                    )
                )}

                {/* Load more hint */}
                {!isLoading && machines.length > 0 && total > machines.length && (
                    <div className="mt-8 text-center">
                        <p className="mb-3 text-sm text-ink-3">{t('browse.showing', { shown: String(machines.length), total: String(total) })}</p>
                        <Button variant="outline" className="h-11 px-5">
                            {t('browse.loadMore')} <ChevronDown className="ml-2 h-4 w-4" strokeWidth={1.5} />
                        </Button>
                    </div>
                )}
            </div>

            {/* ── Mobile filter drawer ──────────────────────────────────── */}
            {showMobileFilters && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div className="animate-fade-in absolute inset-0 bg-ink/40" onClick={() => setShowMobileFilters(false)} />
                    <div className="absolute inset-y-0 left-0 w-[min(320px,88vw)] overflow-y-auto bg-paper-card shadow-[0_0_40px_rgba(31,27,22,0.2)]">
                        <div className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-ink/[0.08] bg-paper-card px-5">
                            <h3 className="text-base font-medium text-ink">{t('browse.filters')}</h3>
                            <button type="button" aria-label="Close filters" onClick={() => setShowMobileFilters(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-paper-raised">
                                <X className="h-5 w-5" strokeWidth={1.5} />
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
                        <div className="sticky bottom-0 border-t border-ink/[0.08] bg-paper-card p-4">
                            <Button className="h-11 w-full" onClick={() => setShowMobileFilters(false)}>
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
        <div className="min-h-screen bg-paper text-ink">
            <div className="border-b border-ink/[0.08]">
                <div className="container mx-auto max-w-screen-xl px-4 py-8 lg:px-8">
                    <h1 className="text-3xl font-medium leading-tight text-ink">{t('browse.title')}</h1>
                    <p className="mt-2 text-base text-ink-2">{t('browse.subtitle')}</p>
                </div>
            </div>

            <div className="container mx-auto max-w-screen-xl px-4 py-6 lg:px-8">
                <Suspense fallback={
                    <div className="flex items-center justify-center py-32">
                        <Loader2 className="h-6 w-6 animate-spin text-ink-2" strokeWidth={1.5} />
                    </div>
                }>
                    <BrowseContent />
                </Suspense>
            </div>
        </div>
    );
}
