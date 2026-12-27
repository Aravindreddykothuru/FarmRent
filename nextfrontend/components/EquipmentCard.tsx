'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Star, MapPin, IndianRupee, Clock, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
    /** `dark`: a see-through dark card for pages with a photo behind them (/browse). */
    tone?: 'light' | 'dark';
    className?: string;
    onFavoriteToggle?: (newState: boolean) => void;
}

export default function EquipmentCard({ machine, isFavorited = false, variant = 'grid', tone = 'light', className, onFavoriteToggle }: Props) {
    const { t } = useLanguage();
    const dark = tone === 'dark';
    const id      = machine._id ?? machine.id ?? '';
    const price   = machine.pricing?.baseRatePerDay ?? machine.price ?? 0;
    const rating  = machine.avg_rating ?? machine.ratings?.average ?? 0;
    const reviews = machine.review_count ?? machine.ratings?.count ?? 0;
    const image   = machine.images?.filter(Boolean)[0] ?? FALLBACK;
    const loc     = machine.location;
    const locStr  = [loc?.village || loc?.town, loc?.district].filter(Boolean).join(', ') || loc?.state || '—';
    const typeStr = machine.type?.replace(/-/g, ' ') ?? '';
    const available = !machine.status || machine.status === 'available';

    const [imgSrc, setImgSrc] = useState(image);
    useEffect(() => {
        setImgSrc(image);
    }, [image]);

    if (variant === 'list') {
        return (
            <Link href={`/equipment/${id}`} className={cn('block group', className)}>
                <div className={cn('flex gap-4 p-4', dark
                    ? 'rounded-xl border border-white/15 bg-farm-night/70 transition-colors hover:border-farm-leaf/50'
                    : 'bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-green-200 transition-all duration-200')}>
                    <div className={cn('relative h-28 w-40 flex-shrink-0 rounded-xl overflow-hidden', dark ? 'bg-farm-deep' : 'bg-gray-100')}>
                        <Image src={imgSrc} alt={machine.name} fill className={cn('object-cover', !dark && 'group-hover:scale-105 transition-transform duration-300')}
                            onError={() => setImgSrc(FALLBACK)} />
                        <FavoriteButton equipmentId={id} initialFavorited={isFavorited} size="sm" className="absolute top-2 right-2" onToggle={onFavoriteToggle} />
                        {!available && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                                <span className="text-white text-xs font-bold bg-black/60 px-2 py-1 rounded-full">{t('equipment.unavailable')}</span>
                            </div>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-1">
                            <div>
                                <p className={cn('font-bold leading-tight line-clamp-1', dark ? 'text-white' : 'text-gray-900')}>{machine.name}</p>
                                <Badge variant="secondary" className={cn('text-[10px] capitalize mt-1 border-0', dark ? 'bg-farm-leaf/15 text-farm-leaf' : 'bg-green-50 text-green-700')}>{typeStr}</Badge>
                            </div>
                            <div className="text-right flex-shrink-0">
                                <div className={cn('flex items-center gap-0.5 font-extrabold', dark ? 'text-farm-leaf' : 'text-green-700')}>
                                    <IndianRupee className="h-3.5 w-3.5" />
                                    <span className="text-lg">{price.toLocaleString('en-IN')}</span>
                                </div>
                                <span className={cn('text-[11px]', dark ? 'text-white/60' : 'text-gray-400')}>{t('equipment.perDay')}</span>
                            </div>
                        </div>
                        <div className={cn('flex items-center gap-3 text-xs mt-2', dark ? 'text-white/70' : 'text-gray-500')}>
                            {rating > 0 && (
                                <span className="flex items-center gap-0.5">
                                    <Star className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                                    <span className={cn('font-semibold', dark ? 'text-white' : 'text-gray-700')}>{rating.toFixed(1)}</span>
                                    <span className={dark ? 'text-white/60' : 'text-gray-400'}>({reviews})</span>
                                </span>
                            )}
                            <span className="flex items-center gap-0.5">
                                <MapPin className={cn('h-3 w-3', dark ? 'text-farm-leaf' : 'text-green-600')} /> {locStr}
                            </span>
                            {machine.distance_km != null && (
                                <span className={cn('flex items-center gap-0.5 font-semibold', dark ? 'text-farm-leaf' : 'text-indigo-600')}>
                                    <Zap className="h-3 w-3" />
                                    {machine.distance_km < 1 ? t('equipment.lessThan1km') : t('equipment.kmAway', { km: machine.distance_km.toFixed(1) })}
                                </span>
                            )}
                        </div>
                        {machine.features && machine.features.length > 0 && (
                            <div className="flex gap-1 mt-2 flex-wrap">
                                {machine.features.slice(0, 2).map((f, i) => (
                                    <span key={i} className={cn('text-[10px] px-2 py-0.5 rounded-full', dark ? 'bg-white/10 text-white/80' : 'bg-gray-100 text-gray-600')}>{f}</span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </Link>
        );
    }

    // Grid / Featured variant
    return (
        <Link href={`/equipment/${id}`} className={cn('block group', className)}>
            <div className={cn(
                'overflow-hidden cursor-pointer',
                dark ? 'rounded-xl border border-white/15 bg-farm-night/70 transition-colors hover:border-farm-leaf/50'
                    : 'stitch-card transition-all duration-300',
                variant === 'featured' && !dark && 'rounded-3xl border-primary-container/30'
            )}>
                {/* Image */}
                <div className={cn('relative overflow-hidden', dark ? 'bg-farm-deep' : 'bg-surface-container', variant === 'featured' ? 'h-52' : 'h-44')}>
                    <Image src={imgSrc} alt={machine.name} fill
                        className={cn('object-cover', !dark && 'group-hover:scale-105 transition-transform duration-500')}
                        onError={() => setImgSrc(FALLBACK)} />

                    {/* Overlay gradient */}
                    {!dark && <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />}

                    {/* Top badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-start justify-between">
                        <Badge className={cn('border-0 text-[10px] font-semibold capitalize shadow-sm', dark ? 'bg-farm-night/75 text-white' : 'bg-white/95 text-gray-700')}>{typeStr || t('equipment.generic')}</Badge>
                        <FavoriteButton equipmentId={id} initialFavorited={isFavorited} size="sm" onToggle={onFavoriteToggle} />
                    </div>

                    {/* Distance badge */}
                    {machine.distance_km != null && (
                        <div className="absolute bottom-3 left-3">
                            <span className={cn('flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md', dark ? 'bg-farm-leaf text-farm-night' : 'bg-indigo-600 text-white')}>
                                <Zap className="h-2.5 w-2.5" />
                                {machine.distance_km < 1 ? t('equipment.lessThan1kmAway') : t('equipment.kmAway', { km: machine.distance_km.toFixed(1) })}
                            </span>
                        </div>
                    )}

                    {/* Unavailable overlay */}
                    {!available && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <span className="text-white text-xs font-bold bg-black/60 px-3 py-1.5 rounded-full">{t('equipment.unavailable')}</span>
                        </div>
                    )}
                </div>

                {/* Content */}
                <div className="p-4">
                    {/* Rating */}
                    {rating > 0 ? (
                        <div className="flex items-center gap-1 mb-1.5">
                            <Star className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                            <span className={cn('text-xs font-bold', dark ? 'text-white' : 'text-gray-800')}>{rating.toFixed(1)}</span>
                            <span className={cn('text-[11px]', dark ? 'text-white/60' : 'text-gray-400')}>({reviews})</span>
                        </div>
                    ) : (
                        <div className="mb-1.5">
                            <span className={cn('text-[10px] font-semibold px-2 py-0.5 rounded-full', dark ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-indigo-600 bg-indigo-50')}>{t('equipment.newListing')}</span>
                        </div>
                    )}

                    <p className={cn('font-bold text-sm leading-tight line-clamp-2 mb-1', dark ? 'text-white' : 'text-gray-900')}>{machine.name}</p>

                    <div className={cn('flex items-center gap-1 text-[11px] mb-3', dark ? 'text-white/70' : 'text-gray-500')}>
                        <MapPin className={cn('h-3 w-3 flex-shrink-0', dark ? 'text-farm-leaf' : 'text-green-600')} />
                        <span className="truncate">{locStr}</span>
                    </div>

                    <div className="flex items-center justify-between">
                        <div className={cn('flex items-baseline gap-0.5', dark ? 'text-farm-leaf' : 'text-green-700')}>
                            <IndianRupee className="h-3.5 w-3.5 font-bold" />
                            <span className="text-lg font-extrabold">{price.toLocaleString('en-IN')}</span>
                            <span className={cn('text-[11px] font-normal ml-0.5', dark ? 'text-white/60' : 'text-gray-400')}>{t('equipment.perDay')}</span>
                        </div>
                        {machine.pricing?.baseRatePerHour && (
                            <span className={cn('text-[10px] flex items-center gap-0.5', dark ? 'text-white/60' : 'text-gray-400')}>
                                <Clock className="h-2.5 w-2.5" />
                                ₹{machine.pricing.baseRatePerHour.toLocaleString('en-IN')}/hr
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </Link>
    );
}
