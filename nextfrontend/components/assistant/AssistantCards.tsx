'use client';

import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Check, CircleAlert, CloudRain, Loader2, Star, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useLocaleFormat } from '@/hooks/useLocaleFormat';
import { CATEGORY_IDS } from '@/lib/categories';
import { MACHINE_PHOTOS } from '@/lib/photos';
import { cn } from '@/lib/utils';
import type { AssistantCard, BookingItem, CardStatus, MachineItem } from '@/lib/assistant';

const SURFACE = 'rounded-xl border border-white/10 bg-white/[0.04]';

const SKY_KEYS: Record<string, string> = {
    'clear sky': 'clear',
    'partly cloudy': 'partly',
    fog: 'fog',
    drizzle: 'drizzle',
    rain: 'rain',
    snow: 'snow',
    thunderstorm: 'storm',
    overcast: 'cloudy',
};

const STATUS_TONE: Record<string, string> = {
    pending: 'bg-amber-300/15 text-amber-200',
    confirmed: 'bg-farm-leaf/15 text-farm-leaf',
    in_progress: 'bg-farm-leaf/15 text-farm-leaf',
    return_pending: 'bg-farm-leaf/15 text-farm-leaf',
    completed: 'bg-white/10 text-white/70',
    cancelled: 'bg-red-400/15 text-red-200',
    rejected: 'bg-red-400/15 text-red-200',
};

// Hosts next/image may resize (next.config.ts); anything else is shown as is.
const OPTIMISED_HOST = /(^|\.)(supabase\.co|images\.unsplash\.com|lh3\.googleusercontent\.com|cloudfront\.net|amazonaws\.com)$/;
const canOptimise = (src: string) => {
    if (!/^https?:/i.test(src)) return true;
    try {
        return OPTIMISED_HOST.test(new URL(src).hostname);
    } catch {
        return false;
    }
};

function useFormat() {
    const { t } = useLanguage();
    const { formatCurrency, formatDate } = useLocaleFormat();
    const day = (iso: string) => formatDate(iso, { day: 'numeric', month: 'short' });
    const range = (a: string, b: string) => (a === b ? day(a) : `${day(a)} – ${day(b)}`);
    const category = (id: string) => {
        const key = CATEGORY_IDS.find((c) => c.id === id)?.labelKey;
        return key ? t(key) : id.replace(/-/g, ' ');
    };
    return { t, money: formatCurrency, formatDate, range, category };
}

function MachinePhoto({ item }: { item: MachineItem }) {
    const fallback: StaticImageData = MACHINE_PHOTOS[item.category] ?? MACHINE_PHOTOS.tractor;
    const [src, setSrc] = useState<string | StaticImageData>(item.image || fallback);
    return (
        <Image
            src={src}
            alt=""
            fill
            sizes="200px"
            className="object-cover"
            unoptimized={typeof src === 'string' && !canOptimise(src)}
            onError={() => setSrc(fallback)}
        />
    );
}

function EquipmentCard({ items, onNavigate }: { items: MachineItem[]; onNavigate: () => void }) {
    const { t, money, category } = useFormat();
    return (
        <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:thin]">
            {items.map((m) => (
                <li key={m.id} className="w-[200px] shrink-0 snap-start">
                    <Link
                        href={`/equipment/${m.id}`}
                        onClick={onNavigate}
                        className={cn(SURFACE, 'block overflow-hidden transition-colors hover:border-farm-leaf/40 hover:bg-white/[0.07]')}
                    >
                        <div className="relative h-24 bg-farm-night">
                            <MachinePhoto item={m} />
                        </div>
                        <div className="space-y-0.5 px-3 py-2.5">
                            <p className="truncate text-sm font-semibold text-white">{m.name}</p>
                            <p className="text-sm text-farm-leaf">
                                <span className="font-semibold tabular-nums">{money(m.dailyRate)}</span>
                                <span className="text-white/60">{t('assistant.perDay')}</span>
                            </p>
                            <p className="flex items-center gap-1.5 truncate text-xs text-white/60">
                                {m.rating ? (
                                    <span className="inline-flex shrink-0 items-center gap-0.5 text-white/75">
                                        <Star className="h-3 w-3 fill-current" aria-hidden />
                                        {m.rating.toFixed(1)}
                                    </span>
                                ) : null}
                                <span className="truncate">{m.place || category(m.category)}</span>
                            </p>
                        </div>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function QuoteCard({ card, onNavigate }: { card: Extract<AssistantCard, { type: 'quote' }>; onNavigate: () => void }) {
    const { t, money, range } = useFormat();
    return (
        <div className={cn(SURFACE, 'p-3.5')}>
            {card.machine ? <p className="font-semibold text-white">{card.machine}</p> : null}
            <p className="text-sm text-white/70">
                {range(card.startDate, card.endDate)} · {t('assistant.days', { count: card.days })}
            </p>
            <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                    <p className="text-xs text-white/60">{t('assistant.total')}</p>
                    <p className="text-xl font-semibold tabular-nums text-white">{money(card.total)}</p>
                    {card.deposit ? (
                        <p className="text-xs text-white/60">
                            {t('assistant.deposit')}: <span className="tabular-nums">{money(card.deposit)}</span>
                        </p>
                    ) : null}
                </div>
                {card.available ? (
                    <Link
                        href={`/book/${card.equipmentId}`}
                        onClick={onNavigate}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-farm-leaf px-3.5 text-sm font-semibold text-farm-night transition-colors hover:bg-farm-sprout"
                    >
                        {t('assistant.book')}
                        <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                ) : null}
            </div>
            <p className={cn('mt-3 flex items-center gap-1.5 text-sm', card.available ? 'text-farm-leaf' : 'text-red-200')}>
                {card.available ? <Check className="h-4 w-4" aria-hidden /> : <CircleAlert className="h-4 w-4" aria-hidden />}
                {t(card.available ? 'assistant.available' : 'assistant.unavailable')}
            </p>
        </div>
    );
}

function BookingRow({ b, onNavigate }: { b: BookingItem; onNavigate: () => void }) {
    const { t, money, range } = useFormat();
    return (
        <li>
            <Link
                href={`/bookings/${b.id}`}
                onClick={onNavigate}
                className="flex items-start justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-white/[0.05]"
            >
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{b.machine}</p>
                    <p className="text-xs text-white/60">{range(b.startDate, b.endDate)}</p>
                    {b.renter ? (
                        <p className="truncate text-xs text-white/60">
                            {t('assistant.renter')}: {b.renter}
                        </p>
                    ) : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                    {b.total != null ? <span className="text-sm font-semibold tabular-nums text-white">{money(b.total)}</span> : null}
                    <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', STATUS_TONE[b.status] ?? 'bg-white/10 text-white/70')}>
                        {t(`assistant.status.${b.status}`)}
                    </span>
                </div>
            </Link>
        </li>
    );
}

function WeatherCard({ card }: { card: Extract<AssistantCard, { type: 'weather' }> }) {
    const { t, formatDate } = useFormat();
    const sky = (s: string) => t(`assistant.sky.${SKY_KEYS[s] ?? 'cloudy'}`);
    return (
        <div className={cn(SURFACE, 'p-3.5')}>
            <p className="truncate text-xs text-white/60">{card.place}</p>
            <div className="mt-1 flex items-baseline gap-3">
                {card.temp != null ? <span className="text-3xl font-semibold tabular-nums text-white">{Math.round(card.temp)}°</span> : null}
                <span className="text-sm text-white/85">{sky(card.sky)}</span>
            </div>
            <p className="mt-1 text-xs text-white/60">
                {card.humidity != null ? `${t('assistant.humidity')} ${Math.round(card.humidity)}%` : null}
                {card.humidity != null && card.wind != null ? ' · ' : null}
                {card.wind != null ? `${t('assistant.wind')} ${Math.round(card.wind)} km/h` : null}
            </p>
            {card.days.length ? (
                <ol className="mt-3 grid grid-cols-5 gap-1 border-t border-white/10 pt-3 text-center">
                    {card.days.map((d) => (
                        <li key={d.date} className="min-w-0">
                            <p className="truncate text-xs text-white/60">{formatDate(d.date, { weekday: 'short' })}</p>
                            <p className="text-sm font-semibold tabular-nums text-white">{Math.round(d.max)}°</p>
                            <p className="text-xs tabular-nums text-white/50">{Math.round(d.min)}°</p>
                            <p
                                className={cn(
                                    'mt-0.5 flex items-center justify-center gap-0.5 whitespace-nowrap text-xs tabular-nums',
                                    Math.round(d.rain) > 0 ? 'text-sky-200' : 'text-white/40',
                                )}
                            >
                                <CloudRain className="h-3 w-3 shrink-0" aria-hidden />
                                {Math.round(d.rain)} mm
                            </p>
                        </li>
                    ))}
                </ol>
            ) : null}
        </div>
    );
}

function ConfirmCard({
    card,
    status,
    onAnswer,
}: {
    card: Extract<AssistantCard, { type: 'confirm' }>;
    status?: CardStatus;
    onAnswer: (approve: boolean) => void;
}) {
    const { t, money, range } = useFormat();
    const open = !status || status === 'confirming';
    const facts = [
        card.paymentMethod ? t(`assistant.payment.${card.paymentMethod}`) : null,
        card.deliveryMode ? t(`assistant.delivery.${card.deliveryMode}`) : null,
    ].filter(Boolean);

    return (
        <div className={cn('rounded-xl border p-3.5', open ? 'border-farm-leaf/40 bg-farm-leaf/[0.06]' : 'border-white/10 bg-white/[0.03]')}>
            <p className="text-sm font-semibold text-farm-leaf">{t(`assistant.confirm.${card.kind}`)}</p>
            <p className="mt-1.5 font-semibold text-white">{card.machine}</p>
            {card.place ? <p className="truncate text-xs text-white/60">{card.place}</p> : null}
            {card.renter ? (
                <p className="truncate text-xs text-white/60">
                    {t('assistant.renter')}: {card.renter}
                </p>
            ) : null}
            <p className="mt-1 text-sm text-white/75">
                {range(card.startDate, card.endDate)}
                {card.days ? ` · ${t('assistant.days', { count: card.days })}` : null}
            </p>
            {card.total != null ? (
                <p className="mt-2 text-sm text-white/75">
                    {t('assistant.total')} <span className="text-base font-semibold tabular-nums text-white">{money(card.total)}</span>
                    {card.deposit ? (
                        <span className="text-xs text-white/60">
                            {' '}
                            · {t('assistant.deposit')} {money(card.deposit)}
                        </span>
                    ) : null}
                </p>
            ) : null}
            {facts.length ? <p className="mt-1 text-xs text-white/60">{facts.join(' · ')}</p> : null}

            {open ? (
                <div className="mt-3.5 grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={() => onAnswer(false)}
                        disabled={status === 'confirming'}
                        className="h-11 rounded-lg border border-white/15 text-sm font-semibold text-white/85 transition-colors hover:bg-white/[0.06] disabled:opacity-50"
                    >
                        {t('assistant.confirm.no')}
                    </button>
                    <button
                        type="button"
                        onClick={() => onAnswer(true)}
                        disabled={status === 'confirming'}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-farm-leaf text-sm font-semibold text-farm-night transition-colors hover:bg-farm-sprout disabled:opacity-70"
                    >
                        {status === 'confirming' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                        {t('assistant.confirm.yes')}
                    </button>
                </div>
            ) : (
                <p
                    className={cn(
                        'mt-3 flex items-center gap-1.5 text-sm font-medium',
                        status === 'done' ? 'text-farm-leaf' : status === 'failed' ? 'text-red-200' : 'text-white/60',
                    )}
                >
                    {status === 'done' ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                    {t(`assistant.confirm.${status}`)}
                </p>
            )}
        </div>
    );
}

export function AssistantCards({
    cards,
    cardStatus,
    onConfirm,
    onNavigate,
}: {
    cards: AssistantCard[];
    cardStatus: Record<string, CardStatus>;
    onConfirm: (id: string, approve: boolean) => void;
    onNavigate: () => void;
}) {
    if (!cards.length) return null;
    return (
        <div className="mt-3 space-y-3">
            {cards.map((card, i) => {
                switch (card.type) {
                    case 'equipment':
                        return <EquipmentCard key={i} items={card.items} onNavigate={onNavigate} />;
                    case 'quote':
                        return <QuoteCard key={i} card={card} onNavigate={onNavigate} />;
                    case 'bookings':
                        return (
                            <ul key={i} className={cn(SURFACE, 'divide-y divide-white/10 overflow-hidden')}>
                                {card.items.map((b) => (
                                    <BookingRow key={b.id} b={b} onNavigate={onNavigate} />
                                ))}
                            </ul>
                        );
                    case 'weather':
                        return <WeatherCard key={i} card={card} />;
                    case 'confirm':
                        return (
                            <ConfirmCard
                                key={card.confirmId}
                                card={card}
                                status={cardStatus[card.confirmId]}
                                onAnswer={(approve) => onConfirm(card.confirmId, approve)}
                            />
                        );
                    default:
                        return null;
                }
            })}
        </div>
    );
}
