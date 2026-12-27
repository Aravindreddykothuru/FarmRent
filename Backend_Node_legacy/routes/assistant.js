/**
 * Farm Assistant — /api/v1/assistant
 *
 * GET  /status  whether the assistant is switched on (the AI service's key is configured: Gemini, or Claude)
 * POST /chat    one exchange: { input } for something the person said or typed, or { confirm: { id, approve } }
 *               when they tapped Confirm or Cancel on a card; both carry the `state` the previous reply returned.
 */
'use strict';

const express = require('express');
const { z } = require('zod');
const logger = require('../lib/logger');
const { HttpError } = require('../lib/httpError');
const { asyncHandler } = require('../middleware/asyncHandler');
const { validate } = require('../middleware/validate');
const { converse, isConfigured, AssistantError, ModelError, PROVIDER } = require('../lib/assistant/agent');

const router = express.Router();

// ── Limits ───────────────────────────────────────────────────────────────────
// Every exchange is a paid model call, so the limits live in this process rather than in Redis, which fails open.
// Signed-in people get more room than anonymous visitors; ASSISTANT_DAILY_LIMIT caps the whole site per day.

const WINDOW_MS = 15 * 60 * 1000;
const PER_WINDOW = { user: 40, visitor: 12 };
const DAILY_LIMIT = Number(process.env.ASSISTANT_DAILY_LIMIT) || 2000;
const recent = new Map();
let today = { date: '', count: 0 };

setInterval(
    () => {
        const cutoff = Date.now() - WINDOW_MS;
        for (const [key, times] of recent) {
            const kept = times.filter((t) => t > cutoff);
            if (kept.length) recent.set(key, kept);
            else recent.delete(key);
        }
    },
    10 * 60 * 1000,
).unref();

function assistantLimiter(req, res, next) {
    const date = new Date().toISOString().slice(0, 10);
    if (today.date !== date) today = { date, count: 0 };
    if (today.count >= DAILY_LIMIT) {
        logger.warn('[assistant] daily limit reached', { limit: DAILY_LIMIT });
        return next(new HttpError(429, 'ASSISTANT_DAILY_LIMIT', "The assistant has reached today's limit. Please try again tomorrow."));
    }

    const key = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`;
    const max = req.user?.id ? PER_WINDOW.user : PER_WINDOW.visitor;
    const cutoff = Date.now() - WINDOW_MS;
    const times = (recent.get(key) || []).filter((t) => t > cutoff);
    if (times.length >= max) {
        return next(new HttpError(429, 'ASSISTANT_RATE_LIMITED', 'Too many questions in a short time. Please wait a few minutes.'));
    }
    times.push(Date.now());
    recent.set(key, times);
    today.count += 1;
    return next();
}

// ── Calling FarmRent's own API as the person ─────────────────────────────────

/**
 * Tools call the public API over loopback with the person's own token, so the assistant is held to the same
 * auth, validation and limits as the app. X-Forwarded-For carries the person's address so per-IP limits count
 * them, not the server (TRUST_PROXY makes Express read it).
 */
function makeApiCaller(req) {
    const base = process.env.ASSISTANT_INTERNAL_URL || `http://127.0.0.1:${req.socket.localPort}`;
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies?.token || null;

    return async (method, path, { query, body, idempotencyKey } = {}) => {
        const url = new URL(`/api/v1${path}`, base);
        for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));

        const res = await fetch(url, {
            method,
            headers: {
                Accept: 'application/json',
                'X-Forwarded-For': req.ip || '',
                'X-FarmRent-Assistant': '1',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(body ? { 'Content-Type': 'application/json' } : {}),
                ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(15_000),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.success === false) {
            const err = new Error(json?.error?.message || json?.message || `Request failed (${res.status})`);
            err.status = res.status;
            err.code = json?.error?.code;
            throw err;
        }
        return json && typeof json === 'object' && 'data' in json ? json.data : json;
    };
}

// ── Routes ───────────────────────────────────────────────────────────────────

router.get('/status', (req, res) => res.json({ data: { enabled: isConfigured() } }));

const chatSchema = z
    .object({
        input: z.string().trim().min(1).max(1000).optional(),
        confirm: z.object({ id: z.string().min(1).max(100), approve: z.boolean() }).optional(),
        state: z.unknown().optional(),
        context: z
            .object({
                page: z.string().max(200).optional(),
                speechLang: z.string().max(12).optional(),
                appLang: z.string().max(12).optional(),
                typed: z.boolean().optional(),
                coords: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
            })
            .optional(),
    })
    .refine((d) => Boolean(d.input) !== Boolean(d.confirm), { message: 'Send either input or confirm' });

const requireConfigured = (req, res, next) =>
    isConfigured() ? next() : next(new HttpError(503, 'ASSISTANT_OFF', 'The assistant is not switched on yet.'));

router.post(
    '/chat',
    requireConfigured,
    assistantLimiter,
    validate(chatSchema),
    asyncHandler(async (req, res) => {
        const { input, confirm, state, context = {} } = req.body;
        const ctx = {
            signedIn: Boolean(req.user),
            userId: req.user?.id || null,
            role: req.user?.role || null,
            page: context.page,
            speechLang: context.speechLang,
            appLang: context.appLang,
            typed: Boolean(context.typed),
            coords: context.coords || null,
        };

        try {
            const out = await converse({ state, input, confirm, ctx, api: makeApiCaller(req) });
            return res.json({ data: out });
        } catch (err) {
            if (err instanceof AssistantError) {
                if (err.code === 'REFUSED') return res.json({ data: { reply: '', refused: true, cards: [], action: null, state } });
                throw new HttpError(409, `ASSISTANT_${err.code}`, err.message);
            }
            if (err instanceof ModelError) {
                if (err.kind === 'auth') {
                    logger.error('[assistant] AI service key rejected', { provider: PROVIDER, status: err.status });
                    throw new HttpError(503, 'ASSISTANT_OFF', 'The assistant is not available right now.');
                }
                if (err.kind === 'busy') {
                    logger.warn('[assistant] AI service unavailable', { provider: PROVIDER, status: err.status, error: err.message });
                    throw new HttpError(503, 'ASSISTANT_BUSY', 'The assistant is busy. Please try again in a moment.');
                }
                logger.error('[assistant] AI service request failed', { provider: PROVIDER, status: err.status, error: err.message });
                throw new HttpError(502, 'ASSISTANT_FAILED', 'The assistant could not answer. Please try again.');
            }
            throw err;
        }
    }),
);

module.exports = router;
