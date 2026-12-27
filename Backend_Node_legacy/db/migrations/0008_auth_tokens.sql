-- Sign-in, password-reset and email-verification tokens, kept where they survive.
--
-- These lived only in Redis. The Redis store on the host is a free instance with no persistence, and it was
-- suspended for three weeks after a billing lapse; whenever it is gone the API falls back to process memory, so
-- every restart and every deploy signed every user out and broke every reset and verification link in flight.
-- Redis keeps what can be lost without anyone noticing (rate-limit windows, short OTPs, caches, live
-- positions). What a person is holding a link or a cookie for belongs here.
--
-- No usable token is stored. `key_hash` is the SHA-256 of the lookup key, and the key itself is already built
-- from the SHA-256 of the refresh token, so a copy of this table signs nobody in and resets no password.

CREATE TABLE IF NOT EXISTS auth_tokens (
    key_hash   TEXT PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('refresh', 'rotated_refresh', 'email_verify', 'password_reset')),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data       JSONB NOT NULL DEFAULT '{}'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "End every session for this user" (password reset, refresh-token reuse) and the hourly purge of expired rows.
CREATE INDEX IF NOT EXISTS auth_tokens_user_kind_idx ON auth_tokens (user_id, kind);
CREATE INDEX IF NOT EXISTS auth_tokens_expires_idx   ON auth_tokens (expires_at);

-- Same layers as every other application table (0005, 0007): the public API roles hold no privileges, row-level
-- security is on, and a restrictive policy refuses them outright. Only the API's service role reaches it.
ALTER TABLE auth_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON auth_tokens FROM anon, authenticated;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.auth_tokens'::regclass AND polname = 'api_only') THEN
        CREATE POLICY api_only ON public.auth_tokens AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    END IF;
END
$$;
