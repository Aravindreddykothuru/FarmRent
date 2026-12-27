/**
 * Sign-in, reset and verification tokens are kept in Postgres so they survive Redis going away (migration 0008).
 *
 * Two promises are checked here. The table never holds a token anyone could present, only a hash of its lookup
 * key. And the store never throws: when the database refuses or is missing the table, it says so, and the auth
 * controller falls back to Redis and memory exactly as before.
 */

const mockCalls = [];
let mockNextResult = { data: null, error: null };

// A stand-in for supabase-js: every chained call is recorded, and awaiting the chain yields `mockNextResult`.
function mockChain(table) {
    const record = { table, ops: [] };
    mockCalls.push(record);
    const builder = {
        then(resolve, reject) {
            return Promise.resolve(mockNextResult).then(resolve, reject);
        },
    };
    for (const op of ['upsert', 'select', 'delete', 'eq', 'gt', 'lt', 'in', 'maybeSingle']) {
        builder[op] = (...args) => {
            record.ops.push([op, ...args]);
            return builder;
        };
    }
    return builder;
}

jest.mock('../../lib/supabase', () => ({ from: (table) => mockChain(table) }));
jest.mock('../../lib/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const store = require('../../lib/authTokenStore');

const USER = '6f1c2b8e-0000-4000-8000-000000000001';

beforeEach(() => {
    mockCalls.length = 0;
    mockNextResult = { data: null, error: null };
    store._resetForTests();
});

const opsOf = (record, name) => record.ops.filter(([op]) => op === name);

describe('which keys are durable', () => {
    test('refresh, rotated refresh, email verification and password reset', () => {
        expect(store.isDurableKey('rfsh:abc')).toBe(true);
        expect(store.isDurableKey('rotated_rfsh:abc')).toBe(true);
        expect(store.isDurableKey('emailverify:abc')).toBe(true);
        expect(store.isDurableKey('pwreset:abc')).toBe(true);
    });

    test('short-lived codes and everything else stay in Redis', () => {
        for (const key of ['otp:1', 'reg-otp:9876543210', 'login-otp:1', 'reg-email-otp:a@b.c', 'sess:1', 'user:profile:1']) {
            expect(store.isDurableKey(key)).toBe(false);
        }
    });
});

describe('set', () => {
    test('stores a hash of the key with its kind, owner and expiry — never the token', async () => {
        const raw = 'a'.repeat(64);
        const before = Date.now();
        await expect(store.set(`pwreset:${raw}`, { userId: USER, email: 'x@y.z' }, 3600)).resolves.toBe(true);

        const [, row] = opsOf(mockCalls[0], 'upsert')[0];
        expect(mockCalls[0].table).toBe('auth_tokens');
        expect(row.kind).toBe('password_reset');
        expect(row.user_id).toBe(USER);
        expect(row.key_hash).toBe(store.keyHash(`pwreset:${raw}`));
        expect(row.key_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(JSON.stringify(row)).not.toContain(raw);
        const expires = Date.parse(row.expires_at);
        expect(expires).toBeGreaterThanOrEqual(before + 3600 * 1000);
        expect(expires).toBeLessThanOrEqual(Date.now() + 3600 * 1000);
    });

    test('answers false when the database refuses, so the caller falls back', async () => {
        mockNextResult = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.auth_tokens'" } };
        await expect(store.set('rfsh:h', { userId: USER }, 60)).resolves.toBe(false);
    });

    test('answers false, without touching the database, for a key it does not own or a value with no owner', async () => {
        await expect(store.set('otp:1', { userId: USER }, 60)).resolves.toBe(false);
        await expect(store.set('rfsh:h', { sessionId: 's' }, 60)).resolves.toBe(false);
        expect(mockCalls).toHaveLength(0);
    });
});

describe('get', () => {
    test('returns the stored value for a live token', async () => {
        mockNextResult = { data: { data: { userId: USER, sessionId: 's1' } }, error: null };
        await expect(store.get('rfsh:h')).resolves.toEqual({ userId: USER, sessionId: 's1' });
        expect(opsOf(mockCalls[0], 'eq')[0]).toEqual(['eq', 'key_hash', store.keyHash('rfsh:h')]);
        expect(opsOf(mockCalls[0], 'gt')[0][1]).toBe('expires_at');
    });

    test('null means "no such token"; undefined means "could not ask"', async () => {
        await expect(store.get('rfsh:h')).resolves.toBeNull();
        mockNextResult = { data: null, error: { message: 'TypeError: fetch failed' } };
        await expect(store.get('rfsh:h')).resolves.toBeUndefined();
    });
});

describe('removal', () => {
    test('del removes by hash', async () => {
        await store.del('emailverify:t');
        expect(opsOf(mockCalls[0], 'delete')).toHaveLength(1);
        expect(opsOf(mockCalls[0], 'eq')[0]).toEqual(['eq', 'key_hash', store.keyHash('emailverify:t')]);
    });

    test('deleteForUser removes only the named kinds for that user', async () => {
        await store.deleteForUser(USER, ['refresh']);
        expect(opsOf(mockCalls[0], 'eq')[0]).toEqual(['eq', 'user_id', USER]);
        expect(opsOf(mockCalls[0], 'in')[0]).toEqual(['in', 'kind', ['refresh']]);
    });

    test('a failing database never throws out of the store', async () => {
        mockNextResult = Promise.reject(new Error('socket hang up'));
        mockNextResult.catch(() => {});
        await expect(store.del('rfsh:h')).resolves.toBeUndefined();
        await expect(store.deleteForUser(USER, ['refresh'])).resolves.toBeUndefined();
        await expect(store.get('rfsh:h')).resolves.toBeUndefined();
        await expect(store.set('rfsh:h', { userId: USER }, 60)).resolves.toBe(false);
    });
});
