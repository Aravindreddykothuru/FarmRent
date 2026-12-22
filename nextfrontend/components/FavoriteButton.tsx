'use client';

import { useState } from 'react';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { nodeApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
    equipmentId: string;
    initialFavorited?: boolean;
    size?: 'sm' | 'md';
    className?: string;
    onToggle?: (newState: boolean) => void;
}

export default function FavoriteButton({ equipmentId, initialFavorited = false, size = 'md', className, onToggle }: Props) {
    const { isAuthenticated } = useAuth();
    const { t } = useLanguage();
    const router = useRouter();
    const [favorited, setFavorited] = useState(initialFavorited);
    const [loading, setLoading] = useState(false);

    const toggle = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isAuthenticated) { router.push('/login'); return; }
        if (loading) return;
        setLoading(true);
        const next = !favorited;
        setFavorited(next);
        try {
            if (next) {
                await nodeApi.post(`/favorites/${equipmentId}`, {});
                toast.success(t('equipment.addedWishlist'));
            } else {
                await nodeApi.delete(`/favorites/${equipmentId}`);
                toast.success(t('equipment.removedWishlist'));
            }
            onToggle?.(next);
        } catch {
            setFavorited(!next);
            toast.error(t('equipment.wishlistError'));
        } finally {
            setLoading(false);
        }
    };

    const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';
    const btnSize  = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';

    return (
        <button
            type="button"
            aria-label={favorited ? t('equipment.removeFromWishlist') : t('equipment.addToWishlist')}
            aria-pressed={favorited}
            onClick={toggle}
            disabled={loading}
            className={cn(
                'flex items-center justify-center rounded-full bg-paper-card/95 shadow-[0_1px_3px_rgba(31,27,22,0.16)] transition-colors duration-150',
                favorited ? 'text-[#9b3b2a]' : 'text-ink-2 hover:text-ink',
                btnSize,
                className
            )}
        >
            <Heart className={cn(iconSize, favorited && 'fill-current')} strokeWidth={1.5} />
        </button>
    );
}
