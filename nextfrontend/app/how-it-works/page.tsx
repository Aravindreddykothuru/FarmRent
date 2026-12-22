'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/LanguageContext';
import { ShieldCheck, Camera, MessageSquare, HardHat, ArrowDown } from 'lucide-react';

type Step = { title: string; desc: string };

/*
 * Steps are a plain numbered list in two columns. The old version drew connector lines that hung
 * 4px past each card; on the last card of a row they pushed the page 170px wider than the screen.
 */
function StepList({ steps }: { steps: Step[] }) {
    return (
        <ol className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {steps.map((step, i) => (
                <li key={step.title} className="grid grid-cols-[32px_minmax(0,1fr)] gap-x-3 border-t border-ink/10 py-5">
                    <span className="pt-0.5 font-mono text-sm text-ink-3 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                    <div>
                        <p className="text-base font-medium text-ink">{step.title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-ink-2">{step.desc}</p>
                    </div>
                </li>
            ))}
        </ol>
    );
}

function StepSection({ id, kicker, title, desc, steps, raised }: {
    id: string; kicker: string; title: string; desc: string; steps: Step[]; raised?: boolean;
}) {
    return (
        <section id={id} className={raised ? 'scroll-mt-16 border-y border-ink/[0.08] bg-paper-card' : 'scroll-mt-16'}>
            <div className="container mx-auto grid max-w-screen-xl gap-8 px-4 py-16 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-16 lg:px-8 lg:py-20">
                <div>
                    <p className="text-sm text-ink-3">{kicker}</p>
                    <h2 className="mt-2 text-2xl font-medium leading-tight text-ink sm:text-[28px]">{title}</h2>
                    <p className="mt-3 text-base leading-relaxed text-ink-2">{desc}</p>
                </div>
                <StepList steps={steps} />
            </div>
        </section>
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
        { icon: ShieldCheck,   title: t('howItWorks.s1Title'), desc: t('howItWorks.s1Desc') },
        { icon: Camera,        title: t('howItWorks.s2Title'), desc: t('howItWorks.s2Desc') },
        { icon: MessageSquare, title: t('howItWorks.s3Title'), desc: t('howItWorks.s3Desc') },
        { icon: HardHat,       title: t('howItWorks.s4Title'), desc: t('howItWorks.s4Desc') },
    ];

    return (
        <div className="bg-paper text-ink">

            {/* ── Hero ── */}
            <section className="border-b border-ink/[0.08]">
                <div className="container mx-auto max-w-screen-xl px-4 py-16 lg:px-8 lg:py-24">
                    <div className="animate-fade-in-up max-w-2xl">
                        <h1 className="text-[40px] font-medium leading-[1.05] tracking-[-0.02em] text-ink sm:text-5xl lg:text-[56px]">
                            {t('home.howItWorks')}
                        </h1>
                        <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">
                            {t('home.howItWorksSubtitle')}
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Button asChild className="h-11 px-5">
                                <a href="#renters">{t('home.forFarmers')} <ArrowDown className="ml-2 h-4 w-4" strokeWidth={1.5} /></a>
                            </Button>
                            <Button asChild variant="outline" className="h-11 px-5">
                                <a href="#owners">{t('home.forOwners')} <ArrowDown className="ml-2 h-4 w-4" strokeWidth={1.5} /></a>
                            </Button>
                        </div>
                    </div>
                </div>
            </section>

            <StepSection
                id="renters"
                kicker={t('howItWorks.forRentersBadge')}
                title={t('howItWorks.rentingEquipment')}
                desc={t('howItWorks.renterStepsDesc')}
                steps={FOR_RENTERS}
            />

            <StepSection
                id="owners"
                kicker={t('howItWorks.forOwnersBadge')}
                title={t('howItWorks.listingEquipment')}
                desc={t('howItWorks.ownerStepsDesc')}
                steps={FOR_OWNERS}
                raised
            />

            {/* ── Safety ── */}
            <section>
                <div className="container mx-auto max-w-screen-xl px-4 py-16 lg:px-8 lg:py-20">
                    <div className="max-w-xl">
                        <h2 className="text-2xl font-medium leading-tight text-ink sm:text-[28px]">{t('howItWorks.safetyTitle')}</h2>
                        <p className="mt-3 text-base leading-relaxed text-ink-2">{t('howItWorks.safetyDesc')}</p>
                    </div>
                    <div className="mt-10 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
                        {SAFETY_TIPS.map(tip => (
                            <div key={tip.title} className="border-t border-ink/10 py-6">
                                <tip.icon className="h-[18px] w-[18px] text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                                <h3 className="mt-4 text-base font-medium text-ink">{tip.title}</h3>
                                <p className="mt-1 text-sm leading-relaxed text-ink-2">{tip.desc}</p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-12 flex flex-wrap items-center gap-3">
                        <Button asChild className="h-11 px-5">
                            <Link href="/browse">{t('home.browseEquipment')}</Link>
                        </Button>
                        <Button asChild variant="outline" className="h-11 px-5">
                            <Link href="/register">{t('home.becomeOwner')}</Link>
                        </Button>
                    </div>
                </div>
            </section>
        </div>
    );
}
