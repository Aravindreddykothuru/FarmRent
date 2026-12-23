'use strict';

/**
 * Durable storage for the auth tokens a person holds a cookie or a link for: refresh tokens (and the brief
 * record of a rotated one), email-verification links and password-reset links. See migration 0008.
 *
 * Redis used to be the only home of these. It is a cache with no persistence on the host, and when it was
 * unavailable the fallback was process memory, so every deploy signed everyone out. Postgres is now the source
 * of truth; Redis and memory remain only as the fallback the caller uses when this store reports failure.
 *
 * Nothing here throws. `set` answers whether the row was written, `get` answers the value, `null` for "no such
 * token", or `undefined` for "could not ask" — so the caller can tell a missing token from a missing database.
 */

const crypto = require('crypto');
const supabase = require('./supabase');
const logger = require('./logger');

const TABLE = 'auth_tokens';

// Key prefix → kind. Only these keys are durable; anything else is not this store's business.
const KINDS = {
    'rfsh:': 'refresh',
    'rotated_rfsh:': 'rotated_refresh',
    'emailverify:': 'email_verify',
    'pwreset:': 'password_reset',
};

const PURGE_INTERVAL_MS = 60 * 60 * 1000;
let lastPurgeAt = 0;
// One warning per distinct failure, not one per request, so an outage reads as one line in the log.
const warned = new Set();

function kindOf(key) {
    const prefix = Object.keys(KINDS).find((p) => String(key).startsWith(p));
    return prefix ? KINDS[prefix] : null;
}

function isDurableKey(key) {
    return kindOf(key) !== null;
}

/** The stored id: a hash of the whole key, so the table never holds a token anyone could present. */
function keyHash(key) {
    return crypto.createHash('sha256').update(String(key)).digest('hex');
}

function warnOnce(what, error) {
    const message = error?.message || String(error);
    const tag = `${what}:${error?.code || message}`;
    if (warned.has(tag)) return;
    warned.add(tag);
    logger.warn(`[auth-tokens] ${what} failed — using the Redis/memory fallback`, { error: message, code: error?.code });
}

function purgeExpiredSoon() {
    const now = Date.now();
    if (!supabase || now - lastPurgeAt < PURGE_INTERVAL_MS) return;
    lastPurgeAt = now;
    Promise.resolve()
        .then(() => supabase.from(TABLE).delete().lt('expires_at', new Date(now).toISOString()))
        .then((res) => {
            if (res?.error) warnOnce('purge', res.error);
        })
        .catch((err) => warnOnce('purge', err));
}

/** Writes the token. Returns true when it is stored durably, false when the caller must fall back. */
async function set(key, value, ttlSec) {
    const kind = kindOf(key);
    const userId = value?.userId;
    if (!supabase || !kind || !userId) return false;
    try {
        const { error } = await supabase.from(TABLE).upsert({
            key_hash: keyHash(key),
            kind,
            user_id: userId,
            data: value,
            expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
        });
        if (error) {
            warnOnce('write', error);
            return false;
        }
        purgeExpiredSoon();
        return true;
    } catch (err) {
        warnOnce('write', err);
        return false;
    }
}

/** The stored value, null when there is no live token under this key, undefined when the store is unavailable. */
async function get(key) {
    if (!supabase || !isDurableKey(key)) return undefined;
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .select('data')
            .eq('key_hash', keyHash(key))
            .gt('expires_at', new Date().toISOString())
            .maybeSingle();
        if (error) {
            warnOnce('read', error);
            return undefined;
        }
        return data ? data.data : null;
    } catch (err) {
        warnOnce('read', err);
        return undefined;
    }
}

/** Removes the token. Best effort: a token that outlives this call still expires on its own. */
async function del(key) {
    if (!supabase || !isDurableKey(key)) return;
    try {
        const { error } = await supabase.from(TABLE).delete().eq('key_hash', keyHash(key));
        if (error) warnOnce('delete', error);
    } catch (err) {
        warnOnce('delete', err);
    }
}

/** Removes every token of the given kinds for one user — used when all their sessions must end. */
async function deleteForUser(userId, kinds) {
    if (!supabase || !userId) return;
    try {
        const { error } = await supabase.from(TABLE).delete().eq('user_id', userId).in('kind', kinds);
        if (error) warnOnce('delete-for-user', error);
    } catch (err) {
        warnOnce('delete-for-user', err);
    }
}

function _resetForTests() {
    warned.clear();
    lastPurgeAt = 0;
}

module.exports = { set, get, del, deleteForUser, isDurableKey, keyHash, _resetForTests };
