import { varietyLabel } from './varietyTypes.ts';
import type { CoinIssue, CollectionItem } from './types.ts';

// Follow the catalog's date and mint order, including immediately after adding a coin.
export function orderedAlbumCoins(issues: CoinIssue[], bySlot: Map<string, CollectionItem[]>) {
  return issues.flatMap(issue => bySlot.get(issue.id) ?? []);
}

export function gradeLabel(coin: CollectionItem) {
  return coin.condition_type === 'graded' ? [coin.tpg, coin.grade].filter(Boolean).join(' ') || 'Graded' : 'Raw';
}

export function slotContents(coins: CollectionItem[], stacked: boolean, readOnly: boolean) {
  return {
    displayed: stacked ? coins.slice(0, 1) : coins,
    isStack: stacked && coins.length > 1,
    showAddSlot: !coins.length || (!stacked && !readOnly),
    showAddButton: stacked && !!coins.length && !readOnly,
  };
}

export function groupBySlot(coins: CollectionItem[], special: boolean) {
  const slots = new Map<string, CollectionItem[]>();
  for (const coin of coins) {
    const attributed = coin.entry_kind === 'error' || coin.entry_kind === 'variety';
    if (attributed !== special) continue;
    const slot = coin.slot_id || coin.issue_id;
    if (!slots.has(slot)) slots.set(slot, []);
    slots.get(slot)!.push(coin);
  }
  if (special) {
    for (const group of slots.values()) {
      group.sort((a, b) => {
        if (a.entry_kind !== b.entry_kind) return a.entry_kind === 'error' ? -1 : 1;
        return (a.error_name || varietyLabel(a)).localeCompare(b.error_name || varietyLabel(b),
          'en', { numeric: true, sensitivity: 'base' });
      });
    }
  }
  return slots;
}
