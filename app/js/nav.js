// Bottom bar layout and menu groups (1.41.0).
// The bar shows a few calm buttons: Rip, Cards, Fight (yellow pill), Lore (the
// story stays where it was), More, Profile. All fight choices live behind the
// single Fight button; the other extra tabs live behind More.
export const NAV_BUTTONS = [
  { id: 'home', label: 'Rip', icon: '🎁', tab: 'home' },
  { id: 'collection', label: 'Cards', icon: '🃏', tab: 'collection' },
  { id: 'fight', label: 'Fight', icon: '⚔️', menu: 'fight', pill: true },
  { id: 'lore', label: 'Lore', icon: '📜', tab: 'lore' },
  { id: 'more', label: 'More', icon: '☰', menu: 'more' },
  { id: 'profile', label: 'Profile', icon: '📊', tab: 'profile' },
];

export const NAV_MENUS = {
  fight: {
    title: 'Fight',
    items: [
      { tab: 'battle', label: 'Computer fight', icon: '🤖', sub: '1 vs 1 against the computer' },
      { tab: 'online', label: 'Friend 3v3 battle', icon: '👥', sub: 'Friends, codes and public lobbies' },
      { tab: 'boss', label: 'Weekly boss', icon: '👹', sub: 'Fight the weekly boss' },
    ],
  },
  more: {
    title: 'More',
    items: [
      { tab: 'quests', label: 'Quests', icon: '🎯', sub: 'Daily quests' },
      { tab: 'shop', label: 'Shop', icon: '🛒', sub: 'Packs, coins and styles' },
      { tab: 'fusion', label: 'Fusion', icon: '🧬', sub: 'Fuse two cards' },
      { tab: 'leaderboard', label: 'Ranks', icon: '🏆', sub: 'Leaderboards' },
    ],
  },
};

export const ALL_TAB_IDS = ['home', 'collection', 'battle', 'boss', 'online', 'quests', 'shop', 'fusion', 'leaderboard', 'lore', 'profile'];

/** Which menu button should look active for a tab, or '' for a direct button. */
export function navMenuForTab(tab) {
  if (NAV_MENUS.fight.items.some((item) => item.tab === tab)) return 'fight';
  if (NAV_MENUS.more.items.some((item) => item.tab === tab)) return 'more';
  return '';
}

export function isNavMenuActive(menu, tab) {
  return Boolean(menu) && navMenuForTab(tab) === menu;
}
