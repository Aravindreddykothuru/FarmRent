'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Tractor, Menu, X, Heart, Tag, ChevronDown, LogOut, Settings, LayoutDashboard, PlusCircle, BookOpen, MessageSquare, Wallet, Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import NotificationBell from '@/components/NotificationBell';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { nodeApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { isPhotoPage } from '@/lib/photoPages';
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
            toast.success(`Switched to ${targetRole === 'owner' ? 'Owner' : 'Renter'} mode`);
            router.push(targetRole === 'owner' ? '/dashboard/owner' : '/dashboard/farmer');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Failed to switch mode';
            toast.error(msg);
        }
    };

    const dashboardHref = user?.role === 'owner' ? '/dashboard/owner'
        : user?.role === 'admin' ? '/dashboard/admin'
        : '/dashboard/farmer';

    const initial = user?.name?.[0]?.toUpperCase() || 'U';

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                suppressHydrationWarning
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                aria-haspopup="true"
                aria-label="User account menu"
                className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/10 transition-colors"
            >
                <div className="bg-gradient-to-br from-green-100 to-emerald-200 rounded-full h-8 w-8 flex items-center justify-center text-green-700 font-bold text-sm">
                    {initial}
                </div>
                <span className="text-sm font-semibold text-white/90 hidden lg:block">{user?.name?.split(' ')[0]}</span>
                <ChevronDown className={cn('h-3.5 w-3.5 text-white/60 transition-transform', open && 'rotate-180')} />
            </button>

            {open && (
                <div
                    role="menu"
                    aria-orientation="vertical"
                    aria-label="Profile navigation menu"
                    className="absolute right-0 top-full mt-2 w-60 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 z-50 overflow-hidden"
                >
                    {/* User info */}
                    <div className="px-4 py-3 border-b border-gray-100">
                        <p className="font-bold text-gray-900 text-sm">{user?.name}</p>
                        <p className="text-xs text-gray-400 capitalize">{user?.role === 'owner' ? 'Owner' : 'Renter'}</p>
                    </div>

                    {/* Quick Role Mode Switcher */}
                    <div className="border-b border-gray-100">
                        <button
                            type="button"
                            onClick={toggleRoleMode}
                            className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
                        >
                            <span>Switch to {user?.role === 'owner' ? '🌾 Renter Mode' : '🚜 Owner Mode'}</span>
                            <span className="text-[10px] uppercase font-bold bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded">
                                Switch
                            </span>
                        </button>
                    </div>

                    <div className="py-1">
                        <Link
                            href={dashboardHref}
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <LayoutDashboard className="h-4 w-4 text-green-600" /> {t('nav.dashboard')}
                        </Link>
                        <Link
                            href="/bookings"
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <BookOpen className="h-4 w-4 text-blue-600" /> {t('nav.bookings')}
                        </Link>
                        <Link
                            href="/chats"
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <MessageSquare className="h-4 w-4 text-green-600" /> {t('nav.messages')}
                        </Link>
                        <Link
                            href="/wallet"
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <Wallet className="h-4 w-4 text-yellow-600" /> FarmWallet
                        </Link>
                        <Link
                            href="/notifications"
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <Bell className="h-4 w-4 text-purple-600" /> Notifications
                        </Link>
                        <Link
                            href="/offers"
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <Tag className="h-4 w-4 text-indigo-600" /> {t('nav.offers')}
                        </Link>
                        {user?.role === 'owner' && (
                            <Link
                                href="/add-equipment"
                                role="menuitem"
                                className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                                <PlusCircle className="h-4 w-4 text-emerald-600" /> {t('nav.addEquipment')}
                            </Link>
                        )}
                        <Link
                            href="/dashboard/profile"
                            role="menuitem"
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                            <Settings className="h-4 w-4 text-gray-500" /> {t('nav.settings')}
                        </Link>
                    </div>

                    <div className="border-t border-gray-100 py-1">
                        <button
                            type="button"
                            role="menuitem"
                            suppressHydrationWarning
                            onClick={() => { setOpen(false); onLogout(); }}
                            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors text-left"
                        >
                            <LogOut className="h-4 w-4" /> {t('nav.logout')}
                        </button>
                    </div>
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
    // On photo pages the bar overlaps the page by its full 65px (border included) and is see-through.
    const overPhoto = isPhotoPage(pathname);

    // At the very top of a photo page the bar has no edge at all, just a shade that fades into the
    // photo. Once the page moves, it becomes frosted glass so the links stay readable over the content.
    const [scrolled, setScrolled] = useState(false);
    useEffect(() => {
        if (!overPhoto) return;
        const onScroll = () => setScrolled(window.scrollY > 8);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, [overPhoto]);

    const mainLinks = [
        { href: '/browse',       label: t('nav.browse') },
        { href: '/how-it-works', label: t('nav.howItWorks') },
    ];

    const dashboardHref = user?.role === 'owner' ? '/dashboard/owner'
        : user?.role === 'admin' ? '/dashboard/admin'
        : '/dashboard/farmer';

    return (
        <>
            <nav className={cn('sticky top-0 z-50 border-b',
                !overPhoto ? 'border-white/10 bg-farm-night'
                    : scrolled ? '-mb-[65px] border-white/10 bg-farm-night/90 lg:bg-farm-night/55 lg:backdrop-blur-md'
                    : '-mb-[65px] border-transparent bg-gradient-to-b bg-no-repeat from-farm-night/70 via-farm-night/35 to-transparent')}>
                <div className="container mx-auto px-4 lg:px-8 max-w-screen-xl">
                    <div className="flex items-center h-16 gap-4">
                        {/* Logo */}
                        <Link href="/" className="flex items-center gap-2.5 flex-shrink-0 group">
                            <div className="bg-farm-green rounded-lg p-2 group-hover:bg-farm-mid transition-colors">
                                <Tractor className="h-5 w-5 text-white" />
                            </div>
                            <span className="font-display text-xl font-bold text-white tracking-tight">FarmRent</span>
                        </Link>

                        {/* Desktop nav links */}
                        <div className="hidden md:flex items-center gap-1 ml-auto">
                            {mainLinks.map(link => (
                                <Link key={link.href} href={link.href}
                                    className={cn('px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                                        isActive(link.href)
                                            ? 'text-farm-leaf'
                                            : 'text-white/80 hover:text-white')}>
                                    {link.label}
                                </Link>
                            ))}
                            {isAuthenticated && (
                                <Link href={dashboardHref}
                                    className={cn('px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                                        isActive('/dashboard')
                                            ? 'text-farm-leaf'
                                            : 'text-white/80 hover:text-white')}>
                                    {t('nav.dashboard')}
                                </Link>
                            )}
                        </div>

                        {/* Right side actions */}
                        <div className="hidden md:flex items-center gap-2">
                            <LanguageSwitcher />
                            {isAuthenticated ? (
                                <>
                                    {/* Wishlist */}
                                    <Link href="/wishlist" aria-label={`Wishlist${wishlistCount > 0 ? `, ${wishlistCount} items` : ''}`}
                                        className="relative h-9 w-9 flex items-center justify-center rounded-xl hover:bg-white/10 transition-colors">
                                        <Heart className={cn('h-5 w-5', wishlistCount > 0 ? 'text-red-500 fill-red-500' : 'text-white/75')} />
                                        {wishlistCount > 0 && (
                                            <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-black rounded-full h-4 w-4 flex items-center justify-center leading-none">
                                                {wishlistCount > 9 ? '9+' : wishlistCount}
                                            </span>
                                        )}
                                    </Link>

                                    <NotificationBell />

                                    <ProfileDropdown user={user} onLogout={handleLogout} />
                                </>
                            ) : (
                                <>
                                    <Link href="/login" className={cn('px-3 py-2 text-sm font-medium transition-colors', isActive('/login') ? 'text-farm-leaf' : 'text-white/85 hover:text-white')}>{t('nav.login')}</Link>
                                    <Link href="/register" className="rounded-lg bg-farm-leaf px-4 py-2 text-sm font-bold text-farm-night hover:bg-farm-sprout transition-colors">{t('nav.register')}</Link>
                                </>
                            )}
                        </div>

                        {/* Mobile right: wishlist + hamburger */}
                        <div className="md:hidden flex items-center gap-1 ml-auto">
                            {isAuthenticated && (
                                <Link href="/wishlist" aria-label="Wishlist" className="relative h-9 w-9 flex items-center justify-center rounded-xl hover:bg-white/10">
                                    <Heart className={cn('h-5 w-5', wishlistCount > 0 ? 'text-red-500 fill-red-500' : 'text-white/75')} />
                                    {wishlistCount > 0 && (
                                        <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[9px] font-black rounded-full h-4 w-4 flex items-center justify-center">
                                            {wishlistCount > 9 ? '9+' : wishlistCount}
                                        </span>
                                    )}
                                </Link>
                            )}
                            <button type="button" suppressHydrationWarning aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                                className="h-9 w-9 flex items-center justify-center rounded-xl text-white hover:bg-white/10 transition-colors"
                                onClick={() => setMobileOpen(!mobileOpen)}>
                                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                            </button>
                        </div>
                    </div>
                </div>
            </nav>

            {/* Mobile drawer overlay: above the navbar (z-50), which is see-through on photo pages */}
            {mobileOpen && (
                <div className="fixed inset-0 z-[60] md:hidden">
                    <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
                    <div className="absolute inset-y-0 right-0 w-72 max-w-[85vw] bg-farm-deep border-l border-white/10 text-white shadow-2xl flex flex-col">
                        {/* Drawer header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                            <span className="font-display font-bold text-white text-lg">FarmRent</span>
                            <button type="button" suppressHydrationWarning aria-label="Close menu"
                                onClick={() => setMobileOpen(false)}
                                className="h-8 w-8 flex items-center justify-center rounded-xl hover:bg-white/10">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {/* User info */}
                        {isAuthenticated && user && (
                            <div className="px-5 py-4 border-b border-white/10 flex items-center gap-3">
                                <div className="bg-gradient-to-br from-green-100 to-emerald-200 rounded-full h-10 w-10 flex items-center justify-center text-green-700 font-bold">
                                    {user.name?.[0]?.toUpperCase()}
                                </div>
                                <div>
                                    <p className="font-bold text-white text-sm">{user.name}</p>
                                    <p className="text-xs text-white/60 capitalize">{user.role}</p>
                                </div>
                            </div>
                        )}

                        {/* Nav links */}
                        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
                            {mainLinks.map(link => (
                                <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)}
                                    className={cn('flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold transition-colors',
                                        isActive(link.href) ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-white/85 hover:bg-white/10')}>
                                    {link.label}
                                </Link>
                            ))}
                            {isAuthenticated && (
                                <>
                                    <Link href={dashboardHref} onClick={() => setMobileOpen(false)}
                                        className={cn('flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold',
                                            isActive('/dashboard') ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-white/85 hover:bg-white/10')}>
                                        <LayoutDashboard className="h-4 w-4" /> {t('nav.dashboard')}
                                    </Link>
                                    <Link href="/bookings" onClick={() => setMobileOpen(false)}
                                        className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-white/85 hover:bg-white/10">
                                        <BookOpen className="h-4 w-4 text-blue-600" /> {t('nav.bookings')}
                                    </Link>
                                    <Link href="/chats" onClick={() => setMobileOpen(false)}
                                        className={cn('flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold',
                                            isActive('/chats') ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-white/85 hover:bg-white/10')}>
                                        <MessageSquare className="h-4 w-4 text-green-600" /> {t('nav.messages')}
                                    </Link>
                                    <Link href="/wallet" onClick={() => setMobileOpen(false)}
                                        className={cn('flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold',
                                            isActive('/wallet') ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-white/85 hover:bg-white/10')}>
                                        <Wallet className="h-4 w-4 text-yellow-600" /> FarmWallet
                                    </Link>
                                    <Link href="/notifications" onClick={() => setMobileOpen(false)}
                                        className={cn('flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold',
                                            isActive('/notifications') ? 'bg-farm-leaf/15 text-farm-leaf' : 'text-white/85 hover:bg-white/10')}>
                                        <Bell className="h-4 w-4 text-purple-600" /> Notifications
                                    </Link>
                                    <Link href="/wishlist" onClick={() => setMobileOpen(false)}
                                        className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-white/85 hover:bg-white/10">
                                        <Heart className="h-4 w-4 text-red-500" /> {t('nav.wishlist')}
                                        {wishlistCount > 0 && (
                                            <span className="ml-auto bg-red-500 text-white text-[10px] font-bold rounded-full px-1.5 py-px">{wishlistCount}</span>
                                        )}
                                    </Link>
                                    <Link href="/offers" onClick={() => setMobileOpen(false)}
                                        className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-white/85 hover:bg-white/10">
                                        <Tag className="h-4 w-4 text-indigo-600" /> {t('nav.offers')}
                                    </Link>
                                    {user?.role === 'owner' && (
                                        <Link href="/add-equipment" onClick={() => setMobileOpen(false)}
                                            className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-white/85 hover:bg-white/10">
                                            <PlusCircle className="h-4 w-4 text-emerald-600" /> {t('nav.addEquipment')}
                                        </Link>
                                    )}
                                    <Link href="/dashboard/profile" onClick={() => setMobileOpen(false)}
                                        className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-white/85 hover:bg-white/10">
                                        <Settings className="h-4 w-4 text-white/60" /> {t('nav.settings')}
                                    </Link>
                                </>
                            )}
                        </div>

                        {/* Language switcher (mobile) */}
                        <div className="px-4 pb-2 border-t border-white/10 pt-3">
                            <LanguageSwitcher />
                        </div>

                        {/* Bottom auth */}
                        <div className="px-4 py-4 border-t border-white/10">
                            {isAuthenticated ? (
                                <button type="button" suppressHydrationWarning onClick={handleLogout}
                                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-300/40 text-red-300 text-sm font-bold hover:bg-red-500/10 transition-colors">
                                    <LogOut className="h-4 w-4" /> {t('nav.logout')}
                                </button>
                            ) : (
                                <div className="flex gap-2">
                                    <Link href="/login" className="flex-1" onClick={() => setMobileOpen(false)}>
                                        <Button variant="outline" className="w-full border-white/20 bg-transparent font-semibold text-white hover:bg-white/10 hover:text-white">{t('nav.login')}</Button>
                                    </Link>
                                    <Link href="/register" className="flex-1" onClick={() => setMobileOpen(false)}>
                                        <Button className="w-full bg-farm-leaf text-farm-night hover:bg-farm-sprout font-bold">{t('nav.register')}</Button>
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
