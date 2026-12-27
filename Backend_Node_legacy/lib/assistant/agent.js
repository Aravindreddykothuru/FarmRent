'use strict';

/**
 * The Farm Assistant's conversation loop. The AI service behind it is a provider module: Gemini by default (the
 * owner's choice, 2026-12-26) or Claude. Everything here is the same for both.
 *
 * The conversation lives with the client: each request carries the history the previous response returned, and
 * this module appends the new turn and runs the model with the tools until it has an answer. Nothing is stored on
 * the server, so a restart or a second instance never loses a conversation.
 *
 * Changes (book, cancel, accept, decline) take two requests. In the first, the model calls the tool, the tool only
 * prepares a confirmation card, and the model asks the person to tap Confirm. In the second the person has tapped,
 * and `confirm` carries the card's id: the change is made then, and the model tells the person how it went.
 */
const { z } = require('zod');
const logger = require('../logger');
const { AssistantError, ModelError } = require('./errors');
const { PROMPT_VERSION } = require('./prompt');
const { TOOLS_BY_NAME } = require('./tools');

/**
 * ASSISTANT_PROVIDER=gemini|claude decides. Without it, the model named in ASSISTANT_MODEL decides, then the key
 * that is set: Gemini unless only Claude credentials exist.
 */
function pickProvider(env = process.env) {
    const named = String(env.ASSISTANT_PROVIDER || '').toLowerCase();
    if (named === 'gemini' || named === 'claude') return named;
    const model = env.ASSISTANT_MODEL || '';
    if (model.startsWith('claude-')) return 'claude';
    if (model.startsWith('gemini-')) return 'gemini';
    const claudeOnly = !env.GEMINI_API_KEY && (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ASSISTANT_ENABLED === '1');
    return claudeOnly ? 'claude' : 'gemini';
}

const PROVIDER = pickProvider();
// Only the chosen provider's SDK is loaded.
const provider = PROVIDER === 'claude' ? require('./providers/claude') : require('./providers/gemini');
const MODEL = provider.model;

// A saved conversation carries the instructions version and the model it was held with. Change either and the
// conversation starts fresh, since a model's thinking blocks or thought signatures are only valid for that model.
const HISTORY_VERSION = `${PROMPT_VERSION}|${MODEL}`;
const MAX_STEPS = 6;
const MAX_HISTORY_MESSAGES = 80;
const MAX_HISTORY_BYTES = 200_000;
// Past this many messages the oldest exchanges are dropped before the state goes back to the client.
const KEEP_MESSAGES = 50;

const LANGUAGE_NAMES = {
    en: 'English',
    hi: 'Hindi',
    te: 'Telugu',
    ta: 'Tamil',
    kn: 'Kannada',
    ml: 'Malayalam',
    mr: 'Marathi',
    bn: 'Bengali',
    gu: 'Gujarati',
    pa: 'Punjabi',
    or: 'Odia',
    raj: 'Rajasthani',
};

// On once the provider's key is set (production). ASSISTANT_DISABLED=1 always wins.
const isConfigured = () => process.env.ASSISTANT_DISABLED !== '1' && provider.configured();

// ── The conversation the client sends back ───────────────────────────────────

const stateSchema = z.object({
    v: z.string().max(80),
    messages: z.array(provider.messageSchema).max(MAX_HISTORY_MESSAGES),
    // The change waiting for a tap: the card's id, and the tool and input to run when Confirm is tapped.
    pending: z
        .object({ id: z.string().max(100), tool: z.string().max(60), input: z.record(z.string(), z.unknown()) })
        .nullable()
        .optional(),
});

/** History that is safe to continue, or a fresh start when it is unusable (another model, too long, malformed). */
function restore(state) {
    const empty = { messages: [], pending: null };
    if (!state) return empty;
    const parsed = stateSchema.safeParse(state);
    if (!parsed.success || parsed.data.v !== HISTORY_VERSION) return empty;
    if (JSON.stringify(parsed.data.messages).length > MAX_HISTORY_BYTES) return empty;
    const { messages, pending } = parsed.data;
    if (messages.length && messages[0].role !== 'user') return empty;
    return { messages, pending: pending ?? null };
}

// ── Building turns ────────────────────────────────────────────────────────────

const IST = 'Asia/Kolkata';

function contextText(ctx, now = new Date()) {
    const day = new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
        now,
    );
    const iso = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    const time = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
    const langName = (code) => LANGUAGE_NAMES[String(code || '').split('-')[0]] || null;
    const lines = [
        `Today: ${day} (${iso}), ${time} India time`,
        ctx.signedIn ? `Signed in: yes, as ${ctx.role || 'user'}` : 'Signed in: no',
        `Page open: ${ctx.page || '/'}`,
        ctx.typed
            ? 'Input: typed'
            : `Input: spoken, microphone set to ${langName(ctx.speechLang) || 'unknown'}${ctx.speechLang ? ` (${ctx.speechLang})` : ''}`,
        `App language: ${langName(ctx.appLang) || 'English'}`,
        `Phone location shared: ${ctx.coords ? 'yes' : 'no'}`,
    ];
    return `<context>\n${lines.join('\n')}\n</context>`;
}

/** Drops the oldest whole exchanges so the history stays small; the conversation keeps its recent turns. */
function trimHistory(messages) {
    if (messages.length <= KEEP_MESSAGES) return messages;
    const from = messages.findIndex((m, i) => i >= messages.length - KEEP_MESSAGES && provider.opensExchange(m));
    return from > 0 ? messages.slice(from) : messages;
}

function friendlyError(err) {
    if (err?.status === 401) return 'The person is not signed in or their session has expired. Ask them to sign in again.';
    if (err?.status === 429) return 'Too many requests right now. Ask the person to wait a minute and try again.';
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'FarmRent took too long to answer. Ask the person to try again.';
    const message = String(err?.message || '').slice(0, 300);
    return message || 'Something went wrong in FarmRent.';
}

// ── Running tools ─────────────────────────────────────────────────────────────

const failed = (message) => ({ content: message, isError: true });

/** Runs one tool call. Returns what goes back to the model, plus any card, page to open or change awaiting a tap. */
async function runTool(call, env) {
    const tool = TOOLS_BY_NAME.get(call.name);
    if (!tool) return failed(`There is no tool called ${call.name}.`);

    const parsed = tool.schema.safeParse(call.input ?? {});
    if (!parsed.success) {
        const problems = parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
        return failed(`Invalid input (${problems}).`);
    }
    if (tool.needsAuth && !env.ctx.signedIn)
        return failed('The person is not signed in. Ask them to sign in first; you can open the login page.');

    try {
        if (tool.gated) {
            if (env.pendingId) return failed('Another action is already waiting for the person to confirm. Do one at a time.');
            const prepared = await tool.prepare(parsed.data, env);
            env.pendingId = call.id;
            return {
                content: {
                    status: 'awaiting_confirmation',
                    details: prepared.summary,
                    instructions:
                        'The app now shows the person a card with these details and Confirm and Cancel buttons. Nothing has happened yet. Ask them to check the card and tap Confirm.',
                },
                card: { ...prepared.card, confirmId: call.id },
                pending: { id: call.id, tool: call.name, input: call.input ?? {} },
            };
        }
        const out = await tool.run(parsed.data, env);
        return { content: out.result, card: out.card, action: out.action };
    } catch (err) {
        logger.info('[assistant] tool failed', { tool: call.name, status: err?.status, code: err?.code, error: err?.message });
        return failed(friendlyError(err));
    }
}

/** Runs the model and the tools until the model answers. Appends every turn to `messages`. */
async function runLoop(messages, env) {
    const out = {
        reply: '',
        cards: [],
        action: null,
        pending: null,
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, steps: 0 },
    };

    for (let step = 0; step < MAX_STEPS; step++) {
        const turn = await provider.step(messages);
        out.usage.steps += 1;
        for (const k of ['input', 'output', 'cacheRead', 'cacheWrite']) out.usage[k] += turn.usage[k];

        if (turn.retry) continue;
        if (!turn.message) break;
        messages.push(turn.message);
        if (turn.text) out.reply = turn.text;
        if (!turn.calls.length) break;

        // Gated tools first and one at a time, so two changes are never offered at once; the rest run together.
        const results = new Map();
        for (const call of turn.calls.filter((c) => TOOLS_BY_NAME.get(c.name)?.gated)) results.set(call, await runTool(call, env));
        const others = turn.calls.filter((c) => !TOOLS_BY_NAME.get(c.name)?.gated);
        (await Promise.all(others.map((c) => runTool(c, env)))).forEach((r, i) => results.set(others[i], r));

        // Results go back in the order of the calls they answer.
        const ordered = turn.calls.map((call) => ({ call, ...results.get(call) }));
        messages.push(provider.resultsMessage(ordered));
        for (const r of ordered) {
            if (r.card) out.cards.push(r.card);
            if (r.action) out.action = r.action;
            if (r.pending) out.pending = r.pending;
        }
    }
    return out;
}

/** Runs the turn; if the service rejects the saved history, runs it once more on its own. */
async function runTurn(messages, env, before) {
    try {
        return await runLoop(messages, env);
    } catch (err) {
        if (!(before > 0 && provider.isHistoryRejected(err))) throw err;
        logger.warn('[assistant] history rejected, starting over', { error: err.message });
        messages.splice(0, before);
        return runLoop(messages, env);
    }
}

/**
 * One exchange: the person said something (`input`), or tapped Confirm or Cancel on a card (`confirm`).
 * Returns the reply to speak, cards and an optional page to open, and the state to send with the next request.
 */
async function converse({ state, input, confirm, ctx, api }) {
    const { messages, pending } = restore(state);
    const env = { api, ctx, pendingId: null };
    const before = messages.length;
    const turn = [contextText(ctx)];
    const extraCards = [];
    // For a tap on a card: whether the change was made ("done"), refused by FarmRent ("failed") or declined.
    let outcome = null;

    if (confirm) {
        if (!pending || pending.id !== confirm.id) throw new AssistantError('STALE', 'That confirmation is no longer open');
        const tool = TOOLS_BY_NAME.get(pending.tool);
        const parsed = tool?.gated && tool.schema.safeParse(pending.input);
        if (!parsed?.success) throw new AssistantError('STALE', 'That confirmation is no longer open');

        if (!confirm.approve) {
            outcome = 'dismissed';
            turn.push('App event: the person tapped Cancel on the confirmation card. Nothing was changed.');
        } else if (tool.needsAuth && !ctx.signedIn) {
            outcome = 'failed';
            turn.push('App event: the person tapped Confirm, but they are not signed in, so nothing was changed.');
        } else {
            try {
                const done = await tool.execute(parsed.data, { ...env, idempotencyKey: `assistant-${confirm.id}` });
                outcome = 'done';
                if (done.card) extraCards.push(done.card);
                turn.push(`App event: the person tapped Confirm and it was done. Result: ${JSON.stringify(done.result)}`);
            } catch (err) {
                outcome = 'failed';
                logger.info('[assistant] confirmed action failed', { tool: pending.tool, status: err?.status, error: err?.message });
                turn.push(`App event: the person tapped Confirm, but it did not go through: ${friendlyError(err)}`);
            }
        }
    } else {
        if (pending) turn.push('App event: the confirmation card was closed without a tap, so nothing was changed.');
        turn.push(input);
    }
    messages.push(provider.userMessage(turn));

    let result;
    try {
        result = await runTurn(messages, env, before);
    } catch (err) {
        const kind = err instanceof AssistantError ? null : provider.classify(err);
        if (kind) throw new ModelError(kind, err);
        throw err;
    }

    logger.info('[assistant] turn', { provider: PROVIDER, model: MODEL, ...result.usage, tools: result.cards.map((c) => c.type) });
    return {
        reply: result.reply,
        cards: [...extraCards, ...result.cards],
        action: result.action,
        ...(confirm ? { outcome } : {}),
        state: { v: HISTORY_VERSION, messages: trimHistory(messages), pending: result.pending },
    };
}

module.exports = { converse, isConfigured, pickProvider, AssistantError, ModelError, PROVIDER, MODEL, HISTORY_VERSION };
