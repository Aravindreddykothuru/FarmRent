import type { StaticImageData } from 'next/image';

import bannerHome from '@/public/images/banner-home.jpg';
import bannerSignin from '@/public/images/banner-signin.jpg';
import bannerHow from '@/public/images/banner-how.jpg';
import bannerGetStarted from '@/public/images/banner-get-started.jpg';
import bannerRenters from '@/public/images/banner-renters.jpg';
import bannerOwners from '@/public/images/banner-owners.jpg';
import bannerSafety from '@/public/images/banner-safety.jpg';
import bannerBrowse from '@/public/images/banner-browse.jpg';
import bannerFields from '@/public/images/banner-fields.jpg';
import tractor from '@/public/images/machines/tractor.jpg';
import harvester from '@/public/images/machines/harvester.jpg';
import rotavator from '@/public/images/machines/rotavator.jpg';
import sprayer from '@/public/images/machines/sprayer.jpg';
import seedDrill from '@/public/images/machines/seed-drill.jpg';
import thresher from '@/public/images/machines/thresher.jpg';
import waterPump from '@/public/images/machines/water-pump.jpg';
import powerTiller from '@/public/images/machines/power-tiller.jpg';

/** Wide photographs behind the pages and sections. FarmRent's own pictures, so they need no credit. */
export const BACKDROPS = {
    home: bannerHome,     // combine harvesters at sunset
    signin: bannerSignin, // red tractor in a green field at sunset
    how: bannerHow,       // combine harvesting a wheat field, from above
    getStarted: bannerGetStarted, // two combines in a stubble field at sunset (register)
    renters: bannerRenters, // combine raising dust in a wheat field, from above (how it works: renting)
    owners: bannerOwners,   // combine below wooded hills (how it works: listing)
    safety: bannerSafety,   // two harvesters at the end of long stubble rows (how it works: safety)
    browse: bannerBrowse,   // sunset over a ploughed field and a green field (browse)
    fields: bannerFields,   // tractor and trailer between a green and a golden field (home: machine types)
} satisfies Record<string, StaticImageData>;

/** One photograph per machine type on the home page, keyed by the /browse category id. */
export const MACHINE_PHOTOS: Record<string, StaticImageData> = {
    'tractor': tractor,
    'combine-harvester': harvester,
    'rotavator': rotavator,
    'boom-sprayer': sprayer,
    'seed-drill': seedDrill,
    'thresher': thresher,
    'water-pump': waterPump,
    'power-tiller': powerTiller,
};

export type PhotoCredit = {
    image: StaticImageData;
    usedFor: string;
    title: string;
    author: string;
    license: string;
    licenseUrl: string;
    source: string;
};

/**
 * The machine photographs are freely licensed works by the photographers named here.
 * CC BY and CC BY-SA require this attribution; /credits lists it. All were cropped and resized.
 */
export const PHOTO_CREDITS: PhotoCredit[] = [
    {
        image: tractor, usedFor: 'Tractor',
        title: 'Tractor ploughing field 2', author: 'abhiriksh',
        license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
        source: 'https://commons.wikimedia.org/wiki/File:Tractor_ploughing_field_2.jpg',
    },
    {
        image: harvester, usedFor: 'Combine harvester',
        title: 'Grain Harvesting Machine', author: 'Fotokannan',
        license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        source: 'https://commons.wikimedia.org/wiki/File:Grain_Harvesting_Machine.JPG',
    },
    {
        image: rotavator, usedFor: 'Rotavator',
        title: 'Farmer in Chinawal ploughing field by using tractor 2', author: 'abhiriksh',
        license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
        source: 'https://commons.wikimedia.org/wiki/File:Farmer_in_Chinawal_ploughing_field_by_using_tractor_2.jpg',
    },
    {
        image: sprayer, usedFor: 'Sprayer',
        title: 'Tractor Fertilize Field Pesticide And Insecticide', author: 'aqua.mech',
        license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
        source: 'https://www.flickr.com/photos/137169575@N04/24443679794',
    },
    {
        image: seedDrill, usedFor: 'Seed drill',
        title: 'Seed Drilling near Melton Ross', author: 'D H Wright',
        license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
        source: 'https://www.flickr.com/photos/59521130@N00/8167834328',
    },
    {
        image: thresher, usedFor: 'Thresher',
        title: 'Threshing mustard with thresher in India', author: 'Mulkh Singh',
        license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        source: 'https://commons.wikimedia.org/wiki/File:Threshing_mustard_with_thresher_in_India.jpg',
    },
    {
        image: waterPump, usedFor: 'Water pump',
        title: 'Agricultural irrigation pump set with borewell, Vrindavan, Uttar Pradesh, India', author: 'Gannu03',
        license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        source: 'https://commons.wikimedia.org/wiki/File:Agricultural_irrigation_pump_set_with_borewell,_Vrindavan,_Uttar_Pradesh,_India.jpg',
    },
    {
        image: powerTiller, usedFor: 'Power tiller',
        title: 'Mitsubishi Shakti Power Tiller, Coorg', author: 'Timothy A. Gonsalves',
        license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        source: 'https://commons.wikimedia.org/wiki/File:Mitsubishi_Shakti_Power_Tiller_Coorg_Feb24_A7C_09418.jpg',
    },
];
