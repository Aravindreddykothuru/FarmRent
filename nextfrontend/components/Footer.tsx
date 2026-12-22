'use client';

import Link from 'next/link';
import { MapPin, Phone, Mail, ArrowRight } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import Logo from '@/components/brand/Logo';
import { SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_E164, SUPPORT_EMAIL, SUPPORT_LOCATION } from '@/lib/contact';

/*
 * The footer sits on the dark end of the warm ramp: #1c1a18 surface, text #efe9de / #aaa398 / #8a847a,
 * hairlines at 8% of the text colour. Fixed colours, so it reads the same with the OS in dark mode.
 */
export default function Footer() {
    const { t } = useLanguage();
    const { isAuthenticated } = useAuth();
    const year = new Date().getFullYear();

    const LINKS = [
        { heading: t('footer.explore'), items: [
            { href: '/browse',             label: t('footer.browseEquipment') },
            { href: '/how-it-works',       label: t('footer.howItWorks') },
            { href: '/browse?sort=rating', label: t('footer.topRated') },
        ] },
        { heading: t('footer.forOwners'), items: [
            { href: '/add-equipment',   label: t('footer.listEquipment') },
            { href: '/dashboard/owner', label: t('footer.ownerDashboard') },
            { href: '/how-it-works',    label: t('footer.pricingGuide') },
            { href: '/register',        label: t('footer.becomeOwner') },
        ] },
        { heading: t('footer.account'), items: [
            { href: '/login',             label: t('footer.signIn') },
            { href: '/register',          label: t('footer.createAccount') },
            { href: '/dashboard/profile', label: t('footer.myProfile') },
            { href: '/bookings',          label: t('footer.myBookings') },
        ] },
    ];

    const contact = [
        { icon: MapPin, body: <span>{SUPPORT_LOCATION}</span> },
        { icon: Phone,  body: <a href={`tel:${SUPPORT_PHONE_E164}`} className="font-mono tabular-nums transition-colors duration-150 hover:text-[#efe9de]">{SUPPORT_PHONE_DISPLAY}</a> },
        { icon: Mail,   body: <a href={`mailto:${SUPPORT_EMAIL}`} className="transition-colors duration-150 hover:text-[#efe9de]">{SUPPORT_EMAIL}</a> },
    ];

    return (
        <footer className="bg-[#1c1a18] text-[#aaa398]">
            {/* Join row, only for people who have not signed up yet */}
            {!isAuthenticated && (
                <div className="border-b border-[#efe9de]/[0.08]">
                    <div className="container mx-auto flex max-w-screen-xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between lg:px-8">
                        <div>
                            <p className="text-lg font-medium text-[#efe9de]">{t('footer.cta')}</p>
                            <p className="mt-1 text-sm">{t('footer.ctaSub')}</p>
                        </div>
                        <Link
                            href="/register"
                            className="inline-flex h-11 flex-shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-[#efe9de] px-5 text-sm font-medium text-[#1c1a18] transition-colors duration-150 hover:bg-white sm:self-auto"
                        >
                            {t('footer.getStarted')} <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                        </Link>
                    </div>
                </div>
            )}

            <div className="container mx-auto max-w-screen-xl px-4 py-12 lg:px-8">
                <div className="grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-5">
                    <div className="col-span-2">
                        <Link href="/" className="inline-flex rounded-lg" aria-label="FarmRent home">
                            <Logo tone="light" />
                        </Link>
                        <p className="mt-4 max-w-xs text-sm leading-relaxed">{t('footer.tagline')}</p>

                        <ul className="mt-6 space-y-3 text-sm">
                            {contact.map(({ icon: Icon, body }, i) => (
                                <li key={i} className="flex items-center gap-3">
                                    <Icon className="h-4 w-4 flex-shrink-0 text-[#8a847a]" strokeWidth={1.5} aria-hidden="true" />
                                    {body}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {LINKS.map(col => (
                        <div key={col.heading}>
                            <h4 className="mb-4 text-sm font-medium text-[#efe9de]">{col.heading}</h4>
                            <ul className="space-y-3">
                                {col.items.map(item => (
                                    <li key={item.label}>
                                        <Link href={item.href} className="text-sm transition-colors duration-150 hover:text-[#efe9de]">
                                            {item.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>

            <div className="border-t border-[#efe9de]/[0.08]">
                <div className="container mx-auto flex max-w-screen-xl flex-col gap-3 px-4 py-5 text-sm text-[#8a847a] sm:flex-row sm:items-center sm:justify-between lg:px-8">
                    <p>{t('footer.copyright', { year: String(year) })}</p>
                    <div className="flex items-center gap-5">
                        <Link href="/" className="transition-colors duration-150 hover:text-[#efe9de]">{t('footer.privacyPolicy')}</Link>
                        <Link href="/" className="transition-colors duration-150 hover:text-[#efe9de]">{t('footer.termsOfService')}</Link>
                        <Link href="/" className="transition-colors duration-150 hover:text-[#efe9de]">{t('footer.refundPolicy')}</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}
