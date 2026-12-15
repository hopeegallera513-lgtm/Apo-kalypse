import type { ReactNode } from 'react';

/**
 * Canonical tab identifiers for the global character UI.
 * The `(string & {})` arm keeps autocomplete for known tabs while
 * remaining compatible with any additional tab literal already
 * used by callers in App.tsx (e.g. future 'map'/'quests' wiring).
 */
export type MenuTab =
  | 'character'
  | 'weapon'
  | 'artifacts'
  | 'runes'
  | 'skills'
  | 'items'
  | 'inventory'
  | 'loadout'
  | 'settings'
  | 'map'
  | 'quests'
  | 'social'
  | 'bag'
  | 'pvp'
  | (string & {});

export interface CharacterMenuProps {
  /** Controlled visibility. Omit when using activeTab. */
  isOpen?: boolean;
  /** Controlled active tab (App.tsx `menu` state). `null` hides the menu. */
  activeTab?: MenuTab | null;
  defaultTab?: MenuTab;
  onClose?: () => void;
  onTabChange?: (tab: MenuTab) => void;
  /** Aliases accepted for caller compatibility. */
  onSelectTab?: (tab: MenuTab) => void;
  onTabSelect?: (tab: MenuTab) => void;
  servantClass?: string;
  element?: string;
  /** Existing panels passed by the caller render in the content slot. */
  children?: ReactNode;
  className?: string;
}
