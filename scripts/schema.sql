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
CREATE TABLE IF NOT EXISTS trade_offers (id TEXT PRIMARY KEY, from_key TEXT NOT NULL, to_key TEXT NOT NULL, give_card TEXT NOT NULL, want_card TEXT NOT NULL, give_stage INTEGER NOT NULL, want_stage INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS trade_offers_from ON trade_offers (from_key);
CREATE INDEX IF NOT EXISTS trade_offers_to ON trade_offers (to_key);
CREATE TABLE IF NOT EXISTS daily_quests (name_key TEXT NOT NULL, day TEXT NOT NULL, quest_id TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (name_key, day, quest_id));
CREATE INDEX IF NOT EXISTS daily_quests_day ON daily_quests (day);
CREATE TABLE IF NOT EXISTS login_streaks (name_key TEXT PRIMARY KEY, streak INTEGER NOT NULL, last_day TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shop_purchases (name_key TEXT NOT NULL, purchase_id TEXT NOT NULL, item TEXT NOT NULL, cost INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (name_key, purchase_id));
CREATE INDEX IF NOT EXISTS shop_purchases_name ON shop_purchases (name_key);
CREATE TABLE IF NOT EXISTS achievements (name_key TEXT NOT NULL, achievement_id TEXT NOT NULL, earned_at INTEGER NOT NULL, PRIMARY KEY (name_key, achievement_id));
CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, sender_key TEXT NOT NULL, receiver_key TEXT NOT NULL, card_id TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 1, day TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(sender_key, day), UNIQUE(receiver_key, card_id, day));
CREATE INDEX IF NOT EXISTS gifts_receiver ON gifts (receiver_key, created_at);
CREATE INDEX IF NOT EXISTS gifts_sender ON gifts (sender_key, created_at);
CREATE TABLE IF NOT EXISTS seasons (season_key TEXT PRIMARY KEY, number INTEGER NOT NULL, name TEXT NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, finalized_at INTEGER);
CREATE TABLE IF NOT EXISTS season_rewards (season_key TEXT NOT NULL, place INTEGER NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL, wins INTEGER NOT NULL, card_id TEXT NOT NULL, awarded_at INTEGER NOT NULL, PRIMARY KEY (season_key, place), UNIQUE (season_key, name_key));
CREATE INDEX IF NOT EXISTS season_rewards_name ON season_rewards (name_key);
CREATE TABLE IF NOT EXISTS account_locks (name_key TEXT PRIMARY KEY, locked_at INTEGER NOT NULL, reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS daily_pulls (name_key TEXT NOT NULL, day TEXT NOT NULL, pulls INTEGER NOT NULL DEFAULT 0, observed INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (name_key, day));
CREATE TABLE IF NOT EXISTS battle_rewards (name_key TEXT NOT NULL, win_id TEXT NOT NULL, day TEXT NOT NULL, awarded_at INTEGER NOT NULL, coins INTEGER NOT NULL, rips INTEGER NOT NULL, PRIMARY KEY (name_key, win_id));
CREATE TABLE IF NOT EXISTS security_flags (id INTEGER PRIMARY KEY AUTOINCREMENT, name_key TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL, reviewed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS boss_weeks (week_key TEXT PRIMARY KEY, boss_card_id TEXT NOT NULL, boss_base_card_id TEXT NOT NULL DEFAULT '', boss_name TEXT NOT NULL, max_hp INTEGER NOT NULL, hp INTEGER NOT NULL, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, finalized_at INTEGER, winner_name TEXT);
CREATE TABLE IF NOT EXISTS boss_damage (week_key TEXT NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL, damage INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0, fights INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (week_key, name_key));
CREATE TABLE IF NOT EXISTS boss_fights (name_key TEXT NOT NULL, fight_id TEXT NOT NULL, week_key TEXT NOT NULL, day TEXT NOT NULL, damage INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, finished_at INTEGER, PRIMARY KEY (name_key, fight_id));
CREATE TABLE IF NOT EXISTS boss_tries (name_key TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, last_fight_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (name_key, day));
CREATE TABLE IF NOT EXISTS boss_rewards (week_key TEXT NOT NULL, name_key TEXT NOT NULL, name TEXT NOT NULL, place INTEGER NOT NULL, damage INTEGER NOT NULL, coins INTEGER NOT NULL, card_id TEXT, awarded_at INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, paid_at INTEGER, PRIMARY KEY (week_key, name_key));
CREATE INDEX IF NOT EXISTS boss_rewards_name ON boss_rewards (name_key);
