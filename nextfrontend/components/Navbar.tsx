'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    Menu, X, Heart, Tag, ChevronDown, LogOut, Settings, LayoutDashboard,
    PlusCircle, BookOpen, MessageSquare, Wallet, Bell, ArrowLeftRight,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import NotificationBell from '@/components/NotificationBell';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import Logo from '@/components/brand/Logo';
import { nodeApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useClickOutside } from '@/hooks/useClickOutside';

function useWishlistCount(isAuthenticated: boolean) {
    const [count, setCount] = useState(0);
    useEffect(() => {
        if (!isAuthenticated) { setCount(0); return; }
        nodeApi.get<any>('/favorites/ids').then(r => setCount((r?.ids ?? []).length)).catch(() => {});
    }, [isAuthenticated]);
    return count;
}

/** One row style for every menu link, so icons sit in one column and labels on one line. */
function MenuRow({ href, icon: Icon, label, onClick, active, trailing }: {
    href: string; icon: LucideIcon; label: string; onClick?: () => void; active?: boolean; trailing?: React.ReactNode;
}) {
    return (
        <Link
            href={href}
            role="menuitem"
            onClick={onClick}
            className={cn(
                'flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150',
                active ? 'bg-paper-raised text-ink' : 'text-ink-2 hover:bg-paper-raised hover:text-ink',
            )}
        >
            <Icon className="h-4 w-4 flex-shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            <span className="truncate">{label}</span>
            {trailing && <span className="ml-auto">{trailing}</span>}
        </Link>
    );
}

function Initial({ name, size = 'sm' }: { name?: string; size?: 'sm' | 'md' }) {
    return (
        <span className={cn(
            'flex flex-shrink-0 items-center justify-center rounded-full bg-paper-raised font-medium text-ink-2',
            size === 'sm' ? 'h-8 w-8 text-sm' : 'h-10 w-10 text-base',
        )}>
            {name?.[0]?.toUpperCase() || 'U'}
        </span>
    );
}

function ProfileDropdown({ user, onLogout }: { user: any; onLogout: () => void }) {
    const { t } = useLanguage();
    const pathname = usePathname();
    const router = useRouter();
    const { switchRole } = useAuth();
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    // Auto-close dropdown on route change
    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    // Robust outside-click and Escape key handler
    useClickOutside({
        refs: [containerRef],
        handler: () => setOpen(false),
        enabled: open,
    });

    const toggleRoleMode = async () => {
        const targetRole = user?.role === 'owner' ? 'farmer' : 'owner';
        try {
            await switchRole(targetRole);
            setOpen(false);
            toast.success(`Switched to ${targetRole === 'owner' ? 'owner' : 'renter'} mode`);
            router.push(targetRole === 'owner' ? '/dashboard/owner' : '/dashboard/farmer');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Failed to switch mode';
            toast.error(msg);
        }
    };

    const dashboardHref = user?.role === 'owner' ? '/dashboard/owner'
        : user?.role === 'admin' ? '/dashboard/admin'
        : '/dashboard/farmer';

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                suppressHydrationWarning
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                aria-haspopup="true"
                aria-label="User account menu"
                className="flex h-10 items-center gap-2 rounded-lg px-2 transition-colors duration-150 hover:bg-paper-raised"
            >
                <Initial name={user?.name} />
                <span className="hidden text-sm font-medium text-ink lg:block">{user?.name?.split(' ')[0]}</span>
                <ChevronDown className={cn('h-4 w-4 text-ink-3 transition-transform duration-150', open && 'rotate-180')} strokeWidth={1.5} />
            </button>

            {open && (
                <div
                    role="menu"
                    aria-orientation="vertical"
                    aria-label="Profile navigation menu"
                    className="animate-fade-in absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-ink/10 bg-paper-card p-2 shadow-[0_12px_32px_-12px_rgba(31,27,22,0.24)]"
                >
                    <div className="px-3 pb-3 pt-2">
                        <p className="text-sm font-medium text-ink">{user?.name}</p>
                        <p className="text-sm text-ink-3">{user?.role === 'owner' ? 'Owner' : user?.role === 'admin' ? 'Admin' : 'Renter'}</p>
                    </div>

                    <button
                        type="button"
                        role="menuitem"
                        onClick={toggleRoleMode}
                        className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-ink-2 transition-colors duration-150 hover:bg-paper-raised hover:text-ink"
                    >
                        <ArrowLeftRight className="h-4 w-4 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                        Switch to {user?.role === 'owner' ? 'renter' : 'owner'} mode
                    </button>

                    <div className="my-2 h-px bg-ink/[0.08]" />

                    <MenuRow href={dashboardHref} icon={LayoutDashboard} label={t('nav.dashboard')} />
                    <MenuRow href="/bookings" icon={BookOpen} label={t('nav.bookings')} />
                    <MenuRow href="/chats" icon={MessageSquare} label={t('nav.messages')} />
                    <MenuRow href="/wallet" icon={Wallet} label="FarmWallet" />
                    <MenuRow href="/notifications" icon={Bell} label="Notifications" />
                    <MenuRow href="/offers" icon={Tag} label={t('nav.offers')} />
                    {user?.role === 'owner' && <MenuRow href="/add-equipment" icon={PlusCircle} label={t('nav.addEquipment')} />}
                    <MenuRow href="/dashboard/profile" icon={Settings} label={t('nav.settings')} />

                    <div className="my-2 h-px bg-ink/[0.08]" />

                    <button
                        type="button"
                        role="menuitem"
                        suppressHydrationWarning
                        onClick={() => { setOpen(false); onLogout(); }}
                        className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-[#9b3b2a] transition-colors duration-150 hover:bg-[#f6e7e2]"
                    >
                        <LogOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> {t('nav.logout')}
                    </button>
                </div>
            )}
        </div>
    );
}

export default function Navbar() {
    const pathname = usePathname();
    const { user, logout, isAuthenticated } = useAuth();
    const { t } = useLanguage();
    const [mobileOpen, setMobileOpen] = useState(false);
    const wishlistCount = useWishlistCount(isAuthenticated);

    const handleLogout = async () => {
        await logout();
        setMobileOpen(false);
        // A full page load, not router.push: the client router may replay a /login prefetch made while signed in
        // (which the proxy answered with a redirect back to the dashboard), and a reload also drops the previous
        // user's cached pages and in-memory data — important on shared phones.
        window.location.assign('/login');
    };

    const isActive = (href: string) => pathname.startsWith(href);

    const mainLinks = [
        { href: '/browse',       label: t('nav.browse') },
        { href: '/how-it-works', label: t('nav.howItWorks') },
    ];

    const dashboardHref = user?.role === 'owner' ? '/dashboard/owner'
        : user?.role === 'admin' ? '/dashboard/admin'
        : '/dashboard/farmer';

    const close = () => setMobileOpen(false);

    const desktopLink = (href: string, label: string, active: boolean) => (
        <Link key={href} href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'flex h-9 items-center rounded-lg px-3 text-sm transition-colors duration-150',
                active ? 'bg-paper-raised text-ink' : 'text-ink-2 hover:bg-paper-raised hover:text-ink',
            )}>
            {label}
        </Link>
    );

    const wishlistBadge = wishlistCount > 0 && (
        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 font-mono text-[10px] leading-none text-paper tabular-nums">
            {wishlistCount > 9 ? '9+' : wishlistCount}
        </span>
    );

    return (
        <>
            <nav className="sticky top-0 z-50 border-b border-ink/[0.08] bg-paper/95 backdrop-blur-sm">
                <div className="container mx-auto max-w-screen-xl px-4 lg:px-8">
                    <div className="flex h-16 items-center justify-between gap-4">
                        <Link href="/" className="flex-shrink-0 rounded-lg" aria-label="FarmRent home">
                            <Logo />
                        </Link>

                        {/* Desktop nav links */}
                        <div className="hidden items-center gap-1 md:flex">
                            {mainLinks.map(link => desktopLink(link.href, link.label, isActive(link.href)))}
                            {isAuthenticated && desktopLink(dashboardHref, t('nav.dashboard'), isActive('/dashboard'))}
                        </div>

                        {/* Right side actions */}
                        <div className="hidden items-center gap-2 md:flex">
                            <LanguageSwitcher />
                            {isAuthenticated ? (
                                <>
                                    <Link href="/wishlist" aria-label={`Wishlist${wishlistCount > 0 ? `, ${wishlistCount} items` : ''}`}
                                        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-paper-raised hover:text-ink">
                                        <Heart className="h-[18px] w-[18px]" strokeWidth={1.5} />
                                        {wishlistBadge}
                                    </Link>
                                    <NotificationBell />
                                    <ProfileDropdown user={user} onLogout={handleLogout} />
                                </>
                            ) : (
                                <>
                                    <Link href="/login" className="flex h-9 items-center rounded-lg px-3 text-sm text-ink-2 transition-colors duration-150 hover:text-ink">
                                        {t('nav.login')}
                                    </Link>
                                    <Button asChild size="sm" className="px-4">
                                        <Link href="/register">{t('nav.register')}</Link>
                                    </Button>
                                </>
                            )}
                        </div>

                        {/* Mobile right: wishlist + menu */}
                        <div className="flex items-center gap-1 md:hidden">
                            {isAuthenticated && (
                                <Link href="/wishlist" aria-label="Wishlist" className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-paper-raised">
                                    <Heart className="h-5 w-5" strokeWidth={1.5} />
                                    {wishlistBadge}
                                </Link>
                            )}
                            <button type="button" suppressHydrationWarning aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                                aria-expanded={mobileOpen}
                                className="flex h-10 w-10 items-center justify-center rounded-lg text-ink transition-colors duration-150 hover:bg-paper-raised"
                                onClick={() => setMobileOpen(!mobileOpen)}>
                                {mobileOpen ? <X className="h-5 w-5" strokeWidth={1.5} /> : <Menu className="h-5 w-5" strokeWidth={1.5} />}
                            </button>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Mobile drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-40 md:hidden">
                    <div className="animate-fade-in absolute inset-0 bg-ink/40" onClick={close} />
                    <div className="absolute inset-y-0 right-0 flex w-72 flex-col bg-paper-card shadow-[0_0_40px_rgba(31,27,22,0.2)]">
                        <div className="flex h-16 items-center justify-between border-b border-ink/[0.08] px-4">
                            <Logo />
                            <button type="button" suppressHydrationWarning aria-label="Close menu"
                                onClick={close}
                                className="flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-paper-raised">
                                <X className="h-5 w-5" strokeWidth={1.5} />
                            </button>
                        </div>

                        {isAuthenticated && user && (
                            <div className="flex items-center gap-3 border-b border-ink/[0.08] px-4 py-4">
                                <Initial name={user.name} size="md" />
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-ink">{user.name}</p>
                                    <p className="text-sm capitalize text-ink-3">{user.role === 'farmer' ? 'renter' : user.role}</p>
                                </div>
                            </div>
                        )}

                        <div className="flex-1 space-y-1 overflow-y-auto px-2 py-3" role="menu">
                            {mainLinks.map(link => (
                                <Link key={link.href} href={link.href} onClick={close}
                                    className={cn('flex h-11 items-center rounded-lg px-3 text-base transition-colors duration-150',
                                        isActive(link.href) ? 'bg-paper-raised text-ink' : 'text-ink-2 hover:bg-paper-raised hover:text-ink')}>
                                    {link.label}
                                </Link>
                            ))}
                            {isAuthenticated && (
                                <>
                                    <div className="mx-3 my-2 h-px bg-ink/[0.08]" />
                                    <MenuRow href={dashboardHref} icon={LayoutDashboard} label={t('nav.dashboard')} onClick={close} active={isActive('/dashboard')} />
                                    <MenuRow href="/bookings" icon={BookOpen} label={t('nav.bookings')} onClick={close} active={isActive('/bookings')} />
                                    <MenuRow href="/chats" icon={MessageSquare} label={t('nav.messages')} onClick={close} active={isActive('/chats')} />
                                    <MenuRow href="/wallet" icon={Wallet} label="FarmWallet" onClick={close} active={isActive('/wallet')} />
                                    <MenuRow href="/notifications" icon={Bell} label="Notifications" onClick={close} active={isActive('/notifications')} />
                                    <MenuRow href="/wishlist" icon={Heart} label={t('nav.wishlist')} onClick={close} active={isActive('/wishlist')}
                                        trailing={wishlistCount > 0 ? <span className="font-mono text-xs text-ink-3 tabular-nums">{wishlistCount}</span> : undefined} />
                                    <MenuRow href="/offers" icon={Tag} label={t('nav.offers')} onClick={close} active={isActive('/offers')} />
                                    {user?.role === 'owner' && (
                                        <MenuRow href="/add-equipment" icon={PlusCircle} label={t('nav.addEquipment')} onClick={close} />
                                    )}
                                    <MenuRow href="/dashboard/profile" icon={Settings} label={t('nav.settings')} onClick={close} />
                                </>
                            )}
                        </div>

                        <div className="border-t border-ink/[0.08] px-4 pb-2 pt-3">
                            <LanguageSwitcher />
                        </div>

                        <div className="border-t border-ink/[0.08] p-4">
                            {isAuthenticated ? (
                                <button type="button" suppressHydrationWarning onClick={handleLogout}
                                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-ink/10 text-sm text-[#9b3b2a] transition-colors duration-150 hover:bg-[#f6e7e2]">
                                    <LogOut className="h-4 w-4" strokeWidth={1.5} /> {t('nav.logout')}
                                </button>
                            ) : (
                                <div className="flex gap-2">
                                    <Button asChild variant="outline" className="h-11 flex-1">
                                        <Link href="/login" onClick={close}>{t('nav.login')}</Link>
                                    </Button>
                                    <Button asChild className="h-11 flex-1">
                                        <Link href="/register" onClick={close}>{t('nav.register')}</Link>
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
