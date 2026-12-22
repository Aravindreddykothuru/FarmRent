'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Star } from 'lucide-react';
import FavoriteButton from '@/components/FavoriteButton';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/LanguageContext';

const FALLBACK = 'https://images.unsplash.com/photo-1560493676-04071c5f467b?w=600&q=70';

export interface EquipmentCardData {
    id?: string;
    _id?: string;
    name: string;
    type?: string;
    status?: string;
    images?: string[];
    pricing?: { baseRatePerDay?: number; baseRatePerHour?: number };
    price?: number;
    location?: { village?: string; district?: string; state?: string; town?: string };
    avg_rating?: number;
    ratings?: { average?: number; count?: number };
    review_count?: number;
    distance_km?: number | null;
    features?: string[];
    operatorIncluded?: boolean;
}

interface Props {
    machine: EquipmentCardData;
    isFavorited?: boolean;
    variant?: 'grid' | 'list' | 'featured';
    className?: string;
    onFavoriteToggle?: (newState: boolean) => void;
}

function sentenceCase(s: string) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** The card's signature line, in mono: distance and the day rate, e.g. "12 km · ₹1,800/day". */
function RateLine({ km, price, perHour, perDay, className }: {
    km?: number | null; price: number; perHour?: number; perDay: string; className?: string;
}) {
    return (
        <p className={cn('font-mono text-sm tabular-nums text-ink', className)}>
            {km != null && <span className="text-ink-2">{km < 1 ? '<1' : km.toFixed(km < 10 ? 1 : 0)} km · </span>}
            ₹{price.toLocaleString('en-IN')}<span className="text-ink-3">{perDay}</span>
            {perHour ? <span className="text-ink-3"> · ₹{perHour.toLocaleString('en-IN')}/hr</span> : null}
        </p>
    );
}

function Rating({ rating, reviews, newLabel }: { rating: number; reviews: number; newLabel: string }) {
    if (rating <= 0) return <span className="flex-shrink-0 text-sm text-ink-3">{newLabel}</span>;
    return (
        <span className="flex flex-shrink-0 items-center gap-1 font-mono text-sm tabular-nums text-ink">
            <Star className="h-3.5 w-3.5 fill-current text-ink-2" strokeWidth={1.5} aria-hidden="true" />
            {rating.toFixed(1)}
            <span className="text-ink-3">({reviews})</span>
        </span>
    );
}

export default function EquipmentCard({ machine, isFavorited = false, variant = 'grid', className, onFavoriteToggle }: Props) {
    const { t } = useLanguage();
    const id      = machine._id ?? machine.id ?? '';
    const price   = machine.pricing?.baseRatePerDay ?? machine.price ?? 0;
    const perHour = machine.pricing?.baseRatePerHour;
    const rating  = machine.avg_rating ?? machine.ratings?.average ?? 0;
    const reviews = machine.review_count ?? machine.ratings?.count ?? 0;
    const image   = machine.images?.filter(Boolean)[0] ?? FALLBACK;
    const loc     = machine.location;
    const locStr  = [loc?.village || loc?.town, loc?.district].filter(Boolean).join(', ') || loc?.state || '—';
    const typeStr = sentenceCase(machine.type?.replace(/-/g, ' ') ?? '') || t('equipment.generic');
    const available = !machine.status || machine.status === 'available';

    const [imgSrc, setImgSrc] = useState(image);
    useEffect(() => {
        setImgSrc(image);
    }, [image]);

    const unavailableOverlay = !available && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink/40">
            <span className="rounded-md bg-paper-card px-2 py-1 text-sm text-ink">{t('equipment.unavailable')}</span>
        </div>
    );

    if (variant === 'list') {
        return (
            <Link href={`/equipment/${id}`} className={cn('group block rounded-2xl', className)}>
                <div className="flex gap-4 rounded-2xl border border-ink/[0.08] bg-paper-card p-3 transition-colors duration-150 group-hover:border-ink/20">
                    <div className="relative h-28 w-36 flex-shrink-0 overflow-hidden rounded-xl bg-paper-raised sm:w-44">
                        <Image src={imgSrc} alt={machine.name} fill sizes="176px" className="object-cover"
                            onError={() => setImgSrc(FALLBACK)} />
                        <FavoriteButton equipmentId={id} initialFavorited={isFavorited} size="sm" className="absolute right-2 top-2" onToggle={onFavoriteToggle} />
                        {unavailableOverlay}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col py-1">
                        <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-1 text-base font-medium text-ink">{machine.name}</p>
                            <Rating rating={rating} reviews={reviews} newLabel={t('equipment.newListing')} />
                        </div>
                        <p className="mt-1 truncate text-sm text-ink-3">{typeStr} · {locStr}</p>
                        {machine.features && machine.features.length > 0 && (
                            <p className="mt-1 truncate text-sm text-ink-2">{machine.features.slice(0, 3).join(' · ')}</p>
                        )}
                        <RateLine km={machine.distance_km} price={price} perHour={perHour} perDay={t('equipment.perDay')} className="mt-auto pt-2" />
                    </div>
                </div>
            </Link>
        );
    }

    // Grid / featured
    return (
        <Link href={`/equipment/${id}`} className={cn('group block rounded-2xl', className)}>
            <div className="stitch-card h-full overflow-hidden">
                <div className={cn('relative overflow-hidden bg-paper-raised', variant === 'featured' ? 'h-48' : 'h-44')}>
                    <Image src={imgSrc} alt={machine.name} fill sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                        className="object-cover"
                        onError={() => setImgSrc(FALLBACK)} />
                    <FavoriteButton equipmentId={id} initialFavorited={isFavorited} size="sm" className="absolute right-3 top-3" onToggle={onFavoriteToggle} />
                    {unavailableOverlay}
                </div>

                <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                        <p className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{machine.name}</p>
                        <Rating rating={rating} reviews={reviews} newLabel={t('equipment.newListing')} />
                    </div>
                    <p className="mt-1 truncate text-sm text-ink-3">{typeStr} · {locStr}</p>
                    <RateLine km={machine.distance_km} price={price} perHour={perHour} perDay={t('equipment.perDay')} className="mt-3" />
                </div>
            </div>
        </Link>
    );
}
