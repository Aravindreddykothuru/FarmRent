'use strict';

/**
 * The Farm Assistant on Google's Gemini API, through the official `@google/genai` SDK (2.x, which runs on Node 20).
 * Chosen by the owner on 2026-12-26 for its lower cost. Needs GEMINI_API_KEY, created in Google AI Studio.
 *
 * Conversations are kept as Gemini `Content` objects. The model's own turns go back exactly as they came: Gemini 3
 * models put a thought signature on their parts, and a function call sent back without its signature is a 400.
 */
const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { GoogleGenAI, ApiError } = require('@google/genai');
const { AssistantError } = require('../errors');
const { SYSTEM_PROMPT } = require('../prompt');
const { TOOL_DEFINITIONS } = require('../tools');

const fromEnv = process.env.ASSISTANT_MODEL || '';
const MODEL = fromEnv.startsWith('gemini-') ? fromEnv : 'gemini-3.5-flash-lite';
// Spoken replies need a quick answer more than deep deliberation. MINIMAL, LOW, MEDIUM or HIGH on Gemini 3 models.
const THINKING_LEVEL = (process.env.ASSISTANT_EFFORT || 'low').toUpperCase();
// Gemini 2.5 takes a token budget instead of a level, and its default suits this; only Gemini 3 and later get a level.
const thinkingConfig = /^gemini-[3-9]/.test(MODEL) ? { thinkingLevel: THINKING_LEVEL } : undefined;

// A declined answer. RECITATION is a block for quoting protected text.
const DECLINED = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']);

let client = null;
const getClient = () =>
    (client ??= new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        // One retry at most: someone is waiting for a spoken answer.
        httpOptions: { timeout: 45_000, retryOptions: { attempts: 2 } },
    }));

const configured = () => Boolean(process.env.GEMINI_API_KEY);

// ── Tools ─────────────────────────────────────────────────────────────────────

// JSON Schema keywords Gemini reads. The rest (maxLength, pattern) are dropped here; every tool input is still checked
// against its full schema before the tool runs, and a bad input goes back to the model as an error.
const SCHEMA_KEYS = new Set([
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

function geminiSchema(schema) {
    if (Array.isArray(schema)) return schema.map(geminiSchema);
    if (!schema || typeof schema !== 'object') return schema;
    const out = {};
    for (const [key, value] of Object.entries(schema)) {
        if (key === 'properties') out.properties = Object.fromEntries(Object.entries(value).map(([name, s]) => [name, geminiSchema(s)]));
        else if (key === 'items' || key === 'anyOf') out[key] = geminiSchema(value);
        else if (key === 'exclusiveMinimum' && typeof value === 'number' && out.minimum === undefined) out.minimum = value;
        else if (SCHEMA_KEYS.has(key)) out[key] = value;
    }
    return out;
}

const FUNCTION_DECLARATIONS = TOOL_DEFINITIONS.map((t) => ({
    name: t.name,
    description: t.description,
    parametersJsonSchema: geminiSchema(t.input_schema),
}));

// ── The conversation ──────────────────────────────────────────────────────────

// Parts that would make the model read files or media are never accepted from the client's copy of the history.
const FOREIGN_PARTS = ['inlineData', 'fileData', 'executableCode', 'codeExecutionResult', 'toolCall', 'toolResponse'];
const messageSchema = z.object({
    role: z.enum(['user', 'model']),
    parts: z
        .array(z.record(z.string(), z.unknown()).refine((part) => !FOREIGN_PARTS.some((k) => k in part)))
        .min(1)
        .max(40),
});

const userMessage = (texts) => ({ role: 'user', parts: texts.map((text) => ({ text })) });

const opensExchange = (m) => m.role === 'user' && typeof m.parts?.[0]?.text === 'string' && m.parts[0].text.startsWith('<context>');

/** One call to Gemini: the model's turn to keep, what it said, and the functions it wants run. */
async function step(messages) {
    const response = await getClient().models.generateContent({
        model: MODEL,
        contents: messages,
        config: {
            systemInstruction: SYSTEM_PROMPT,
            tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
            // This module runs the tools itself, after checking their input; the SDK never calls anything.
            automaticFunctionCalling: { disable: true },
            maxOutputTokens: 8192,
            ...(thinkingConfig ? { thinkingConfig } : {}),
        },
    });

    const meta = response.usageMetadata || {};
    const out = {
        message: null,
        text: '',
        calls: [],
        retry: false,
        usage: {
            input: meta.promptTokenCount || 0,
            output: (meta.candidatesTokenCount || 0) + (meta.thoughtsTokenCount || 0),
            cacheRead: meta.cachedContentTokenCount || 0,
            cacheWrite: 0,
        },
    };

    const candidate = response.candidates?.[0];
    if (response.promptFeedback?.blockReason || DECLINED.has(candidate?.finishReason)) {
        throw new AssistantError('REFUSED', 'The model declined this request');
    }
    const parts = candidate?.content?.parts ?? [];
    if (!parts.length) {
        // A function call the model wrote badly comes back empty; asking again usually works.
        out.retry = candidate?.finishReason === 'MALFORMED_FUNCTION_CALL';
        return out;
    }

    out.message = { role: 'model', parts };
    out.text = parts
        .filter((p) => typeof p.text === 'string' && !p.thought)
        .map((p) => p.text)
        .join('')
        .trim();
    // The confirm card always gets an id of our own: it becomes the booking's idempotency key, which is global across
    // all users, so it can't depend on how Gemini numbers its calls. An id Gemini set goes back on the function response.
    out.calls = parts
        .filter((p) => p.functionCall)
        .map((p) => ({
            id: `call_${randomUUID()}`,
            name: p.functionCall.name,
            input: p.functionCall.args ?? {},
            providerId: p.functionCall.id,
        }));
    return out;
}

/** All function responses for one model turn, in the order of its calls, in one message. */
const resultsMessage = (results) => ({
    role: 'user',
    parts: results.map(({ call, content, isError }) => ({
        functionResponse: {
            ...(call.providerId ? { id: call.providerId } : {}),
            name: call.name,
            response: isError ? { error: content } : { output: content },
        },
    })),
});

// Gemini answers a bad key with a 400 that names the key.
const keyRejected = (err) =>
    err instanceof ApiError && (err.status === 401 || err.status === 403 || (err.status === 400 && /api key/i.test(err.message)));

/** A 400 on a turn that carried history: most likely the history (for example a lost thought signature). */
const isHistoryRejected = (err) => err instanceof ApiError && err.status === 400 && !keyRejected(err);

function classify(err) {
    if (keyRejected(err)) return 'auth';
    if (err instanceof ApiError) return err.status === 429 || err.status >= 500 ? 'busy' : 'failed';
    if (err?.name === 'AbortError' || err?.name === 'TimeoutError' || (err instanceof TypeError && /fetch failed/i.test(err.message)))
        return 'busy';
    return null;
}

module.exports = {
    name: 'gemini',
    model: MODEL,
    configured,
    messageSchema,
    userMessage,
    opensExchange,
    step,
    resultsMessage,
    isHistoryRejected,
    classify,
    geminiSchema,
};
