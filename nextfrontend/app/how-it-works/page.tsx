'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/LanguageContext';
import PhotoBackdrop, { ON_PHOTO_CARD } from '@/components/PhotoBackdrop';
import { BACKDROPS } from '@/lib/photos';
import { Accent, SectionHeading } from '@/components/SectionHeading';
import { Shield, FileText, MessageSquare, Wrench, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type Step = { title: string; desc: string };

function StepGrid({ steps }: { steps: Step[] }) {
    return (
        <ol className="mx-auto mt-12 grid max-w-6xl gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {steps.map((step, i) => (
                <li key={step.title} className={cn('flex flex-col rounded-xl p-6', ON_PHOTO_CARD)}>
                    <span className="font-display text-4xl font-bold text-farm-leaf/60" aria-hidden="true">
                        {String(i + 1).padStart(2, '0')}
                    </span>
                    <h3 className="mt-2 font-display text-lg font-semibold text-white">{step.title}</h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-white/75">{step.desc}</p>
                </li>
            ))}
        </ol>
    );
}

export default function HowItWorksPage() {
    const { t } = useLanguage();

    const FOR_RENTERS: Step[] = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({
        title: t(`howItWorks.r${n}Title`), desc: t(`howItWorks.r${n}Desc`),
    }));
    const FOR_OWNERS: Step[] = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({
        title: t(`howItWorks.o${n}Title`), desc: t(`howItWorks.o${n}Desc`),
    }));

    const SAFETY_TIPS = [
        { icon: Shield,        title: t('howItWorks.s1Title'), desc: t('howItWorks.s1Desc') },
        { icon: FileText,      title: t('howItWorks.s2Title'), desc: t('howItWorks.s2Desc') },
        { icon: MessageSquare, title: t('howItWorks.s3Title'), desc: t('howItWorks.s3Desc') },
        { icon: Wrench,        title: t('howItWorks.s4Title'), desc: t('howItWorks.s4Desc') },
    ];

    return (
        <div className="on-dark relative isolate bg-farm-night [--seam:7rem] lg:[--seam:12rem]">
            {/* The page root is the one layer every section photo shares (`isolate` here, not on the sections),
                so each photo can dissolve a long way into the section above (`--seam`) and still sit under
                that section's cards and text. */}

            {/* ── Hero ── */}
            <section className="relative overflow-hidden pt-16 text-white">
                <PhotoBackdrop src={BACKDROPS.how} position="50% 30%" phonePosition="24% 40%" scrim="center" eager />
                <div className="container mx-auto flex flex-col items-center px-4 py-20 text-center lg:px-8 lg:py-28">
                    <span className="inline-flex items-center rounded-full border border-farm-leaf/50 bg-farm-night/65 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-farm-leaf">
                        {t('howItWorks.badge')}
                    </span>
                    <h1 className="mt-6 [text-shadow:0_1px_16px_rgb(1_10_4_/_0.55)] font-display text-4xl font-bold tracking-tight sm:text-6xl">
                        <Accent text={t('home.howTitle')} className="text-farm-leaf" />
                    </h1>
                    <p className="mt-5 max-w-2xl text-base text-white/90 [text-shadow:0_1px_16px_rgb(1_10_4_/_0.55)] sm:text-lg">{t('home.howItWorksSubtitle')}</p>
                    <div className="mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                        <a href="#renters" className="inline-flex items-center justify-center rounded-lg bg-farm-leaf px-7 py-3.5 text-base font-bold text-farm-night transition-colors hover:bg-farm-sprout">
                            {t('home.forFarmers')}
                        </a>
                        <a href="#owners" className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/10 px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-white/15">
                            {t('home.forOwners')}
                        </a>
                    </div>
                </div>
            </section>

            {/* ── For renters ── */}
            {/* Each section has its own photo, pinned while the section scrolls past; the edges fade into
                the next section so the photos meet without a hard line. */}
            <section id="renters" className="relative scroll-mt-16 overflow-x-clip py-20 lg:py-28">
                <PhotoBackdrop src={BACKDROPS.renters} position="50% 55%" phonePosition="48% 50%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading
                        onPhoto
                        eyebrow={t('howItWorks.forRentersBadge')}
                        title={t('howItWorks.rentingEquipment')}
                        subtitle={t('howItWorks.renterStepsDesc')}
                    />
                    <StepGrid steps={FOR_RENTERS} />
                </div>
            </section>

            {/* ── For owners ── */}
            <section id="owners" className="relative scroll-mt-16 overflow-x-clip py-20 lg:py-28">
                <PhotoBackdrop src={BACKDROPS.owners} position="50% 50%" phonePosition="70% 50%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading
                        onPhoto
                        eyebrow={t('howItWorks.forOwnersBadge')}
                        title={t('howItWorks.listingEquipment')}
                        subtitle={t('howItWorks.ownerStepsDesc')}
                    />
                    <StepGrid steps={FOR_OWNERS} />
                </div>
            </section>

            {/* ── Safety ── */}
            <section className="relative overflow-x-clip py-20 lg:py-28">
                <PhotoBackdrop src={BACKDROPS.safety} position="50% 40%" phonePosition="40% 40%" scrim="even" pinned seam />
                <div className="container mx-auto px-4 lg:px-8">
                    <SectionHeading
                        onPhoto
                        eyebrow={t('howItWorks.safetyBadge')}
                        title={t('howItWorks.safetyTitle')}
                        subtitle={t('howItWorks.safetyDesc')}
                    />
                    <div className="mx-auto mt-12 grid max-w-6xl gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                        {SAFETY_TIPS.map(tip => (
                            <div key={tip.title} className={cn('rounded-xl p-6', ON_PHOTO_CARD)}>
                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-farm-leaf/15 text-farm-leaf">
                                    <tip.icon className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <h3 className="mt-4 font-display text-lg font-semibold text-white">{tip.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-white/75">{tip.desc}</p>
                            </div>
                        ))}
                    </div>

                    {/* ── Call to action, on the same photo ── */}
                    <div className={cn('mx-auto mt-16 max-w-6xl rounded-xl px-6 py-12 text-center text-white sm:px-12 sm:py-16 lg:mt-20', ON_PHOTO_CARD)}>
                        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{t('footer.cta')}</h2>
                        <p className="mx-auto mt-3 max-w-xl text-white/80">{t('home.heroSubtitle')}</p>
                        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                            <Link href="/browse" className="inline-flex items-center justify-center gap-2 rounded-lg bg-farm-leaf px-7 py-3.5 text-base font-bold text-farm-night transition-colors hover:bg-farm-sprout">
                                {t('home.browseEquipment')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                            <Link href="/register" className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/10 px-7 py-3.5 text-base font-semibold text-white transition-colors hover:bg-white/15">
                                {t('footer.getStarted')}
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
