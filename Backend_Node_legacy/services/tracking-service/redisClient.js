const { createClient } = require('redis');
const logger = require('../../lib/logger');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Exponential back-off config for startup ping loop
const MAX_STARTUP_RETRIES = 8;
const INITIAL_DELAY_MS = 200; // first retry after 200 ms
const MAX_DELAY_MS = 5000; // cap each delay at 5 s

// Every caller checks `isReady` and has a fallback, so an outage costs nothing but reconnect attempts. Those back
// off to one every 30 seconds: Redis was once away for three weeks, and the default retried every couple of
// seconds per client for all of it.
const MAX_RECONNECT_DELAY_MS = 30_000;
const reconnectStrategy = (retries) => Math.min(500 * 2 ** Math.min(retries, 6), MAX_RECONNECT_DELAY_MS);

// 1. Standard Client for Geospatial queries (GEOADD, GEORADIUS)
const redisClient = createClient({ url: REDIS_URL, socket: { reconnectStrategy } });

// 2. Publisher Client for broadcasting real-time updates
const pubClient = redisClient.duplicate();

// 3. Subscriber Client for listening to updates across instances
const subClient = redisClient.duplicate();

// ── Error handlers ────────────────────────────────────────────────────────────
// Downgrade pre-ready errors to WARN so Docker startup timing noise is not
// logged as a hard ERROR.  After successful connection these become true errors.
// Either way an outage is reported once and then every few minutes with a count, not on every attempt.
let redisReady = false;
const ERROR_REPORT_INTERVAL_MS = 5 * 60 * 1000;

function makeErrorHandler(name) {
    let lastReportAt = 0;
    let suppressed = 0;
    return (err) => {
        const now = Date.now();
        if (now - lastReportAt < ERROR_REPORT_INTERVAL_MS) {
            suppressed += 1;
            return;
        }
        const repeats = suppressed ? ` (${suppressed} similar since the last report)` : '';
        lastReportAt = now;
        suppressed = 0;
        if (!redisReady) {
            logger.warn(`[redis] ${name} unreachable, still retrying — ${err.message}${repeats}`);
        } else {
            logger.error(`[redis] ${name} error${repeats}`, { error: err.message });
        }
    };
}

function watch(client, name) {
    let wasDown = false;
    client.on('error', makeErrorHandler(name));
    client.on('end', () => {
        wasDown = true;
    });
    client.on('reconnecting', () => {
        wasDown = true;
    });
    client.on('ready', () => {
        if (wasDown) logger.info(`[redis] ${name} connected again`);
        wasDown = false;
    });
}

watch(redisClient, 'redisClient');
watch(pubClient, 'pubClient');
watch(subClient, 'subClient');

// The pub/sub pair exists only for the Socket.IO Redis adapter (see socket.js), which a single process does not use.
const usesSocketAdapter = () => process.env.SOCKET_IO_REDIS_ADAPTER === 'true';

let hasGeoSupport = true; // Default to true, detect on connect

/**
 * Wait for a Redis client to be reachable with exponential back-off.
 * Returns once the client responds to PING, or throws after MAX_STARTUP_RETRIES.
 */
async function waitForRedis(client, label) {
    for (let attempt = 1; attempt <= MAX_STARTUP_RETRIES; attempt++) {
        try {
            if (!client.isOpen) await client.connect();
            await client.ping(); // lightweight readiness probe
            return; // success
        } catch (err) {
            const delay = Math.min(INITIAL_DELAY_MS * 2 ** (attempt - 1), MAX_DELAY_MS);
            if (attempt < MAX_STARTUP_RETRIES) {
                logger.warn(
                    `[redis] ${label} not ready (attempt ${attempt}/${MAX_STARTUP_RETRIES}). ` + `Retrying in ${delay} ms — ${err.message}`,
                );
                await new Promise((r) => setTimeout(r, delay));
            } else {
                throw new Error(`[redis] ${label} unreachable after ${MAX_STARTUP_RETRIES} attempts: ${err.message}`);
            }
        }
    }
}

const connectRedis = async () => {
    try {
        // Connect with graceful startup back-off; the pub/sub pair only when the Socket.IO adapter needs it
        await waitForRedis(redisClient, 'redisClient');
        if (usesSocketAdapter()) {
            await waitForRedis(pubClient, 'pubClient');
            await waitForRedis(subClient, 'subClient');
        }

        redisReady = true; // from here, errors are real errors

        // Detect version for Geo support
        try {
            const info = await redisClient.info('server');
            const versionMatch = info.match(/redis_version:([0-9.]+)/);
            if (versionMatch) {
                const version = versionMatch[1];
                const [major, minor] = version.split('.').map(Number);
                if (major < 3 || (major === 3 && minor < 2)) {
                    hasGeoSupport = false;
                    logger.warn(`[redis] Server version ${version} is < 3.2. Disabling GEO support.`);
                } else {
                    logger.info(`[redis] Server version ${version} supports GEO commands.`);
                }
            }
        } catch (vErr) {
            logger.warn('[redis] Failed to detect version:', { error: vErr.message });
        }

        logger.info(usesSocketAdapter() ? 'Connected to Redis (Data, Pub, Sub)' : 'Connected to Redis');
    } catch (error) {
        // Single WARN after all retries exhausted — app degrades gracefully without Redis
        logger.warn('[redis] Failed to connect to Redis after retries', { error: error.message });
    }
};

module.exports = {
    connectRedis,
    redisClient,
    pubClient,
    subClient,
    getHasGeoSupport: () => hasGeoSupport,
};
