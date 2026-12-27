/**
 * Language helpers for the Farm Assistant's voice: which locale to listen in, and which voice to answer with.
 */

/** App language → the locale Chrome's speech recognition and the phone's voices understand. */
export const SPEECH_LOCALES: Record<string, string> = {
    en: 'en-IN',
    hi: 'hi-IN',
    te: 'te-IN',
    ta: 'ta-IN',
    kn: 'kn-IN',
    ml: 'ml-IN',
    mr: 'mr-IN',
    bn: 'bn-IN',
    gu: 'gu-IN',
    pa: 'pa-IN',
    or: 'or-IN',
    raj: 'hi-IN',
};

export const speechLocaleFor = (lang: string | undefined | null) => SPEECH_LOCALES[lang ?? ''] ?? 'en-IN';

// Unicode blocks of the scripts Indian languages are written in. Devanagari is shared by Hindi and Marathi.
const SCRIPTS: { locale: string; from: number; to: number }[] = [
    { locale: 'hi-IN', from: 0x0900, to: 0x097f },
    { locale: 'bn-IN', from: 0x0980, to: 0x09ff },
    { locale: 'pa-IN', from: 0x0a00, to: 0x0a7f },
    { locale: 'gu-IN', from: 0x0a80, to: 0x0aff },
    { locale: 'or-IN', from: 0x0b00, to: 0x0b7f },
    { locale: 'ta-IN', from: 0x0b80, to: 0x0bff },
    { locale: 'te-IN', from: 0x0c00, to: 0x0c7f },
    { locale: 'kn-IN', from: 0x0c80, to: 0x0cff },
    { locale: 'ml-IN', from: 0x0d00, to: 0x0d7f },
];

/**
 * The locale a piece of text is written in, judged by its script. Text in Devanagari is Marathi when the hint
 * says so and Hindi otherwise. Latin letters count as English, even for Hindi written in English letters, since
 * an English voice reads those best.
 */
export function localeOfText(text: string, hint?: string): string {
    const counts = new Map<string, number>();
    let latin = 0;
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 0;
        if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) {
            latin += 1;
            continue;
        }
        const script = SCRIPTS.find((s) => code >= s.from && code <= s.to);
        if (script) counts.set(script.locale, (counts.get(script.locale) ?? 0) + 1);
    }
    let best = 'en-IN';
    let bestCount = latin;
    for (const [locale, count] of counts) {
        if (count > bestCount) {
            best = locale;
            bestCount = count;
        }
    }
    if (best === 'hi-IN' && hint === 'mr-IN') return 'mr-IN';
    return best;
}

/** True when the text is mostly in one of the Indian scripts (not Latin letters). */
export const isIndicScript = (text: string) => localeOfText(text) !== 'en-IN';

/** Text as it should be spoken: no markdown marks, emoji or links. */
export function speakable(text: string): string {
    return text
        .replace(/https?:\/\/\S+/g, '')
        .replace(/[*_#`>|~]/g, '')
        .replace(/\p{Extended_Pictographic}/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Splits text into pieces short enough for the phone's speech engine; Chrome stops reading a long utterance
 * part-way. Breaks after sentence ends (including the Devanagari danda), then at commas if still long.
 */
export function speechChunks(text: string, max = 180): string[] {
    const sentences = text.match(/[^.!?।॥\n]+[.!?।॥]*\s*/g) ?? [text];
    const chunks: string[] = [];
    for (const sentence of sentences) {
        const s = sentence.trim();
        if (!s) continue;
        if (s.length <= max) {
            chunks.push(s);
            continue;
        }
        let current = '';
        for (const part of s.split(/(?<=,)\s*/)) {
            if ((current + ' ' + part).trim().length > max && current) {
                chunks.push(current.trim());
                current = part;
            } else {
                current = `${current} ${part}`;
            }
        }
        if (current.trim()) chunks.push(current.trim());
    }
    return chunks;
}
