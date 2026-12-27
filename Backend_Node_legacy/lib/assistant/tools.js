'use strict';

/**
 * Tools the Farm Assistant can use.
 *
 * Every tool works through FarmRent's own API, called as the signed-in person (see makeApiCaller in
 * routes/assistant.js), so the assistant can never do more than that person could do in the app, and every rule
 * the API enforces (roles, ownership, date checks, rate limits) applies unchanged.
 *
 * Tools that change something (book, cancel, accept or decline a request) are "gated": calling one only prepares
 * a confirmation card. The change is made later by `execute`, and only after the person taps Confirm.
 */
const { z } = require('zod');

const CATEGORIES = [
    'tractor',
    'combine-harvester',
    'rotavator',
    'boom-sprayer',
    'seed-drill',
    'power-tiller',
    'thresher',
    'water-pump',
    'reaper',
    'cultivator',
    'disc-plough',
    'transport',
    'power-equipment',
    'livestock',
    'storage',
];

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const machineId = z.string().regex(ID_RE, 'not a machine id from a search result').describe('Machine id from search_equipment');
const bookingId = z.string().regex(ID_RE, 'not a booking id from list_my_bookings').describe('Booking id from list_my_bookings');
const isoDate = (what) =>
    z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD')
        .describe(`${what} as YYYY-MM-DD (India time)`);

const PAGES = {
    home: () => '/',
    browse: (i) => {
        const params = new URLSearchParams();
        if (i.category) params.set('category', i.category);
        if (i.keywords) params.set('q', i.keywords);
        const qs = params.toString();
        return `/browse${qs ? `?${qs}` : ''}`;
    },
    equipment: (i) => (i.equipment_id ? `/equipment/${i.equipment_id}` : null),
    book: (i) => (i.equipment_id ? `/book/${i.equipment_id}` : null),
    my_bookings: () => '/bookings',
    booking: (i) => (i.booking_id ? `/bookings/${i.booking_id}` : null),
    dashboard: () => '/dashboard',
    add_equipment: () => '/add-equipment',
    profile: () => '/dashboard/profile',
    notifications: () => '/notifications',
    wishlist: () => '/wishlist',
    how_it_works: () => '/how-it-works',
    login: () => '/login',
    register: () => '/register',
};

// ── Shaping API data for the model (short) and for the app's cards ───────────

const imageUrl = (img) => (typeof img === 'string' ? img : img?.url || null);
const placeOf = (loc = {}) => [loc.village || loc.town, loc.district, loc.state].filter(Boolean).join(', ');
const rateOf = (m) => Number(m?.pricing?.baseRatePerDay) || 0;
const clip = (text, max) => (text && text.length > max ? `${text.slice(0, max - 1)}…` : text || '');

function machineBrief(m) {
    return {
        id: m.id,
        name: m.name,
        category: m.type,
        daily_rate_rupees: rateOf(m),
        operator_included: Boolean(m.pricing?.operatorIncluded),
        place: placeOf(m.location),
        rating: m.ratings?.count ? m.ratings.average : null,
        reviews: m.ratings?.count || 0,
    };
}

function machineCardItem(m) {
    return {
        id: m.id,
        name: m.name,
        category: m.type,
        dailyRate: rateOf(m),
        place: placeOf(m.location),
        image: imageUrl(m.images?.[0]),
        rating: m.ratings?.count ? m.ratings.average : null,
    };
}

function bookingBrief(b, { asOwner = false } = {}) {
    return {
        id: b.id,
        machine: b.machine?.name || b.equipment?.name || null,
        start_date: b.startDate || b.start_date,
        end_date: b.endDate || b.end_date,
        days: b.totalDays ?? b.total_days ?? null,
        status: b.status,
        total_rupees: b.totalAmount ?? b.total_amount ?? null,
        payment: b.paymentMethod || null,
        ...(asOwner ? { renter: b.farmerName || null } : {}),
    };
}

function bookingCardItem(b, { asOwner = false } = {}) {
    return {
        id: b.id,
        machine: b.machine?.name || b.equipment?.name || '',
        startDate: b.startDate || b.start_date,
        endDate: b.endDate || b.end_date,
        status: b.status,
        total: b.totalAmount ?? b.total_amount ?? null,
        ...(asOwner ? { renter: b.farmerName || null } : {}),
    };
}

function quoteBrief(q) {
    return {
        available: Boolean(q.available),
        days: q.days,
        daily_rate_rupees: q.dailyRate,
        rent_rupees: q.subtotal,
        service_fee_rupees: q.serviceFee,
        delivery_charge_rupees: q.deliveryCharge,
        discount_rupees: q.discount,
        refundable_deposit_rupees: q.deposit,
        total_rupees: q.total,
    };
}

const matchesWords = (m, words) => {
    const haystack = `${m.name} ${m.brand || ''} ${m.description || ''} ${m.type}`.toLowerCase();
    return words
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .some((w) => haystack.includes(w));
};

// Open-Meteo weather codes, in words the model can translate.
function skyOf(code) {
    const c = Number(code);
    if (c === 0) return 'clear sky';
    if (c >= 1 && c <= 3) return 'partly cloudy';
    if (c === 45 || c === 48) return 'fog';
    if (c >= 51 && c <= 57) return 'drizzle';
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
    if (c >= 71 && c <= 77) return 'snow';
    if (c >= 95) return 'thunderstorm';
    return 'overcast';
}

async function geocode(place) {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.search = new URLSearchParams({ name: place, count: '1', language: 'en', format: 'json', countryCode: 'IN' }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('The place lookup service is not answering right now.');
    const hit = (await res.json())?.results?.[0];
    if (!hit) throw new Error(`Could not find a place called "${place}" in India. Ask for a nearby town or the district.`);
    return { lat: hit.latitude, lng: hit.longitude, label: [hit.name, hit.admin2, hit.admin1].filter(Boolean).join(', ') };
}

async function priceFor(api, input) {
    const query = {
        equipment_id: input.equipment_id,
        start_date: input.start_date,
        end_date: input.end_date,
        delivery_mode: input.delivery_mode || 'pickup',
    };
    const [quote, machine] = await Promise.all([
        api('GET', '/bookings/quote', { query }),
        api('GET', `/machines/${input.equipment_id}`).catch(() => null),
    ]);
    return { quote, machine };
}

// ── Tool definitions ──────────────────────────────────────────────────────────

const TOOLS = [
    {
        name: 'search_equipment',
        description:
            'Find machines listed for rent on FarmRent. Returns up to 8 machines with id, name, category, daily rate in rupees, place and rating; the app shows them to the person as cards.',
        schema: z.object({
            category: z.enum(CATEGORIES).optional().describe('Kind of machine, if the person named one'),
            keywords: z
                .string()
                .max(80)
                .optional()
                .describe('Other words to match in English, such as a brand or model ("Mahindra 575") or "with operator"'),
            place: z.string().max(80).optional().describe('Village, town or district the person named, in English letters'),
            max_daily_rate: z.number().positive().optional().describe('Highest daily rate in rupees the person will pay'),
        }),
        async run(input, { api }) {
            const query = { limit: 40 };
            if (input.category) query.type = input.category;
            if (input.place || input.keywords) query.q = input.place || input.keywords;
            let machines = await api('GET', '/machines', { query });
            machines = Array.isArray(machines) ? machines : [];

            let note;
            if (input.place && input.keywords) {
                const narrowed = machines.filter((m) => matchesWords(m, input.keywords));
                if (narrowed.length) machines = narrowed;
                else if (machines.length)
                    note = `Nothing in ${input.place} matched "${input.keywords}"; these are the other machines there.`;
            }
            if (input.max_daily_rate) machines = machines.filter((m) => rateOf(m) <= input.max_daily_rate);

            const shown = machines.slice(0, 8);
            return {
                result: { found: machines.length, showing: shown.length, ...(note ? { note } : {}), machines: shown.map(machineBrief) },
                card: shown.length ? { type: 'equipment', items: shown.map(machineCardItem) } : null,
            };
        },
    },
    {
        name: 'get_equipment',
        description: 'Details of one machine: owner description, rates, deposit, whether an operator comes with it, features and rating.',
        schema: z.object({ equipment_id: machineId }),
        async run(input, { api }) {
            const m = await api('GET', `/machines/${input.equipment_id}`);
            return {
                result: {
                    ...machineBrief(m),
                    brand: m.brand || null,
                    status: m.status,
                    description: clip(m.description, 500),
                    weekly_rate_rupees: m.pricing?.weeklyRate ?? null,
                    monthly_rate_rupees: m.pricing?.monthlyRate ?? null,
                    refundable_deposit_rupees: m.pricing?.securityDeposit ?? 0,
                    features: (m.features || []).slice(0, 8),
                    power_hp: m.specifications?.power ?? null,
                    year: m.specifications?.year ?? null,
                },
                card: { type: 'equipment', items: [machineCardItem(m)] },
            };
        },
    },
    {
        name: 'check_booking_price',
        description:
            'Exact price for renting a machine for given dates, and whether those dates are free. Use before create_booking and tell the person the total.',
        schema: z.object({
            equipment_id: machineId,
            start_date: isoDate('First day of the rental'),
            end_date: isoDate('Last day of the rental'),
            delivery_mode: z
                .enum(['pickup', 'delivery'])
                .optional()
                .describe('"delivery" if the owner should bring it to the field; default pickup'),
        }),
        async run(input, { api }) {
            const { quote, machine } = await priceFor(api, input);
            return {
                result: { machine: machine?.name || null, start_date: input.start_date, end_date: input.end_date, ...quoteBrief(quote) },
                card: {
                    type: 'quote',
                    equipmentId: input.equipment_id,
                    machine: machine?.name || '',
                    startDate: input.start_date,
                    endDate: input.end_date,
                    days: quote.days,
                    total: quote.total,
                    deposit: quote.deposit,
                    available: Boolean(quote.available),
                },
            };
        },
    },
    {
        name: 'list_my_bookings',
        description:
            'The signed-in person\'s bookings. as "renter" lists machines they rented; as "owner" lists requests to rent their machines.',
        needsAuth: true,
        schema: z.object({
            as: z.enum(['renter', 'owner']).optional().describe('Default renter'),
            status: z
                .enum(['pending', 'confirmed', 'in_progress', 'return_pending', 'completed', 'cancelled', 'rejected'])
                .optional()
                .describe('Only bookings in this state. pending means waiting for the owner to accept'),
        }),
        async run(input, { api }) {
            const asOwner = input.as === 'owner';
            const query = { limit: 10, ...(input.status ? { status: input.status } : {}) };
            const data = await api('GET', asOwner ? '/bookings/incoming' : '/bookings/my', { query });
            const bookings = data?.bookings || [];
            return {
                result: { total: data?.total ?? bookings.length, bookings: bookings.map((b) => bookingBrief(b, { asOwner })) },
                card: bookings.length
                    ? { type: 'bookings', role: asOwner ? 'owner' : 'renter', items: bookings.map((b) => bookingCardItem(b, { asOwner })) }
                    : null,
            };
        },
    },
    {
        name: 'create_booking',
        description:
            'Request to rent a machine for dates. The app first shows the person a confirmation card; the request is sent to the owner only after they tap Confirm.',
        needsAuth: true,
        gated: true,
        schema: z.object({
            equipment_id: machineId,
            start_date: isoDate('First day of the rental'),
            end_date: isoDate('Last day of the rental'),
            delivery_mode: z
                .enum(['pickup', 'delivery'])
                .describe('"pickup" if the person collects it, "delivery" if the owner brings it to the field'),
            field_address: z.string().max(300).optional().describe('Where to deliver; needed for delivery'),
            payment_method: z
                .enum(['cod', 'razorpay'])
                .describe('"cod" pay the owner at handover (cash or UPI); "razorpay" pay online in the app'),
            notes: z.string().max(300).optional().describe('Anything the owner should know'),
        }),
        async prepare(input, { api }) {
            if (input.delivery_mode === 'delivery' && !input.field_address) {
                throw new Error('For delivery the owner needs the field address. Ask the person for the village and a landmark.');
            }
            const { quote, machine } = await priceFor(api, input);
            if (!quote.available)
                throw new Error('Those dates are already booked for this machine. Suggest other dates or another machine.');
            return {
                summary: { machine: machine?.name || null, start_date: input.start_date, end_date: input.end_date, ...quoteBrief(quote) },
                card: {
                    type: 'confirm',
                    kind: 'book',
                    machine: machine?.name || '',
                    place: placeOf(machine?.location),
                    startDate: input.start_date,
                    endDate: input.end_date,
                    days: quote.days,
                    total: quote.total,
                    deposit: quote.deposit,
                    paymentMethod: input.payment_method,
                    deliveryMode: input.delivery_mode,
                },
            };
        },
        async execute(input, { api, idempotencyKey }) {
            const body = {
                equipment_id: input.equipment_id,
                start_date: input.start_date,
                end_date: input.end_date,
                delivery_mode: input.delivery_mode,
                payment_method: input.payment_method,
                ...(input.field_address ? { field_address: input.field_address } : {}),
                ...(input.notes ? { notes: input.notes } : {}),
            };
            const booking = await api('POST', '/bookings', { body, idempotencyKey });
            return {
                result: {
                    done: true,
                    ...bookingBrief(booking),
                    next: 'The owner must accept the request; the person gets a notification when they do.',
                },
                card: { type: 'bookings', role: 'renter', items: [bookingCardItem(booking)] },
            };
        },
    },
    {
        name: 'cancel_booking',
        description:
            "Cancel one of the person's bookings. The app shows a confirmation card first; it is cancelled only after they tap Confirm.",
        needsAuth: true,
        gated: true,
        schema: z.object({
            booking_id: bookingId,
            reason: z.string().max(300).optional().describe("Why, in the person's words, if they said"),
        }),
        async prepare(input, { api }) {
            const b = await api('GET', `/bookings/${input.booking_id}`);
            if (['cancelled', 'completed', 'rejected'].includes(b.status)) {
                throw new Error(`This booking is already ${b.status}, so it cannot be cancelled.`);
            }
            return {
                summary: bookingBrief(b),
                card: { type: 'confirm', kind: 'cancel', ...bookingCardItem(b) },
            };
        },
        async execute(input, { api }) {
            const b = await api('PATCH', `/bookings/${input.booking_id}/cancel`, { body: input.reason ? { reason: input.reason } : {} });
            return {
                result: { done: true, ...bookingBrief(b), refund: b.refund ?? null },
                card: { type: 'bookings', role: 'renter', items: [bookingCardItem(b)] },
            };
        },
    },
    {
        name: 'respond_to_booking_request',
        description:
            'For machine owners: accept or decline a pending rental request for their machine. The app shows a confirmation card first; nothing changes until they tap Confirm.',
        needsAuth: true,
        gated: true,
        schema: z.object({
            booking_id: bookingId,
            decision: z.enum(['accept', 'decline']),
            reason: z.string().max(300).optional().describe('Reason for declining, if the person gave one'),
        }),
        async prepare(input, { api, ctx }) {
            const b = await api('GET', `/bookings/${input.booking_id}`);
            if (b.owner_id && ctx.userId && b.owner_id !== ctx.userId) {
                throw new Error('Only the owner of this machine can accept or decline the request.');
            }
            if (b.status !== 'pending') throw new Error(`This request is ${b.status}, not waiting for an answer.`);
            return {
                summary: bookingBrief(b, { asOwner: true }),
                card: { type: 'confirm', kind: input.decision, ...bookingCardItem(b, { asOwner: true }) },
            };
        },
        async execute(input, { api }) {
            const path = `/bookings/${input.booking_id}/${input.decision === 'accept' ? 'accept' : 'reject'}`;
            const b = await api('PATCH', path, { body: input.decision === 'decline' && input.reason ? { reason: input.reason } : {} });
            return {
                result: { done: true, ...bookingBrief(b, { asOwner: true }) },
                card: { type: 'bookings', role: 'owner', items: [bookingCardItem(b, { asOwner: true })] },
            };
        },
    },
    {
        name: 'get_weather',
        description:
            "Current weather and the next 5 days for a place in India, with a farm-work tip. Without a place, uses the phone's location when the person has shared it.",
        schema: z.object({
            place: z.string().max(80).optional().describe('Village, town or district in English letters'),
        }),
        async run(input, { api, ctx }) {
            let where;
            if (input.place) where = await geocode(input.place);
            else if (ctx.coords) where = { ...ctx.coords, label: 'your location' };
            else throw new Error("No place given and the phone's location is not shared. Ask which village or town.");

            const w = await api('GET', '/weather', { query: { lat: where.lat, lng: where.lng } });
            const days = (w.daily?.time || []).slice(0, 5).map((date, i) => ({
                date,
                sky: skyOf(w.daily.weatherCodes?.[i]),
                max_c: w.daily.tempMax?.[i],
                min_c: w.daily.tempMin?.[i],
                rain_mm: w.daily.precipitation?.[i],
            }));
            return {
                result: {
                    place: where.label,
                    now: {
                        sky: skyOf(w.current?.weatherCode),
                        temperature_c: w.current?.temp,
                        humidity_percent: w.current?.humidity,
                        wind_kmh: w.current?.windSpeed,
                        farm_tip: w.current?.farmingTip || null,
                        alert: w.current?.alert || null,
                    },
                    next_days: days,
                },
                card: {
                    type: 'weather',
                    place: where.label,
                    temp: w.current?.temp ?? null,
                    sky: skyOf(w.current?.weatherCode),
                    humidity: w.current?.humidity ?? null,
                    wind: w.current?.windSpeed ?? null,
                    days: days.map((d) => ({ date: d.date, sky: d.sky, max: d.max_c, min: d.min_c, rain: d.rain_mm })),
                },
            };
        },
    },
    {
        name: 'open_page',
        description: "Open a page of the FarmRent app on the person's screen.",
        schema: z.object({
            page: z.enum(Object.keys(PAGES)),
            equipment_id: machineId.optional().describe('For the equipment and book pages'),
            booking_id: bookingId.optional().describe('For the booking page'),
            category: z.enum(CATEGORIES).optional().describe('For the browse page'),
            keywords: z.string().max(80).optional().describe('Search words for the browse page'),
        }),
        async run(input) {
            const href = PAGES[input.page](input);
            if (!href) throw new Error(`The ${input.page} page needs an id from a search or booking list.`);
            return { result: { opened: input.page }, action: { type: 'navigate', href } };
        },
    },
];

const TOOLS_BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

/** JSON schemas for the API request. Built once, in a fixed order: the tool list is part of the cached prefix. */
const TOOL_DEFINITIONS = TOOLS.map((t) => {
    const { $schema: _dropped, ...inputSchema } = z.toJSONSchema(t.schema);
    return { name: t.name, description: t.description, input_schema: { ...inputSchema, additionalProperties: false } };
});

module.exports = { TOOLS_BY_NAME, TOOL_DEFINITIONS, CATEGORIES };
