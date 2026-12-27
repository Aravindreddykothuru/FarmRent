'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Tractor, MapPin, Phone, Mail } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import PhotoBackdrop from '@/components/PhotoBackdrop';
import { BACKDROPS } from '@/lib/photos';
import { isPhotoPage } from '@/lib/photoPages';
import { SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_E164, SUPPORT_EMAIL, SUPPORT_LOCATION } from '@/lib/contact';

export default function Footer() {
    const { t } = useLanguage();
    const pathname = usePathname();
    const year = new Date().getFullYear();

    const COLUMNS = [
        {
            heading: t('footer.explore'),
            links: [
                { href: '/browse',             label: t('footer.browseEquipment') },
                { href: '/how-it-works',       label: t('footer.howItWorks') },
                { href: '/browse?sort=rating', label: t('footer.topRated') },
            ],
        },
        {
            heading: t('footer.forOwners'),
            links: [
                { href: '/add-equipment',   label: t('footer.listEquipment') },
                { href: '/dashboard/owner', label: t('footer.ownerDashboard') },
                { href: '/how-it-works',    label: t('footer.pricingGuide') },
                { href: '/register',        label: t('footer.becomeOwner') },
            ],
        },
        {
            heading: t('footer.account'),
            links: [
                { href: '/login',             label: t('footer.signIn') },
                { href: '/register',          label: t('footer.createAccount') },
                { href: '/dashboard/profile', label: t('footer.myProfile') },
                { href: '/bookings',          label: t('footer.myBookings') },
            ],
        },
    ];

    return (
        // The footer sits on a photograph too (the sunset the home page opens with), so no page ends on a
        // flat block. On the photo pages it dissolves up into the page's last section; elsewhere it starts
        // at the footer's own top edge.
        <footer className="relative isolate overflow-x-clip bg-farm-night text-white/75">
            <PhotoBackdrop src={BACKDROPS.home} position="50% 45%" phonePosition="22% 60%" scrim="footer" seam={isPhotoPage(pathname)} />
            <div className="container mx-auto px-4 py-12 lg:px-8 lg:py-16">
                <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:gap-12">

                    {/* Brand and contact */}
                    <div className="col-span-2 md:col-span-1">
                        <Link href="/" className="inline-flex items-center gap-2">
                            <span className="rounded-lg bg-farm-green p-2">
                                <Tractor className="h-5 w-5 text-white" aria-hidden="true" />
                            </span>
                            <span className="font-display text-xl font-bold text-white">FarmRent</span>
                        </Link>
                        <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/80">{t('footer.about')}</p>

                        <ul className="mt-5 space-y-2 text-sm">
                            <li className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 flex-shrink-0 text-farm-leaf" aria-hidden="true" />
                                <span>{SUPPORT_LOCATION}</span>
                            </li>
                            <li className="flex items-center gap-2">
                                <Phone className="h-4 w-4 flex-shrink-0 text-farm-leaf" aria-hidden="true" />
                                <a href={`tel:${SUPPORT_PHONE_E164}`} className="transition-colors hover:text-white">{SUPPORT_PHONE_DISPLAY}</a>
                            </li>
                            <li className="flex items-center gap-2">
                                <Mail className="h-4 w-4 flex-shrink-0 text-farm-leaf" aria-hidden="true" />
                                <a href={`mailto:${SUPPORT_EMAIL}`} className="transition-colors hover:text-white">{SUPPORT_EMAIL}</a>
                            </li>
                        </ul>
                    </div>

                    {COLUMNS.map(col => (
                        <div key={col.heading}>
                            <h4 className="font-display text-sm font-semibold text-farm-leaf">{col.heading}</h4>
                            <ul className="mt-4 space-y-2.5">
                                {col.links.map(item => (
                                    <li key={item.label}>
                                        <Link href={item.href} className="text-sm transition-colors hover:text-white">
                                            {item.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>

            <div className="border-t border-white/10">
                <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 py-5 text-xs sm:flex-row lg:px-8">
                    <p>{t('footer.copyright', { year: String(year) })}</p>
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                        <Link href="/" className="transition-colors hover:text-white">{t('footer.privacyPolicy')}</Link>
                        <Link href="/" className="transition-colors hover:text-white">{t('footer.termsOfService')}</Link>
                        <Link href="/" className="transition-colors hover:text-white">{t('footer.refundPolicy')}</Link>
                        <Link href="/credits" className="transition-colors hover:text-white">{t('footer.photoCredits')}</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
