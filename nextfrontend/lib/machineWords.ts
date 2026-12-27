/**
 * Finds which kind of machine a spoken or typed phrase is about, in any of the app's languages.
 *
 * Used by voice search on the home page while the Farm Assistant is switched off: "నాకు ట్రాక్టర్ కావాలి" or
 * "मुझे रोटावेटर चाहिए" opens /browse filtered to that machine. The words come from the app's own translations
 * (messages/*.json, "equipment.*") plus the loanwords farmers actually say.
 *
 * Speech recognisers spell the same word in slightly different ways ("రోటవేటర్" or "రొటావేటర్"), and Indian
 * languages add endings ("ట్రాక్టర్‌ని", "டிராக்டரை"). So words are compared by their consonants only, and a word
 * of four or more consonants also matches when the spoken word starts with it.
 */

const WORDS: Record<string, string[]> = {
    tractor: [
        'tractor', 'ट्रैक्टर', 'ट्रॅक्टर', 'ట్రాక్టర్', 'டிராக்டர்', 'ಟ್ರ್ಯಾಕ್ಟರ್', 'ಟ್ರಾಕ್ಟರ್', 'ട്രാക്ടർ', 'ট্র্যাক্টর', 'ট্রাক্টর',
        'ટ્રૅક્ટર', 'ਟਰੈਕਟਰ', 'ଟ୍ରାକ୍ଟର',
    ],
    'combine-harvester': [
        'harvester', 'combine', 'हार्वेस्टर', 'कंबाइन','హార్వెస్టర్', 'కంబైన్', 'ஹார்வெஸ்டர்', 'ಹಾರ್ವೆಸ್ಟರ್', 'ഹാർവസ്റ്റർ',
        'হার্ভেস্টার', 'હાર્વેસ્ટર', 'ਹਾਰਵੈਸਟਰ', 'ਕੰਬਾਈਨ',
    ],
    rotavator: [
        'rotavator', 'rotovator', 'रोटावेटर', 'रोटाव्हेटर', 'రొటావేటర్', 'ரோட்டவேட்டர்', 'ರೊಟಾವೇಟರ್', 'റൊട്ടവേറ്റർ', 'রোটাভেটার',
        'રોટાવેટર', 'ਰੋਟਾਵੇਟਰ',
    ],
    'boom-sprayer': ['sprayer', 'स्प्रेयर', 'స్ప్రేయర్', 'ஸ்பிரேயர்', 'ಸ್ಪ್ರೇಯರ್', 'സ്പ്രേയർ', 'স্প্রেয়ার', 'સ્પ્રેયર', 'ਸਪਰੇਅਰ'],
    'seed-drill': [
        'seed drill', 'seeder', 'सीड ड्रिल', 'సీడ్ డ్రిల్', 'விதை துரப்பணம்', 'ಬೀಜ ಚಾಲಕ', 'സീഡ് ഡ്രിൽ', 'সীড ড্রিল', 'સીડ ડ્રિલ',
        'ਸੀਡ ਡ੍ਰਿਲ',
    ],
    'power-tiller': ['tiller', 'टिलर', 'టిల్లర్', 'டில்லர்', 'ಟಿಲ್ಲರ್', 'ടില്ലർ', 'টিলার', 'ટિલર', 'ਟਿਲਰ'],
    thresher: ['thresher', 'थ्रेशर', 'త్రెషర్', 'ಥ್ರೆಶರ್', 'ത്രഷർ', 'থ্রেশার', 'થ્રેશર', 'ਥ੍ਰੈਸ਼ਰ', 'நெல் அடிக்கும் இயந்திரம்'],
    'water-pump': [
        'pump', 'वॉटर पंप', 'पंप', 'వాటర్ పంప్', 'పంప్', 'పంపు', 'நீர் பம்ப்', 'பம்ப்', 'ನೀರು ಪಂಪ್', 'ಪಂಪ್', 'വാട്ടർ പമ്പ്', 'പമ്പ്',
        'ওয়াটার পাম্প', 'পাম্প', 'વૉટર પંપ', 'પંપ', 'ਵਾਟਰ ਪੰਪ', 'ਪੰਪ',
    ],
    reaper: ['reaper', 'रीपर', 'రీపర్', 'அறுவடை இயந்திரம்', 'ರೀಪರ್', 'റീപ്പർ', 'রিপার', 'રીપર', 'ਰੀਪਰ'],
    cultivator: ['cultivator', 'कल्टीवेटर', 'కల్టివేటర్', 'கல்டிவேட்டர்', 'ಕಲ್ಟಿವೇಟರ್', 'കൾട്ടിവേറ്റർ', 'কাল্টিভেটার', 'કૉલ્ટિવેટર', 'ਕਲਟੀਵੇਟਰ'],
    'disc-plough': ['plough', 'plow', 'हल', 'నాగలి', 'கலப்பை', 'ನೇಗಿಲು', 'കലപ്പ', 'नांगर', 'লাঙল', 'હળ', 'ਹਲ'],
    transport: ['trolley', 'trailer', 'transport', 'ट्रॉली', 'ట్రాలీ', 'டிராலி', 'ಟ್ರಾಲಿ', 'ട്രോളി', 'ট্রলি', 'ટ્રોલી', 'ਟਰਾਲੀ'],
    'power-equipment': ['generator', 'जनरेटर', 'జనరేటర్', 'ஜெனரேட்டர்', 'ಜನರೇಟರ್', 'ജനറേറ്റർ', 'জেনারেটর', 'જનરેટર', 'ਜਨਰੇਟਰ'],
    storage: ['storage', 'godown', 'cold storage', 'गोदाम', 'గోదాం', 'குடோன்', 'ಗೋದಾಮು', 'ഗോഡൗൺ', 'গুদাম', 'ગોડાઉન', 'ਗੋਦਾਮ'],
};

const MALAYALAM_CHILLU: Record<string, string> = { 'ൺ': 'ണ', 'ൻ': 'ന', 'ർ': 'ര', 'ൽ': 'ല', 'ൾ': 'ള', 'ൿ': 'ക' };

/** One word reduced to its consonants: vowel signs, virama, nukta and joiners dropped; Latin lower-cased. */
function skeleton(word: string): string {
    let out = '';
    for (const ch of word.normalize('NFC').toLowerCase()) {
        const cp = ch.codePointAt(0)!;
        if (cp === 0x200c || cp === 0x200d) continue;
        if (cp >= 0x0900 && cp <= 0x0d7f) {
            const offset = (cp - 0x0900) % 0x80;
            // Vowel signs, virama and nukta sit at the same offsets in every Indian script block.
            if ((offset >= 0x3a && offset <= 0x4f && offset !== 0x3d) || (offset >= 0x51 && offset <= 0x57) || offset === 0x62 || offset === 0x63) continue;
            out += MALAYALAM_CHILLU[ch] ?? ch;
            continue;
        }
        if (/\p{L}|\p{N}/u.test(ch)) out += ch;
    }
    return out;
}

const tokens = (text: string) => text.split(/[\s,.!?।॥;:'"()\-–—/]+/u).map(skeleton).filter(Boolean);

const ENTRIES = Object.entries(WORDS).flatMap(([category, words]) => words.map((w) => ({ category, parts: tokens(w) })));

const partMatches = (spoken: string, part: string) => spoken === part || (part.length >= 4 && spoken.startsWith(part));

/** The machine category the phrase names first, or null. */
export function findMachineCategory(text: string): string | null {
    const spoken = tokens(text);
    let best: { at: number; category: string; length: number } | null = null;
    for (let at = 0; at < spoken.length; at++) {
        for (const { category, parts } of ENTRIES) {
            if (!parts.length || at + parts.length > spoken.length) continue;
            if (!parts.every((p, j) => partMatches(spoken[at + j], p))) continue;
            if (!best || at < best.at || (at === best.at && parts.length > best.length)) best = { at, category, length: parts.length };
        }
        if (best) break;
    }
    return best?.category ?? null;
}

/** True when the phrase is written only in Latin letters, so the normal text search can read it. */
export const isLatinText = (text: string) => !/[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}]/u.test(text);
