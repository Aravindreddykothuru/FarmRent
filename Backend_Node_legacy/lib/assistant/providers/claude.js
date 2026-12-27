'use strict';

/**
 * The Farm Assistant on the Claude Messages API. Used when ASSISTANT_PROVIDER=claude, or when only an Anthropic key
 * is set. Claude Haiku 5.5 by default, the lowest running cost; ASSISTANT_MODEL=claude-… picks another.
 */
const Anthropic = require('@anthropic-ai/sdk');
const { z } = require('zod');
const { AssistantError } = require('../errors');
const { SYSTEM_PROMPT } = require('../prompt');
const { TOOL_DEFINITIONS } = require('../tools');

const fromEnv = process.env.ASSISTANT_MODEL || '';
const MODEL = fromEnv.startsWith('claude-') ? fromEnv : 'claude-haiku-5-5';
// Spoken replies need a quick answer more than deep deliberation; "low" keeps thinking short.
const EFFORT = process.env.ASSISTANT_EFFORT || 'low';
// Models that take server-side fallbacks: a safety-classifier decline is retried on another model in the same call.
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-sonnet-5-5']);

let client = null;
const getClient = () => (client ??= new Anthropic({ timeout: 45_000, maxRetries: 2 }));

// ASSISTANT_ENABLED=1 turns it on without a key, for a machine signed in with `ant auth login`, whose credentials the
// SDK finds on its own.
const configured = () =>
    Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ASSISTANT_ENABLED === '1');

// Block types this conversation produces; anything else in the client's copy of the history is refused.
const BLOCK_TYPES = new Set(['text', 'thinking', 'redacted_thinking', 'tool_use', 'tool_result', 'fallback']);
const messageSchema = z.object({
    role: z.enum(['user', 'assistant']),
    content: z.union([z.string().max(4000), z.array(z.record(z.string(), z.unknown()).refine((b) => BLOCK_TYPES.has(b.type))).max(40)]),
});

const text = (value) => ({ type: 'text', text: value });
const userMessage = (texts) => ({ role: 'user', content: texts.map(text) });

const opensExchange = (m) =>
    m.role === 'user' && Array.isArray(m.content) && m.content[0]?.type === 'text' && String(m.content[0].text).startsWith('<context>');

/**
 * Content safe to send back on the next request. After a server-side fallback, blocks the declined model produced
 * before the final `fallback` block are omitted, except text; the `fallback` block itself stays where it was.
 */
function echoable(content) {
    const boundary = content.map((b) => b.type).lastIndexOf('fallback');
    if (boundary < 0) return content;
    return content.filter((b, i) => i >= boundary || b.type === 'text' || b.type === 'fallback');
}

function requestParams(messages) {
    return {
        model: MODEL,
        max_tokens: 8192,
        ...(FALLBACK_MODELS.has(MODEL) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
        thinking: { type: 'adaptive' },
        output_config: { effort: EFFORT },
        // Caches the longest prefix seen so far: instructions, tools and the conversation up to this turn.
        cache_control: { type: 'ephemeral' },
        system: SYSTEM_PROMPT,
        tools: TOOL_DEFINITIONS,
        messages,
    };
}

/** One call to Claude: the assistant turn to keep, what it said, and the tools it wants run. */
async function step(messages) {
    const response = await getClient().beta.messages.create(requestParams(messages));
    const out = {
        message: null,
        text: '',
        calls: [],
        retry: false,
        usage: {
            input: response.usage?.input_tokens || 0,
            output: response.usage?.output_tokens || 0,
            cacheRead: response.usage?.cache_read_input_tokens || 0,
            cacheWrite: response.usage?.cache_creation_input_tokens || 0,
        },
    };
    if (response.stop_reason === 'refusal') throw new AssistantError('REFUSED', 'The model declined this request');

    const content = echoable(response.content);
    if (!content.length) return out;
    out.message = { role: 'assistant', content };
    out.text = content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join(' ')
        .trim();
    if (response.stop_reason === 'tool_use') {
        out.calls = content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, input: b.input }));
    }
    return out;
}

/** tool_result blocks for one assistant turn, in the order of its tool_use blocks. */
const resultsMessage = (results) => ({
    role: 'user',
    content: results.map(({ call, content, isError }) => ({
        type: 'tool_result',
        tool_use_id: call.id,
        content: typeof content === 'string' ? content : JSON.stringify(content),
        ...(isError ? { is_error: true } : {}),
    })),
});

const isHistoryRejected = (err) => err instanceof Anthropic.BadRequestError;

function classify(err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return 'auth';
    if (
        err instanceof Anthropic.RateLimitError ||
        err instanceof Anthropic.InternalServerError ||
        err instanceof Anthropic.APIConnectionError
    ) {
        return 'busy';
    }
    if (err instanceof Anthropic.APIError) return 'failed';
    return null;
}

module.exports = {
    name: 'claude',
    model: MODEL,
    configured,
    messageSchema,
    userMessage,
    opensExchange,
    step,
    resultsMessage,
    isHistoryRejected,
    classify,
};
