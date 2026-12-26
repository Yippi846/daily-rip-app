// Player profile: the local save data for Daily Rip.
// Pure functions over a plain object. The caller loads and saves it.

import { BOSS_REWARD_RARITY, CARDS, NORMAL_CARDS, RARITIES, SEASON_REWARD_RARITY, SPECIAL_RARITY, getCard } from './cards.js';
import { BATTLE_REWARD, DEFAULT_USER, openRip, ripStatus } from './game.js';
import { mergeUpgrades, normalizeUpgrades, statsAt, upgradeSpend, upgradesFor } from './upgrade.js';
import { normalizeVariantStyle, variantRank } from './shop.js';
import { mergeSeasons, normalizeSeasons, seasonForTime } from './seasons.js';
import { mergeStory, normalizeStory } from './story.js';
import { mergeNicknames, normalizeFusions, normalizeNicknames } from './fusion.js';

function normalizeVariants(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const card of NORMAL_CARDS) {
    const style = normalizeVariantStyle(raw[card.id]);
    if (style) out[card.id] = style;
  }
  return out;
}

/** The last online team (up to 3 card ids in fight order). Bad ids are dropped. */
export function normalizeOnlineTeam(raw, fusions = []) {
  if (!Array.isArray(raw)) return [];
  const fusedIds = new Set((Array.isArray(fusions) ? fusions : []).map((card) => card && card.id));
  const ids = [];
  for (const value of raw) {
    const id = typeof value === 'string' ? value : '';
    if (!id || ids.includes(id) || (!getCard(id) && !fusedIds.has(id))) continue;
    ids.push(id);
    if (ids.length === 3) break;
  }
  return ids;
}

export const PROFILE_VERSION = 1;

export function defaultProfile() {
  return {
    version: PROFILE_VERSION,
    name: 'Player',
    coins: 0,
    extraRips: 0,
    // Wallet counters. A balance is always earned minus spent, so a spend is
    // never undone when two saves merge. Old saves have no counters: their
    // balance is counted as earned.
    coinsEarned: 0,
    coinsSpent: 0,
    ripsEarned: 0,
    ripsSpent: 0,
    lastRipDay: null,
    collection: {},
    levels: {},
    evolved: {},
    // Shop art variants by card id: 'gold' or 'holo'. Border only, no stats.
    variants: {},
    // Fused cards owned by this player (bonus cards, never in packs or trades).
    fusions: [],
    // Card nicknames by card id, plus the time stamp of the last change.
    nicknames: {},
    nicknameStamps: {},
    // Time stamp of the last trade that changed each card on this account.
    // A save from another device with an older time stamp cannot bring a
    // traded-away card back or undo a card received in a trade.
    traded: {},
    // Time stamp of the last gift that changed each card. Gifts use their own
    // map so a gift cannot count as a trade for the First Trade achievement.
    gifted: {},
    // Time stamp of the last fusion that consumed a card. A stale save from
    // another device cannot bring a card used up in a fusion back.
    fusedStamps: {},
    // Small flags for achievements. Old saves default to false / zero.
    ripAllUsed: false,
    onlineWins: 0,
    // Monthly season wins and losses by month key, e.g. { '2026-12': { wins: 3, losses: 1 } }.
    seasons: {},
    // Story mode chapters cleared, e.g. { cleared: [1, 2] }.
    story: { cleared: [], choice: null },
    // Last online 3v3 team, in fight order, e.g. ['star-whale', 'crystal-owl', 'moss-golem'].
    onlineTeam: [],
    // Sound switch for the short sound effects. On by default.
    sound: true,
    record: { wins: 0, losses: 0, streak: 0, bestStreak: 0 },
  };
}

/**
 * Settle one wallet (coins or extra rips) from its counters and its balance.
 * The counters only go up. When the balance is lower than earned minus spent
 * (an older app version that only sends the balance), the difference counts as
 * spent. When it is higher, the difference counts as earned.
 */
function settleWallet(rawEarned, rawSpent, rawBalance) {
  const hasLedger =
    rawEarned !== undefined &&
    rawEarned !== null &&
    rawSpent !== undefined &&
    rawSpent !== null;
  let earned = Math.max(0, Math.floor(Number(rawEarned) || 0));
  let spent = Math.max(0, Math.floor(Number(rawSpent) || 0));
  if (!hasLedger) {
    earned = Math.max(0, Math.floor(Number(rawBalance) || 0));
    spent = 0;
  } else {
    const balance = Math.max(0, Math.floor(Number(rawBalance) || 0));
    const expected = earned - spent;
    if (balance > expected) earned = spent + balance;
    else if (balance < expected) spent = earned - balance;
  }
  return { earned, spent, balance: Math.max(0, earned - spent) };
}

/** Turn loaded data (or null) into a safe profile object. */
export function normalizeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;

  // Before the full card list loads (first screen), keep the saved card keys
  // as they are. Once the catalog is in memory, unknown ids are dropped.
  const haveCatalog = CARDS.length > 0;
  const cleanCardMap = (source, keep) => {
    const out = {};
    if (!source || typeof source !== 'object') return out;
    if (haveCatalog) {
      for (const card of CARDS) {
        const value = keep(source[card.id]);
        if (value !== undefined) out[card.id] = value;
      }
    } else {
      for (const [id, rawValue] of Object.entries(source)) {
        const value = keep(rawValue);
        if (value !== undefined) out[id] = value;
      }
    }
    return out;
  };
  const positiveQty = (value) => {
    const qty = Math.floor(Number(value));
    return Number.isFinite(qty) && qty > 0 ? qty : undefined;
  };
  const positiveStamp = (value) => {
    const stamp = Math.floor(Number(value));
    return Number.isFinite(stamp) && stamp > 0 ? stamp : undefined;
  };
  const collection = cleanCardMap(raw.collection, positiveQty);

  const record = raw.record && typeof raw.record === 'object' ? raw.record : {};
  const wins = Math.max(0, Math.floor(Number(record.wins) || 0));
  const losses = Math.max(0, Math.floor(Number(record.losses) || 0));
  const streak = Math.max(0, Math.floor(Number(record.streak) || 0));
  const bestStreak = Math.max(streak, Math.floor(Number(record.bestStreak) || 0));

  const lastRipDay =
    typeof raw.lastRipDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastRipDay)
      ? raw.lastRipDay
      : null;

  const coins = settleWallet(raw.coinsEarned, raw.coinsSpent, raw.coins);
  const rips = settleWallet(raw.ripsEarned, raw.ripsSpent, raw.extraRips);

  const traded = cleanCardMap(raw.traded, positiveStamp);
  const gifted = cleanCardMap(raw.gifted, positiveStamp);
  const fusedStamps = cleanCardMap(raw.fusedStamps, positiveStamp);

  // Card levels and evolved forms. Band cards and unknown ids are dropped.
  const { levels, evolved } = normalizeUpgrades(raw.levels, raw.evolved);
  const variants = normalizeVariants(raw.variants);
  // Fused cards are bonus cards stored in this save. Nicknames are kept only for
  // real cards (catalog cards) and owned fused cards.
  const fusions = normalizeFusions(raw.fusions);
  let knownIds = null;
  if (haveCatalog) {
    knownIds = new Set(CARDS.map((card) => card.id));
    for (const fused of fusions) knownIds.add(fused.id);
  }
  const { nicknames, nicknameStamps } = normalizeNicknames(raw.nicknames, raw.nicknameStamps, knownIds);
  const ripAllUsed = raw.ripAllUsed === true;
  const onlineWins = Math.max(0, Math.floor(Number(raw.onlineWins) || 0));
  const seasons = normalizeSeasons(raw.seasons);
  // Every coin spent on upgrades is also in the coinsSpent counter.
  const spentOnUpgrades = upgradeSpend({ levels, evolved });
  const coinsSpent = Math.max(coins.spent, spentOnUpgrades);
  const coinsEarned = Math.max(coins.earned, coinsSpent);

  return {
    version: PROFILE_VERSION,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 24) : 'Player',
    coins: Math.max(0, coinsEarned - coinsSpent),
    extraRips: rips.balance,
    coinsEarned,
    coinsSpent,
    ripsEarned: rips.earned,
    ripsSpent: rips.spent,
    lastRipDay,
    collection,
    levels,
    evolved,
    variants,
    fusions,
    nicknames,
    nicknameStamps,
    traded,
    gifted,
    fusedStamps,
    ripAllUsed,
    onlineWins,
    seasons,
    story: normalizeStory(raw.story),
    onlineTeam: normalizeOnlineTeam(raw.onlineTeam, fusions),
    sound: raw.sound !== false,
    record: { wins, losses, streak, bestStreak },
  };
}

/** The game rules use the bot's field names. Convert between the two. */
function toUser(profile) {
  return {
    last_rip_day: profile.lastRipDay,
    extra_rips: profile.extraRips,
    coins: profile.coins,
  };
}

/** Daily rip status for a profile (free rip, extra rips, reset time). */
export function profileRipStatus(profile, now = new Date()) {
  return ripStatus(toUser(profile), now);
}

/**
 * Open a pack for the profile. Pure: returns the new profile plus the cards.
 * Free rip first, then extra rips. Returns { ok: false, reason: 'no_rips' } when
 * there is nothing to open.
 */
export function openRipForProfile(profile, now = new Date(), rng = Math.random) {
  const current = normalizeProfile(profile);
  const result = openRip(toUser(current), now, rng);
  if (!result.ok) return { ok: false, reason: result.reason, profile: current, cards: [] };

  const newCardIds = [];
  for (const card of result.cards) {
    if (!current.collection[card.id] && !newCardIds.includes(card.id)) newCardIds.push(card.id);
  }

  const collection = { ...current.collection };
  for (const card of result.cards) {
    collection[card.id] = (collection[card.id] ?? 0) + 1;
  }

  // Using an extra rip is a real spend: the ripsSpent counter goes up, so a
  // later sync can never bring the used ticket back.
  const next = {
    ...current,
    collection,
    lastRipDay: result.user.last_rip_day,
    extraRips: result.user.extra_rips,
    ripsSpent: current.ripsSpent + (result.used_extra ? 1 : 0),
  };

  return {
    ok: true,
    profile: next,
    cards: result.cards,
    newCardIds,
    usedExtra: result.used_extra,
  };
}

/** How many rips the profile can open right now: the free rip plus extra rips. */
export function availableRips(profile, now = new Date()) {
  const status = profileRipStatus(profile, now);
  return (status.free ? 1 : 0) + status.extraRips;
}

/**
 * Open every rip the profile has right now, one after another.
 * The free rip is used first, then extra rips. Never gives extra rips and
 * never opens more than availableRips(). Returns { ok: false, reason: 'no_rips' }
 * when there is nothing to open.
 */
export function openAllRipsForProfile(profile, now = new Date(), rng = Math.random) {
  let current = normalizeProfile(profile);
  const coinsBefore = current.coins;
  const extraBefore = current.extraRips;
  const limit = availableRips(current, now);
  const packs = [];
  const pulled = [];

  for (let i = 0; i < limit; i += 1) {
    const result = openRipForProfile(current, now, rng);
    if (!result.ok) break;
    packs.push(result);
    for (const card of result.cards) {
      pulled.push({ card, isNew: result.newCardIds.includes(card.id) });
    }
    current = result.profile;
  }

  if (packs.length === 0) {
    return {
      ok: false,
      reason: 'no_rips',
      ripsOpened: 0,
      freeUsed: 0,
      extraUsed: 0,
      packs: [],
      pulled: [],
      rows: [],
      totalCards: 0,
      newCount: 0,
      duplicates: 0,
      coinsBefore,
      coinsAfter: current.coins,
      extraBefore,
      extraAfter: current.extraRips,
      profile: current,
    };
  }

  // The "Rip all" button was used for at least one pack.
  current = { ...current, ripAllUsed: true };

  // One row per card pulled in this run, with how many copies came out.
  const rows = [];
  const rowById = new Map();
  for (const item of pulled) {
    let row = rowById.get(item.card.id);
    if (!row) {
      row = { card: item.card, count: 0, isNew: false };
      rowById.set(item.card.id, row);
      rows.push(row);
    }
    row.count += 1;
    if (item.isNew) row.isNew = true;
  }

  const totalCards = pulled.length;
  const newCount = rows.filter((row) => row.isNew).length;
  const freeUsed = packs.filter((pack) => !pack.usedExtra).length;
  const extraUsed = packs.filter((pack) => pack.usedExtra).length;

  return {
    ok: true,
    reason: null,
    ripsOpened: packs.length,
    freeUsed,
    extraUsed,
    packs,
    pulled,
    rows,
    totalCards,
    newCount,
    duplicates: totalCards - newCount,
    coinsBefore,
    coinsAfter: current.coins,
    extraBefore,
    extraAfter: current.extraRips,
    profile: current,
  };
}

/**
 * Save the result of one battle.
 * `outcome` is { won, reward = true }. A win gives 25 coins and 1 extra rip
 * when `reward` is true. Pass-and-play battles use reward: false.
 */
export function recordBattle(profile, { won, reward = true, online = false, now = Date.now() }) {
  const current = normalizeProfile(profile);
  const record = { ...current.record };
  const seasonKey = seasonForTime(now).key;
  const seasons = { ...current.seasons };
  const seasonRow = { ...(seasons[seasonKey] || { wins: 0, losses: 0 }) };
  if (won) seasonRow.wins += 1;
  else seasonRow.losses += 1;
  seasons[seasonKey] = seasonRow;
  let coins = current.coins;
  let extraRips = current.extraRips;
  let coinsEarned = current.coinsEarned;
  let ripsEarned = current.ripsEarned;
  let onlineWins = current.onlineWins;

  if (won) {
    record.wins += 1;
    record.streak += 1;
    record.bestStreak = Math.max(record.bestStreak, record.streak);
    if (online) onlineWins += 1;
    if (reward) {
      coins += BATTLE_REWARD.coins;
      extraRips += BATTLE_REWARD.extraRips;
      coinsEarned += BATTLE_REWARD.coins;
      ripsEarned += BATTLE_REWARD.extraRips;
    }
  } else {
    record.losses += 1;
    record.streak = 0;
  }

  return { ...current, record, seasons, coins, extraRips, coinsEarned, ripsEarned, onlineWins };
}

/**
 * Spend coins from the wallet. Pure: returns { ok, profile } or
 * { ok: false, error }. The spend goes into the coinsSpent counter, so syncing
 * with any save never gives the coins back.
 */
export function spendCoins(profile, amount) {
  const current = normalizeProfile(profile);
  const cost = Math.floor(Number(amount));
  if (!Number.isFinite(cost) || cost <= 0) return { ok: false, error: 'bad_amount' };
  if (current.coins < cost) return { ok: false, error: 'not_enough_coins', coins: current.coins };
  return {
    ok: true,
    cost,
    profile: { ...current, coins: current.coins - cost, coinsSpent: current.coinsSpent + cost },
  };
}

/** True when the profile has any progress worth keeping (cards, coins, rips or battles). */
export function hasProgress(profile) {
  const current = normalizeProfile(profile);
  return (
    Object.keys(current.collection).length > 0 ||
    Object.keys(current.levels).length > 0 ||
    Object.keys(current.evolved).length > 0 ||
    Object.keys(current.variants).length > 0 ||
    current.fusions.length > 0 ||
    Object.keys(current.nicknames).length > 0 ||
    current.coins > 0 ||
    current.extraRips > 0 ||
    current.lastRipDay !== null ||
    current.story.cleared.length > 0 ||
    current.story.choice !== null ||
    current.record.wins > 0 ||
    current.record.losses > 0
  );
}

/**
 * Combine two saves of the same player without losing progress made on either
 * side. Used when an offline save syncs to the account and when two devices
 * have each played since the last sync.
 * - Collection: every card kept, the higher quantity per card wins. For an
 *   evolved card the copy count comes from the side with the higher stage, so
 *   an older save with 3 copies never gives back the copies that evolving took.
 * - Card levels and evolution: the higher level and the higher stage win.
 * - Card variants: the better style wins (holo over gold). A variant is only
 *   a border on the card, so a trade never moves it.
 * - Coins and extra rips: earned and spent are tracked separately. The higher
 *   earned total is kept. For coins the spent total also covers every upgrade
 *   and evolution in the merged save, so upgrading on two devices is paid for
 *   in full and a spend is never undone by an older save. The balance is
 *   earned minus spent. Merging the same save twice changes nothing.
 * - Daily rip: the later reset day wins, so a used free rip stays used.
 * - Battle record: higher wins, losses and best streak win. The current streak
 *   comes from the side that played more battles.
 */
export function mergeProfiles(a, b) {
  const left = normalizeProfile(a);
  const right = normalizeProfile(b);
  const { levels, evolved } = mergeUpgrades(left, right);
  const variants = {};
  for (const card of NORMAL_CARDS) {
    const leftStyle = left.variants[card.id];
    const rightStyle = right.variants[card.id];
    const style = variantRank(leftStyle) >= variantRank(rightStyle) ? leftStyle : rightStyle;
    if (style) variants[card.id] = style;
  }
  // Fused cards are kept from both saves (same id wins once). Nicknames follow
  // their time stamps, so a cleared nickname stays cleared.
  const fusedById = new Map();
  for (const fused of [...left.fusions, ...right.fusions]) {
    if (fused && fused.id && !fusedById.has(fused.id)) fusedById.set(fused.id, fused);
  }
  const fusions = normalizeFusions([...fusedById.values()]);
  const { nicknames, nicknameStamps } = mergeNicknames(left, right);
  const collection = {};
  const traded = {};
  const gifted = {};
  const fusedStamps = {};
  for (const card of CARDS) {
    const leftCount = left.collection[card.id] ?? 0;
    const rightCount = right.collection[card.id] ?? 0;
    const leftTrade = left.traded[card.id] ?? 0;
    const rightTrade = right.traded[card.id] ?? 0;
    const leftGift = left.gifted[card.id] ?? 0;
    const rightGift = right.gifted[card.id] ?? 0;
    const leftFuse = left.fusedStamps[card.id] ?? 0;
    const rightFuse = right.fusedStamps[card.id] ?? 0;
    const tradeStamp = Math.max(leftTrade, rightTrade);
    const giftStamp = Math.max(leftGift, rightGift);
    const fuseStamp = Math.max(leftFuse, rightFuse);
    if (tradeStamp > 0) traded[card.id] = tradeStamp;
    if (giftStamp > 0) gifted[card.id] = giftStamp;
    if (fuseStamp > 0) fusedStamps[card.id] = fuseStamp;
    const leftStamp = Math.max(leftTrade, leftGift, leftFuse);
    const rightStamp = Math.max(rightTrade, rightGift, rightFuse);
    let qty;
    if (leftStamp !== rightStamp) {
      // A trade or gift changed this card on one side. The side with the newer
      // time stamp wins, so a stale save cannot undo the transfer.
      const winner = leftStamp > rightStamp ? left : right;
      qty = winner.collection[card.id] ?? 0;
      const level = winner.levels[card.id] ?? 1;
      const stage = winner.evolved[card.id] ?? 1;
      if (level > 1 || stage > 1) levels[card.id] = level;
      else delete levels[card.id];
      if (stage > 1) evolved[card.id] = stage;
      else delete evolved[card.id];
    } else {
      qty = Math.max(leftCount, rightCount);
      const mergedStage = evolved[card.id] ?? 1;
      if (mergedStage > 1) {
        const leftStage = left.evolved[card.id] ?? 1;
        const rightStage = right.evolved[card.id] ?? 1;
        if (leftStage === rightStage) qty = Math.max(leftCount, rightCount);
        else if (leftStage === mergedStage) qty = leftCount;
        else qty = rightCount;
      }
    }
    if (qty > 0) collection[card.id] = qty;
  }
  let lastRipDay = left.lastRipDay;
  if (!lastRipDay || (right.lastRipDay && right.lastRipDay > lastRipDay)) lastRipDay = right.lastRipDay;
  const leftGames = left.record.wins + left.record.losses;
  const rightGames = right.record.wins + right.record.losses;
  const streak =
    leftGames > rightGames
      ? left.record.streak
      : rightGames > leftGames
        ? right.record.streak
        : Math.max(left.record.streak, right.record.streak);

  const coinsEarned = Math.max(left.coinsEarned, right.coinsEarned);
  const coinsSpent = Math.max(
    left.coinsSpent,
    right.coinsSpent,
    upgradeSpend({ levels, evolved }),
  );
  const earned = Math.max(coinsEarned, coinsSpent);
  const ripsEarned = Math.max(left.ripsEarned, right.ripsEarned);
  const ripsSpent = Math.max(left.ripsSpent, right.ripsSpent);

  return {
    version: PROFILE_VERSION,
    name: left.name !== 'Player' ? left.name : right.name,
    coins: Math.max(0, earned - coinsSpent),
    extraRips: Math.max(0, ripsEarned - ripsSpent),
    coinsEarned: earned,
    coinsSpent,
    ripsEarned,
    ripsSpent,
    lastRipDay,
    collection,
    levels,
    evolved,
    variants,
    fusions,
    nicknames,
    nicknameStamps,
    traded,
    gifted,
    fusedStamps,
    ripAllUsed: left.ripAllUsed || right.ripAllUsed,
    onlineWins: Math.max(left.onlineWins, right.onlineWins),
    seasons: mergeSeasons(left.seasons, right.seasons),
    story: mergeStory(left.story, right.story),
    // The newer save (right) wins when it carries a full team choice.
    onlineTeam: right.onlineTeam.length === 3 ? right.onlineTeam : left.onlineTeam,
    // The newer save (right) wins for the Sound switch, so turning it off or on syncs.
    sound: right.sound,
    record: {
      wins: Math.max(left.record.wins, right.record.wins),
      losses: Math.max(left.record.losses, right.record.losses),
      streak,
      bestStreak: Math.max(left.record.bestStreak, right.record.bestStreak),
    },
  };
}

/** Rarity rank for sorting: the special cards first, then legendary down to common. */
export function rarityRank(rarity) {
  if (rarity === BOSS_REWARD_RARITY) return RARITIES.length + 3;
  if (rarity === SEASON_REWARD_RARITY) return RARITIES.length + 2;
  if (rarity === SPECIAL_RARITY) return RARITIES.length + 1;
  if (rarity === 'joke') return RARITIES.length;
  return RARITIES.indexOf(rarity);
}

/** Owned cards, best rarity first, then by name. */
export function collectionRows(profile) {
  const current = normalizeProfile(profile);
  return CARDS.filter((card) => current.collection[card.id] > 0)
    .map((card) => ({ card, quantity: current.collection[card.id] }))
    .sort((a, b) => {
      const rarity = rarityRank(b.card.rarity) - rarityRank(a.card.rarity);
      return rarity !== 0 ? rarity : a.card.name.localeCompare(b.card.name);
    });
}

/**
 * Cards in the collection screen with the owned quantity (0 when not owned).
 * The special band cards are listed only for the player who owns them.
 */
export function catalogRows(profile) {
  const current = normalizeProfile(profile);
  return CARDS.filter(
    (card) => RARITIES.includes(card.rarity) || current.collection[card.id] > 0,
  ).map((card) => ({ card, quantity: current.collection[card.id] ?? 0 }));
}

/** Sort owned cards from strongest to weakest, using real level and stage stats. */
export function ownedCardsByPower(profile) {
  const current = normalizeProfile(profile);
  const baseCards = Object.keys(current.collection)
    .map((id) => getCard(id))
    .filter(Boolean);
  return [...baseCards, ...current.fusions]
    .map((card) => {
      const { level, stage } = upgradesFor(current, card.id);
      const stats = statsAt(card, level, stage);
      return { card, power: stats.attack + stats.health, attack: stats.attack };
    })
    .sort(
      (a, b) =>
        b.power - a.power ||
        b.attack - a.attack ||
        a.card.name.localeCompare(b.card.name),
    )
    .map((row) => row.card);
}

/** The strongest owned card, or null when the collection is empty. */
export function strongestCard(profile) {
  return ownedCardsByPower(profile)[0] ?? null;
}

/** Total copies of every card. */
export function totalCards(profile) {
  const current = normalizeProfile(profile);
  return Object.values(current.collection).reduce((sum, qty) => sum + qty, 0);
}

export { BATTLE_REWARD, DEFAULT_USER };
