import type { Metadata } from 'next';
import Image from 'next/image';
import PhotoBackdrop, { ON_PHOTO_CARD } from '@/components/PhotoBackdrop';
import { BACKDROPS, PHOTO_CREDITS } from '@/lib/photos';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
    title: 'Photo credits',
    description: 'The photographers whose freely licensed machine pictures appear on FarmRent.',
};

export default function CreditsPage() {
    return (
        // Like Browse: the photo stays put behind the page while the list scrolls over it. The bottom padding
        // leaves room for the footer's photo to dissolve in.
        <div className="on-dark relative isolate min-h-screen bg-farm-night pt-16 [clip-path:inset(0)]">
            <PhotoBackdrop src={BACKDROPS.fields} position="50% 50%" phonePosition="51% 50%" scrim="even" fixed eager />
            <div className="container mx-auto max-w-4xl px-4 pb-20 pt-10 lg:px-8 lg:pb-28 lg:pt-14">
                <h1 className="font-display text-3xl font-bold tracking-tight text-white [text-shadow:0_1px_16px_rgb(1_10_4_/_0.6)] sm:text-4xl">Photo credits</h1>
                <p className="mt-3 max-w-2xl text-base text-white/90 [text-shadow:0_1px_16px_rgb(1_10_4_/_0.6)]">
                    The machine photographs on FarmRent are shared by their photographers under Creative Commons
                    licences. We cropped and resized each one. Thank you to everyone listed here.
                </p>

                <ul className={cn('mt-10 divide-y divide-white/10 rounded-xl', ON_PHOTO_CARD)}>
                    {PHOTO_CREDITS.map(c => (
                        <li key={c.source} className="flex gap-4 p-4 sm:gap-5 sm:p-5">
                            <span className="relative aspect-[3/2] w-28 flex-shrink-0 overflow-hidden rounded-lg bg-farm-deep sm:w-36">
                                <Image src={c.image} alt="" fill sizes="144px" className="object-cover" />
                            </span>
                            <div className="min-w-0 text-sm">
                                <p className="font-semibold text-white">{c.usedFor}</p>
                                <p className="mt-1 break-words text-white/75">
                                    <a href={c.source} target="_blank" rel="noopener noreferrer" className="text-farm-leaf hover:underline">
                                        {c.title}
                                    </a>
                                    {' '}by {c.author}
                                </p>
                                <p className="mt-1 text-white/55">
                                    Licence{' '}
                                    <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer license" className="hover:underline">
                                        {c.license}
                                    </a>
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
