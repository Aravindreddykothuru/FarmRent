/**
 * The Farm Assistant on Gemini (the default provider), with Google's SDK replaced by scripted responses.
 *
 * What is checked: the request sent to Gemini (model, instructions, tools, thinking level), the model's turns going
 * back unchanged with their thought signatures, function responses in call order, the two-step confirm flow,
 * declined answers, errors from the service, and which provider is chosen from the settings.
 */

process.env.ASSISTANT_PROVIDER = 'gemini';
delete process.env.ASSISTANT_MODEL;
delete process.env.ASSISTANT_EFFORT;

const mockGenerate = jest.fn();

jest.mock('@google/genai', () => {
    const actual = jest.requireActual('@google/genai');
    return {
        ApiError: actual.ApiError,
        GoogleGenAI: jest.fn(function GoogleGenAI() {
            return { models: { generateContent: (...args) => mockGenerate(...args) } };
        }),
    };
});
jest.mock('../../lib/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const { ApiError, GoogleGenAI } = require('@google/genai');
const { converse, isConfigured, pickProvider, AssistantError, ModelError, HISTORY_VERSION } = require('../../lib/assistant/agent');
const { SYSTEM_PROMPT } = require('../../lib/assistant/prompt');

const MACHINE_ID = '11111111-2222-4333-8444-555555555555';
const BOOKING_ID = '99999999-8888-4777-8666-555555555555';
const CTX = { signedIn: true, role: 'farmer', userId: 'user-1', page: '/', typed: false, speechLang: 'te-IN', appLang: 'te', coords: null };

const reply = (parts, finishReason = 'STOP') => ({
    candidates: [{ content: { role: 'model', parts }, finishReason }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5 },
});
const call = (name, args, extra = {}) => ({ functionCall: { name, args, ...extra } });
const signed = (part, thoughtSignature) => ({ ...part, thoughtSignature });
const say = (text) => ({ text });

/** Queues Gemini's responses and keeps a copy of every request as it was sent (the loop keeps mutating its array). */
function scriptGemini(...steps) {
    const sent = [];
    mockGenerate.mockImplementation(async (params) => {
        sent.push(structuredClone(params));
        const next = steps.shift();
        if (!next) throw new Error('Gemini was called more times than the test expected');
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
const QUOTE = { days: 2, dailyRate: 1200, subtotal: 2400, serviceFee: 120, deposit: 1000, deliveryCharge: 0, total: 2520, available: true };

beforeEach(() => mockGenerate.mockReset());

describe('a question answered with a tool', () => {
    test('searches through the API, sends the model turn back with its signature, and answers', async () => {
        const sent = scriptGemini(
            reply([signed(call('search_equipment', { category: 'rotavator', place: 'Tenali' }), 'sig-1')]),
            reply([say('Tenali lo oka rotavator undi, '), say('rojuki 1200 rupayalu.')]),
        );
        const api = fakeApi({ 'GET /machines': [MACHINE] });

        const out = await converse({ state: null, input: 'Tenali daggara rotavator kavali', ctx: CTX, api });

        expect(GoogleGenAI).toHaveBeenCalledWith(
            expect.objectContaining({ httpOptions: { timeout: 45_000, retryOptions: { attempts: 2 } } }),
        );
        expect(api).toHaveBeenCalledWith('GET', '/machines', { query: { limit: 40, type: 'rotavator', q: 'Tenali' } });
        expect(out.reply).toBe('Tenali lo oka rotavator undi, rojuki 1200 rupayalu.');
        expect(out.cards).toEqual([expect.objectContaining({ type: 'equipment' })]);

        // The request itself.
        const first = sent[0];
        expect(first.model).toBe('gemini-3.5-flash-lite');
        expect(first.config).toMatchObject({
            systemInstruction: SYSTEM_PROMPT,
            automaticFunctionCalling: { disable: true },
            thinkingConfig: { thinkingLevel: 'LOW' },
            maxOutputTokens: 8192,
        });
        expect(first.config.tools[0].functionDeclarations.map((d) => d.name)).toContain('create_booking');
        // The changing facts (date, microphone language) ride in the turn, never in the instructions.
        expect(first.config.systemInstruction).not.toMatch(/\d{4}-\d{2}-\d{2}/);
        expect(first.contents).toEqual([
            {
                role: 'user',
                parts: [{ text: expect.stringMatching(/^<context>\nToday: .*India time/) }, say('Tenali daggara rotavator kavali')],
            },
        ]);
        expect(first.contents[0].parts[0].text).toContain('Input: spoken, microphone set to Telugu (te-IN)');

        // Second request: the model turn exactly as returned, then the function response for it.
        const second = sent[1].contents;
        expect(second[1]).toEqual({
            role: 'model',
            parts: [signed(call('search_equipment', { category: 'rotavator', place: 'Tenali' }), 'sig-1')],
        });
        expect(second[2]).toEqual({
            role: 'user',
            parts: [
                { functionResponse: { name: 'search_equipment', response: { output: expect.objectContaining({ found: 1, showing: 1 }) } } },
            ],
        });

        expect(out.state).toMatchObject({ v: HISTORY_VERSION, pending: null });
        expect(HISTORY_VERSION).toContain('gemini-3.5-flash-lite');
        expect(out.state.messages).toHaveLength(4);
    });

    test('tool declarations only use schema words Gemini reads', () => {
        const sent = scriptGemini(reply([say('Hi')]));
        return converse({ state: null, input: 'hello', ctx: CTX, api: fakeApi() }).then(() => {
            const allowed = new Set([
                'type',
                'description',
                'enum',
                'items',
                'properties',
                'required',
                'minimum',
                'maximum',
                'minItems',
                'maxItems',
                'format',
                'anyOf',
                'additionalProperties',
            ]);
            const seen = new Set();
            const walk = (s) => {
                if (Array.isArray(s)) return s.forEach(walk);
                if (!s || typeof s !== 'object') return;
                for (const [k, v] of Object.entries(s)) {
                    seen.add(k);
                    if (k === 'properties') Object.values(v).forEach(walk);
                    else if (k === 'items' || k === 'anyOf') walk(v);
                }
            };
            const declarations = sent[0].config.tools[0].functionDeclarations;
            expect(declarations).toHaveLength(9);
            for (const d of declarations) {
                expect(d.parametersJsonSchema.type).toBe('object');
                walk(d.parametersJsonSchema);
            }
            expect([...seen].filter((k) => !allowed.has(k))).toEqual([]);
        });
    });

    test('an id Gemini sets goes back on its response, and responses follow the order of the calls', async () => {
        const sent = scriptGemini(
            reply([
                signed(call('get_equipment', { equipment_id: MACHINE_ID }, { id: 'fc-a' }), 'sig-1'),
                call('open_page', { page: 'my_bookings' }, { id: 'fc-b' }),
            ]),
            reply([say('Opening your bookings.')]),
        );
        const api = fakeApi({ [`GET /machines/${MACHINE_ID}`]: () => new Promise((r) => setTimeout(() => r(MACHINE), 20)) });

        const out = await converse({ state: null, input: 'show', ctx: CTX, api });

        const responses = sent[1].contents[2].parts.map((p) => p.functionResponse);
        expect(responses.map((r) => [r.id, r.name])).toEqual([
            ['fc-a', 'get_equipment'],
            ['fc-b', 'open_page'],
        ]);
        expect(out.action).toEqual({ type: 'navigate', href: '/bookings' });
    });

    test('a confirm card gets an id of our own even when Gemini numbers the call', async () => {
        scriptGemini(
            reply([
                call(
                    'create_booking',
                    {
                        equipment_id: MACHINE_ID,
                        start_date: '2027-01-04',
                        end_date: '2027-01-05',
                        delivery_mode: 'pickup',
                        payment_method: 'cod',
                    },
                    { id: '1' },
                ),
            ]),
            reply([say('Tap Confirm.')]),
        );
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });
        const out = await converse({ state: null, input: 'book', ctx: CTX, api });
        expect(out.state.pending.id).toMatch(/^call_[0-9a-f-]{36}$/);
    });

    test('thought summaries are not read aloud', async () => {
        scriptGemini(reply([{ text: 'Planning the answer', thought: true }, say('Ee vaaram varsham ledu.')]));
        const out = await converse({ state: null, input: 'varsham padutunda?', ctx: CTX, api: fakeApi() });
        expect(out.reply).toBe('Ee vaaram varsham ledu.');
    });

    test('bad input from the model goes back as an error, and FarmRent is not called', async () => {
        const sent = scriptGemini(reply([call('get_equipment', { equipment_id: 'the red one' })]), reply([say('Which machine?')]));
        const api = fakeApi();

        await converse({ state: null, input: 'details', ctx: CTX, api });

        expect(api).not.toHaveBeenCalled();
        expect(sent[1].contents[2].parts[0].functionResponse.response.error).toMatch(/not a machine id/);
    });

    test('a badly written function call is asked for again', async () => {
        const sent = scriptGemini(
            { candidates: [{ content: { role: 'model' }, finishReason: 'MALFORMED_FUNCTION_CALL' }] },
            reply([say('Sare.')]),
        );
        const out = await converse({ state: null, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent).toHaveLength(2);
        expect(sent[1].contents).toHaveLength(1);
        expect(out.reply).toBe('Sare.');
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
        scriptGemini(reply([signed(call('create_booking', bookInput), 'sig-b')]), reply([say('Card lo vivaralu chusi Confirm nokkandi.')]));
        return converse({ state: null, input: 'Rotavator ni Jan 4 nunchi 5 varaku book cheyyi', ctx: CTX, api });
    }

    test('the first request only prepares a card, with an id of its own', async () => {
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });

        const out = await askToBook(api);

        expect(api.mock.calls.map(([m]) => m)).not.toContain('POST');
        const card = out.cards.find((c) => c.type === 'confirm');
        expect(card).toMatchObject({ kind: 'book', total: 2520, confirmId: expect.stringMatching(/^call_[0-9a-f-]{36}$/) });
        expect(out.state.pending).toEqual({ id: card.confirmId, tool: 'create_booking', input: bookInput });
    });

    test('Confirm books it once; a second tap is refused as stale', async () => {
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
        const id = first.state.pending.id;

        const sent = scriptGemini(reply([say('Booking pampanu.')]));
        const out = await converse({ state: first.state, confirm: { id, approve: true }, ctx: CTX, api });

        expect(api.mock.calls.filter(([m]) => m === 'POST')).toEqual([
            ['POST', '/bookings', { body: bookInput, idempotencyKey: `assistant-${id}` }],
        ]);
        expect(out.outcome).toBe('done');
        expect(out.state.pending).toBeNull();
        // The whole earlier exchange goes back, signature included, then the app event.
        expect(sent[0].contents[1].parts[0].thoughtSignature).toBe('sig-b');
        expect(sent[0].contents.at(-1).parts[1].text).toMatch(/^App event: the person tapped Confirm and it was done\. Result: /);

        await expect(converse({ state: out.state, confirm: { id, approve: true }, ctx: CTX, api })).rejects.toMatchObject({
            code: 'STALE',
        });
        expect(api.mock.calls.filter(([m]) => m === 'POST')).toHaveLength(1);
    });

    test('Cancel changes nothing', async () => {
        const api = fakeApi({ 'GET /bookings/quote': QUOTE, [`GET /machines/${MACHINE_ID}`]: MACHINE });
        const first = await askToBook(api);

        const sent = scriptGemini(reply([say('Sare, book cheyyaledu.')]));
        const out = await converse({ state: first.state, confirm: { id: first.state.pending.id, approve: false }, ctx: CTX, api });

        expect(api.mock.calls.map(([m]) => m)).not.toContain('POST');
        expect(out.outcome).toBe('dismissed');
        expect(sent[0].contents.at(-1).parts[1].text).toMatch(/tapped Cancel/);
    });
});

describe('declined answers and service errors', () => {
    test('a blocked answer ends the turn with REFUSED', async () => {
        scriptGemini({ candidates: [{ finishReason: 'SAFETY' }] });
        const err = await converse({ state: null, input: 'something it declines', ctx: CTX, api: fakeApi() }).catch((e) => e);
        expect(err).toBeInstanceOf(AssistantError);
        expect(err.code).toBe('REFUSED');
    });

    test('a blocked question ends the turn with REFUSED', async () => {
        scriptGemini({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } });
        await expect(converse({ state: null, input: 'x', ctx: CTX, api: fakeApi() })).rejects.toMatchObject({ code: 'REFUSED' });
    });

    test('a rejected key, a rate limit and other failures become plain kinds', async () => {
        const cases = [
            [new ApiError({ message: 'API key not valid. Please pass a valid API key.', status: 400 }), 'auth'],
            [new ApiError({ message: 'Permission denied', status: 403 }), 'auth'],
            [new ApiError({ message: 'Resource has been exhausted', status: 429 }), 'busy'],
            [new ApiError({ message: 'The model is overloaded', status: 503 }), 'busy'],
            [new TypeError('fetch failed'), 'busy'],
            [new ApiError({ message: 'Request contains an invalid argument', status: 400 }), 'failed'],
        ];
        for (const [error, kind] of cases) {
            scriptGemini(error);
            const err = await converse({ state: null, input: 'hello', ctx: CTX, api: fakeApi() }).catch((e) => e);
            expect(err).toBeInstanceOf(ModelError);
            expect(err.kind).toBe(kind);
        }
    });

    test('a history Gemini rejects is dropped and the question is asked again on its own', async () => {
        const history = [
            { role: 'user', parts: [say('<context>\nturn 1\n</context>'), say('question 1')] },
            { role: 'model', parts: [say('answer 1')] },
        ];
        const sent = scriptGemini(new ApiError({ message: 'Corrupted thought signature.', status: 400 }), reply([say('Fresh answer')]));

        const out = await converse({
            state: { v: HISTORY_VERSION, messages: history, pending: null },
            input: 'again',
            ctx: CTX,
            api: fakeApi(),
        });

        expect(sent[0].contents).toHaveLength(3);
        expect(sent[1].contents).toHaveLength(1);
        expect(out.reply).toBe('Fresh answer');
    });
});

describe('the history the client keeps', () => {
    const exchange = [
        { role: 'user', parts: [say('<context>\nturn 1\n</context>'), say('question 1')] },
        { role: 'model', parts: [say('answer 1')] },
    ];

    test('valid history is continued', async () => {
        const sent = scriptGemini(reply([say('Hi again')]));
        await converse({ state: { v: HISTORY_VERSION, messages: exchange, pending: null }, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0].contents).toHaveLength(3);
    });

    test('history held with another model is dropped', async () => {
        const sent = scriptGemini(reply([say('Hi')]));
        const other = HISTORY_VERSION.replace('gemini-3.5-flash-lite', 'claude-haiku-5-5');
        await converse({ state: { v: other, messages: exchange, pending: null }, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0].contents).toHaveLength(1);
    });

    test('history that slips in a file or image is dropped instead of being sent on', async () => {
        const sent = scriptGemini(reply([say('Hi')]));
        const tampered = [
            { role: 'user', parts: [say('<context>\n</context>'), { inlineData: { mimeType: 'image/png', data: 'AAAA' } }] },
            exchange[1],
        ];
        await converse({ state: { v: HISTORY_VERSION, messages: tampered, pending: null }, input: 'hello', ctx: CTX, api: fakeApi() });
        expect(sent[0].contents).toHaveLength(1);
    });
});

describe('choosing the provider and model', () => {
    afterEach(() => {
        delete process.env.ASSISTANT_MODEL;
        delete process.env.GEMINI_API_KEY;
        delete process.env.ASSISTANT_DISABLED;
    });

    test.each([
        [{}, 'gemini'],
        [{ GEMINI_API_KEY: 'g' }, 'gemini'],
        [{ ANTHROPIC_API_KEY: 'a' }, 'claude'],
        [{ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' }, 'gemini'],
        [{ ASSISTANT_ENABLED: '1' }, 'claude'],
        [{ ASSISTANT_PROVIDER: 'claude', GEMINI_API_KEY: 'g' }, 'claude'],
        [{ ASSISTANT_PROVIDER: 'Gemini', ANTHROPIC_API_KEY: 'a' }, 'gemini'],
        [{ ASSISTANT_MODEL: 'claude-opus-5-5', GEMINI_API_KEY: 'g' }, 'claude'],
        [{ ASSISTANT_MODEL: 'gemini-3.8-flash', ANTHROPIC_API_KEY: 'a' }, 'gemini'],
    ])('%j → %s', (env, expected) => {
        expect(pickProvider(env)).toBe(expected);
    });

    test('Gemini is switched on by its key, and ASSISTANT_DISABLED still wins', () => {
        expect(isConfigured()).toBe(false);
        process.env.GEMINI_API_KEY = 'test-key';
        expect(isConfigured()).toBe(true);
        process.env.ASSISTANT_DISABLED = '1';
        expect(isConfigured()).toBe(false);
    });

    test('a Gemini 2.5 model gets no thinking level; a Gemini 3 model set in ASSISTANT_MODEL is used as named', async () => {
        for (const [model, thinking] of [
            ['gemini-2.5-flash', undefined],
            ['gemini-3.8-flash', { thinkingLevel: 'LOW' }],
        ]) {
            process.env.ASSISTANT_MODEL = model;
            let agent;
            jest.isolateModules(() => {
                agent = require('../../lib/assistant/agent');
            });
            const sent = scriptGemini(reply([say('Hi')]));
            await agent.converse({ state: null, input: 'hello', ctx: CTX, api: fakeApi() });
            expect(sent[0].model).toBe(model);
            expect(sent[0].config.thinkingConfig).toEqual(thinking);
        }
    });
});
