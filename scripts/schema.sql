-- Daily Rip online database schema (Cloudflare D1, database daily-rip-online).
-- The Worker also makes these tables at start-up (CREATE TABLE IF NOT EXISTS in
-- app/js/online-core.js), so this file is safe to run again and again.
-- Load it with:
--   npx --yes wrangler@4 d1 execute daily-rip-online --remote --file=scripts/schema.sql --yes

CREATE TABLE IF NOT EXISTS usernames (name_key TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS credentials (name_key TEXT PRIMARY KEY, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, name_key TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS progress (name_key TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS friends (name_key TEXT NOT NULL, friend_key TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (name_key, friend_key));
CREATE TABLE IF NOT EXISTS presence (name_key TEXT PRIMARY KEY, last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites (to_key TEXT PRIMARY KEY, data TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS signin_attempts (limit_key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL, locked_until INTEGER NOT NULL);
