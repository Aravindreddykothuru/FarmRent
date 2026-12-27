/**
 * The Farm Assistant's conversation loop on the Claude provider, with Claude replaced by scripted responses.
 * (assistant-gemini.test.js covers the Gemini provider, the default.)
 *
 * What is checked: the request sent to Claude (model, fallbacks, thinking, caching), tools running through
 * FarmRent's own API, thinking blocks going back unchanged, the two-step confirm flow for changes (nothing is
 * changed until the person taps Confirm, and a repeat tap cannot book twice), refusals, server-side fallback
 * history, and the history the client keeps (version reset, trimming, starting over after a rejected history).
 */

process.env.ASSISTANT_PROVIDER = 'claude';
const mockCreate = jest.fn();

jest.mock('@anthropic-ai/sdk', () => {
    class BadRequestError extends Error {}
    function Anthropic() {
        return { beta: { messages: { create: (...args) => mockCreate(...args) } } };
    }
    Anthropic.BadRequestError = BadRequestError;
    return Anthropic;
});
jest.mock('../../lib/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const Anthropic = require('@anthropic-ai/sdk');
const { converse, AssistantError, HISTORY_VERSION } = require('../../lib/assistant/agent');

const MACHINE_ID = '11111111-2222-4333-8444-555555555555';
const BOOKING_ID = '99999999-8888-4777-8666-555555555555';
const CTX = { signedIn: true, role: 'farmer', userId: 'user-1', page: '/', typed: false, speechLang: 'te-IN', appLang: 'te', coords: null };

const thinking = (signature) => ({ type: 'thinking', thinking: '', signature });
const say = (text) => ({ type: 'text', text });
const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
const response = (content, stop_reason = 'end_turn') => ({
    content,
    stop_reason,
    usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
});

/** Queues Claude's responses and keeps a copy of every request as it was sent (the loop keeps mutating its array). */
function scriptClaude(...steps) {
    const sent = [];
    mockCreate.mockImplementation(async (params) => {
        sent.push(structuredClone(params));
        const next = steps.shift();
        if (!next) throw new Error('Claude was called more times than the test expected');
        if (next instanceof Error) throw next;
        return next;
    });
    return sent;
}

function fakeApi(routes = {}) {
    return jest.fn(async (method, path, opts = {}) => {
        const handler = routes[`${method} ${path}`];
        if (!handler) throw Object.assign(new Error(`unexpected ${method} ${path}`), { status: 404 });
        return typeof handler === 'function' ? handler(opts) : handler;
    });
}

const MACHINE = {
    id: MACHINE_ID,
    name: 'Shaktiman Rotavator',
    type: 'rotavator',
    pricing: { baseRatePerDay: 1200 },
    location: { town: 'Tenali', district: 'Guntur', state: 'Andhra Pradesh' },
    ratings: { average: 4.6, count: 12 },
    images: ['https://example.supabase.co/r.jpg'],
};
const QUOTE = {
    days: 2,
    dailyRate: 1200,
    subtotal: 2400,
    serviceFee: 120,
    deposit: 1000,
    deliveryCharge: 0,
    discount: 0,
    total: 2520,
    available: true,
};

beforeEach(() => mockCreate.mockReset());

describe('a question answered with a tool', () => {
    test('searches through the API, sends thinking back unchanged and answers', async () => {
        const sent = scriptClaude(
            response([thinking('sig-1'), use('tu_1', 'search_equipment', { category: 'rotavator', place: 'Tenali' })], 'tool_use'),
            response([say('Tenali lo oka rotavator undi, rojuki 1200 rupayalu.')]),
        );
        const api = fakeApi({ 'GET /machines': [MACHINE] });

        const out = await converse({ state: null, input: 'Tenali daggara rotavator kavali', ctx: CTX, api });

        expect(api).toHaveBeenCalledWith('GET', '/machines', { query: { limit: 40, type: 'rotavator', q: 'Tenali' } });
        expect(out.reply).toBe('Tenali lo oka rotavator undi, rojuki 1200 rupayalu.');
        expect(out.cards).toEqual([
            expect.objectContaining({
                type: 'equipment',
                items: [expect.objectContaining({ id: MACHINE_ID, dailyRate: 1200, place: 'Tenali, Guntur, Andhra Pradesh' })],
            }),
        ]);
        expect(out.action).toBeNull();
        expect(out).not.toHaveProperty('outcome');

        // The request itself.
        const first = sent[0];
        expect(first).toMatchObject({
            model: 'claude-haiku-5-5',
            thinking: { type: 'adaptive' },
            output_config: { effort: 'low' },
            cache_control: { type: 'ephemeral' },
        });
        expect(first).not.toHaveProperty('tool_choice');
        // Haiku 5.5 has no server-side fallback, so none is asked for.
        expect(first).not.toHaveProperty('betas');
        expect(first).not.toHaveProperty('fallbacks');
        expect(first.tools.map((t) => t.name)).toContain('create_booking');
        // The changing facts (date, microphone language) ride in the turn, never in the cached instructions.
        expect(first.system).not.toMatch(/\d{4}-\d{2}-\d{2}/);
        expect(first.messages[0].content[0].text).toMatch(/^<context>\nToday: .*India time/);
        expect(first.messages[0].content[0].text).toContain('Input: spoken, microphone set to Telugu (te-IN)');
        expect(first.messages[0].content[1]).toEqual(say('Tenali daggara rotavator kavali'));

        // Second request: the assistant turn exactly as returned, then the tool result for the same id.
        const second = sent[1].messages;
        expect(second[1]).toEqual({
            role: 'assistant',
            content: [thinking('sig-1'), use('tu_1', 'search_equipment', { category: 'rotavator', place: 'Tenali' })],
        });
        expect(second[2].role).toBe('user');
        expect(second[2].content).toEqual([expect.objectContaining({ type: 'tool_result', tool_use_id: 'tu_1' })]);
        expect(JSON.parse(second[2].content[0].content)).toMatchObject({ found: 1, showing: 1 });

        expect(out.state).toMatchObject({ v: HISTORY_VERSION, pending: null });
        expect(out.state.messages).toHaveLength(4);
    });

    test('bad tool input goes back to Claude as an error, not to the API', async () => {
        const sent = scriptClaude(
            response([use('tu_1', 'get_equipment', { equipment_id: 'tractor-7' })], 'tool_use'),
            response([say('Which machine do you mean?')]),
        );
        const api = fakeApi();

        await converse({ state: null, input: 'details', ctx: CTX, api });

        expect(api).not.toHaveBeenCalled();
        expect(sent[1].messages[2].content[0]).toMatchObject({ tool_use_id: 'tu_1', is_error: true });
        expect(sent[1].messages[2].content[0].content).toMatch(/not a machine id/);
    });

    test('tool results follow the order of the tool calls even when they finish out of order', async () => {
        const sent = scriptClaude(
            response(
                [use('tu_a', 'get_equipment', { equipment_id: MACHINE_ID }), use('tu_b', 'open_page', { page: 'my_bookings' })],
                'tool_use',
            ),
            response([say('Opening your bookings.')]),
        );
        const api = fakeApi({ [`GET /machines/${MACHINE_ID}`]: () => new Promise((r) => setTimeout(() => r(MACHINE), 20)) });

        const out = await converse({ state: null, input: 'show', ctx: CTX, api });

        expect(sent[1].messages[2].content.map((b) => b.tool_use_id)).toEqual(['tu_a', 'tu_b']);
        expect(out.action).toEqual({ type: 'navigate', href: '/bookings' });
    });
});

describe('a booking needs a tap on Confirm', () => {
    const bookInput = {
        equipment_id: MACHINE_ID,
        start_date: '2027-01-04',
        end_date: '2027-01-05',
        delivery_mode: 'pickup',
        payment_method: 'cod',
    };

    async function askToBook(api) {
        scriptClaude(
            response([thinking('sig-1'), use('tu_book', 'create_booking', bookInput)], 'tool_use'),
            response([say('Card lo vivaralu chusi Confirm nokkandi.')]),
        );
        return converse({ state: null, input: 'Rotavator ni Jan 4 nunchi 5 varaku book cheyyi', ctx: CTX, api });
    }

    test('the first request only prepares a card; nothing is booked', async () => {
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });

        const out = await askToBook(api);

        expect(api.mock.calls.map(([m]) => m)).not.toContain('POST');
        expect(out.cards).toEqual([
            expect.objectContaining({
                type: 'confirm',
                kind: 'book',
                confirmId: 'tu_book',
                total: 2520,
                deposit: 1000,
                paymentMethod: 'cod',
                place: 'Tenali, Guntur, Andhra Pradesh',
            }),
        ]);
        expect(out.state.pending).toEqual({ id: 'tu_book', tool: 'create_booking', input: bookInput });
    });

    test('Confirm books it once, with a key that makes a repeated tap harmless', async () => {
        const booking = {
            id: BOOKING_ID,
            machine: { name: 'Shaktiman Rotavator' },
            startDate: '2027-01-04',
            endDate: '2027-01-05',
            status: 'pending',
            totalAmount: 2520,
        };
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE, 'POST /bookings': booking });
        const first = await askToBook(api);

        const sent = scriptClaude(response([say('Booking pampanu. Owner oppukunte meeku telustundi.')]));
        const out = await converse({ state: first.state, confirm: { id: 'tu_book', approve: true }, ctx: CTX, api });

        const posts = api.mock.calls.filter(([m]) => m === 'POST');
        expect(posts).toEqual([['POST', '/bookings', { body: bookInput, idempotencyKey: 'assistant-tu_book' }]]);
        expect(out.outcome).toBe('done');
        expect(out.cards[0]).toMatchObject({ type: 'bookings', items: [expect.objectContaining({ id: BOOKING_ID, status: 'pending' })] });
        expect(out.state.pending).toBeNull();
        const event = sent[0].messages.at(-1).content[1].text;
        expect(event).toMatch(/^App event: the person tapped Confirm and it was done\. Result: /);
        expect(event).toContain(BOOKING_ID);
    });

    test('Cancel changes nothing', async () => {
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });
        const first = await askToBook(api);

        const sent = scriptClaude(response([say('Sare, book cheyyaledu.')]));
        const out = await converse({ state: first.state, confirm: { id: 'tu_book', approve: false }, ctx: CTX, api });

        expect(api.mock.calls.map(([m]) => m)).not.toContain('POST');
        expect(out.outcome).toBe('dismissed');
        expect(sent[0].messages.at(-1).content[1].text).toMatch(/tapped Cancel/);
    });

    test('a refusal from FarmRent is reported as failed, not done', async () => {
        const api = fakeApi({
            'GET /bookings/quote': QUOTE,
            [`GET /machines/${MACHINE_ID}`]: MACHINE,
            'POST /bookings': () => {
                throw Object.assign(new Error('These dates were just booked by someone else'), { status: 409 });
            },
        });
        const first = await askToBook(api);

        const sent = scriptClaude(response([say('Aa tedeelu ippude book ayyayi.')]));
        const out = await converse({ state: first.state, confirm: { id: 'tu_book', approve: true }, ctx: CTX, api });

        expect(out.outcome).toBe('failed');
        expect(sent[0].messages.at(-1).content[1].text).toContain('did not go through: These dates were just booked by someone else');
    });

    test('a second tap on the same card is refused as stale', async () => {
        const api = fakeApi({
            'GET /bookings/quote': QUOTE,
            [`GET /machines/${MACHINE_ID}`]: MACHINE,
            'POST /bookings': { id: BOOKING_ID, status: 'pending' },
        });
        const first = await askToBook(api);
        scriptClaude(response([say('Done.')]));
        const second = await converse({ state: first.state, confirm: { id: 'tu_book', approve: true }, ctx: CTX, api });

        await expect(converse({ state: second.state, confirm: { id: 'tu_book', approve: true }, ctx: CTX, api })).rejects.toMatchObject({
            code: 'STALE',
        });
        expect(api.mock.calls.filter(([m]) => m === 'POST')).toHaveLength(1);
    });

    test('a confirm id the client made up is refused', async () => {
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });
        const first = await askToBook(api);

        const err = await converse({ state: first.state, confirm: { id: 'tu_other', approve: true }, ctx: CTX, api }).catch((e) => e);
        expect(err).toBeInstanceOf(AssistantError);
        expect(err.code).toBe('STALE');
        expect(mockCreate).toHaveBeenCalledTimes(2); // only the two calls from askToBook
    });

    test('speaking again instead of tapping closes the card without changing anything', async () => {
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });
        const first = await askToBook(api);

        const sent = scriptClaude(response([say('Sare.')]));
        const out = await converse({ state: first.state, input: 'vaddu, inkoti chupinchu', ctx: CTX, api });

        const turn = sent[0].messages.at(-1).content;
        expect(turn[1].text).toMatch(/closed without a tap/);
        expect(turn[2]).toEqual(say('vaddu, inkoti chupinchu'));
        expect(out.state.pending).toBeNull();
    });

    test('a visitor who is not signed in is asked to sign in; no card is prepared', async () => {
        const sent = scriptClaude(
            response([use('tu_book', 'create_booking', bookInput)], 'tool_use'),
            response([say('Mundu sign in avvandi.')]),
        );
        const api = fakeApi();

        const out = await converse({ state: null, input: 'book it', ctx: { ...CTX, signedIn: false }, api });

        expect(api).not.toHaveBeenCalled();
        expect(out.cards).toEqual([]);
        expect(out.state.pending).toBeNull();
        expect(sent[1].messages[2].content[0]).toMatchObject({ is_error: true });
    });

    test('only one change waits for a tap at a time', async () => {
        const sent = scriptClaude(
            response(
                [
                    use('tu_1', 'create_booking', bookInput),
                    use('tu_2', 'create_booking', { ...bookInput, start_date: '2027-02-01', end_date: '2027-02-02' }),
                ],
                'tool_use',
            ),
            response([say('Check the card.')]),
        );
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });

        const out = await converse({ state: null, input: 'book both', ctx: CTX, api });

        expect(out.cards.filter((c) => c.type === 'confirm')).toHaveLength(1);
        expect(out.state.pending).toEqual({ id: 'tu_1', tool: 'create_booking', input: bookInput });
        const [r1, r2] = sent[1].messages[2].content;
        expect(r1).not.toHaveProperty('is_error');
        expect(r2).toMatchObject({ tool_use_id: 'tu_2', is_error: true });
    });
});

describe('refusals and fallbacks', () => {
    test('a refusal ends the turn with REFUSED', async () => {
        scriptClaude(response([], 'refusal'));
        const err = await converse({ state: null, input: 'something it declines', ctx: CTX, api: fakeApi() }).catch((e) => e);
        expect(err).toBeInstanceOf(AssistantError);
        expect(err.code).toBe('REFUSED');
    });

    test('after a server-side fallback, only text and the fallback block are kept from before it', async () => {
        const fallback = { type: 'fallback', model: 'claude-opus-4-8' };
        scriptClaude(response([thinking('declined'), say('Chustanu...'), fallback, thinking('sig-2'), say('Ee vaaram varsham ledu.')]));

        const out = await converse({ state: null, input: 'varsham padutunda?', ctx: CTX, api: fakeApi() });

        expect(out.state.messages[1].content).toEqual([say('Chustanu...'), fallback, thinking('sig-2'), say('Ee vaaram varsham ledu.')]);
    });
});

describe('choosing the model', () => {
    afterEach(() => delete process.env.ASSISTANT_MODEL);

    test('an Opus model set through ASSISTANT_MODEL still gets server-side fallbacks', async () => {
        process.env.ASSISTANT_MODEL = 'claude-opus-5-5';
        let agent;
        jest.isolateModules(() => {
            agent = require('../../lib/assistant/agent');
        });
        const sent = scriptClaude(response([say('Hi')]));
        await agent.converse({ state: null, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0]).toMatchObject({ model: 'claude-opus-5-5', betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    });
});

describe('the history the client keeps', () => {
    const exchange = (i) => [
        { role: 'user', content: [say(`<context>\nturn ${i}\n</context>`), say(`question ${i}`)] },
        { role: 'assistant', content: [say(`answer ${i}`)] },
    ];

    test('history held with another model is dropped', async () => {
        const sent = scriptClaude(response([say('Hi')]));
        const other = { v: HISTORY_VERSION.replace('claude-haiku-5-5', 'claude-opus-5-5'), messages: exchange(1), pending: null };
        await converse({ state: other, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0].messages).toHaveLength(1);
    });

    test('history from an older version of the instructions is dropped', async () => {
        const sent = scriptClaude(response([say('Hi')]));
        await converse({ state: { v: 'old', messages: exchange(1), pending: null }, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0].messages).toHaveLength(1);
    });

    test('malformed history is dropped instead of being sent on', async () => {
        const sent = scriptClaude(response([say('Hi')]));
        await converse({
            state: { v: HISTORY_VERSION, messages: [{ role: 'assistant', content: 'starts with me' }], pending: null },
            input: 'hello',
            ctx: CTX,
            api: fakeApi(),
        });
        expect(sent[0].messages).toHaveLength(1);
    });

    test('valid history is continued', async () => {
        const sent = scriptClaude(response([say('Hi again')]));
        await converse({ state: { v: HISTORY_VERSION, messages: exchange(1), pending: null }, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0].messages).toHaveLength(3);
        expect(sent[0].messages[0]).toEqual(exchange(1)[0]);
    });

    test('long conversations drop their oldest exchanges whole', async () => {
        const history = Array.from({ length: 30 }, (_, i) => exchange(i)).flat(); // 60 messages
        scriptClaude(response([say('ok')]));

        const out = await converse({
            state: { v: HISTORY_VERSION, messages: history, pending: null },
            input: 'latest',
            ctx: CTX,
            api: fakeApi(),
        });

        const kept = out.state.messages;
        expect(kept.length).toBeLessThanOrEqual(50);
        expect(kept[0].role).toBe('user');
        expect(kept[0].content[0].text.startsWith('<context>')).toBe(true);
        expect(kept.at(-1)).toEqual({ role: 'assistant', content: [say('ok')] });
    });

    test('a history the API rejects is dropped and the question is asked again on its own', async () => {
        const sent = scriptClaude(new Anthropic.BadRequestError('thinking block no longer valid'), response([say('Fresh answer')]));

        const out = await converse({
            state: { v: HISTORY_VERSION, messages: exchange(1), pending: null },
            input: 'again',
            ctx: CTX,
            api: fakeApi(),
        });

        expect(sent[0].messages).toHaveLength(3);
        expect(sent[1].messages).toHaveLength(1);
        expect(out.reply).toBe('Fresh answer');
        expect(out.state.messages).toHaveLength(2);
    });
});
