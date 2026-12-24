import type { CollectionItem, EntryKind } from './types.ts';

// Stored identifier, followed by the label shown in the picker.
export const varietyTypes = [
  ['Cud', 'Cud'],
  ['Die Chip', 'Die Chip'],
  ['Die Clash', 'Die Clash'],
  ['Die Crack', 'Die Crack'],
  ['Die Gouge', 'Die Gouge'],
  ['Die Scratch', 'Die Scratch'],
  ['DDO', 'Doubled Die Obverse (DDO)'],
  ['DDR', 'Doubled Die Reverse (DDR)'],
  ['Inverted Mintmark', 'Inverted Mintmark'],
  ['Large Date', 'Large Date'],
  ['MPD', 'Misplaced Date (MPD)'],
  ['No FG', 'No FG'],
  ['OMM', 'Over Mintmark (OMM)'],
  ['Recut Date', 'Recut Date'],
  ['RPD', 'Repunched Date (RPD)'],
  ['RPM', 'Repunched Mintmark (RPM)'],
  ['Retained Interior Die Break', 'Retained Interior Die Break'],
  ['Shattered Die', 'Shattered Die'],
  ['Small Date', 'Small Date'],
  ['Small Date Over Large Date', 'Small Date Over Large Date'],
  ['TDO', 'Tripled Die Obverse (TDO)'],
  ['TDR', 'Tripled Die Reverse (TDR)'],
  ['CAM', 'Close AM (CAM)'],
  ['WAM', 'Wide AM (WAM)'],
] as const;

export const errorTypes = [
  'Broadstrike',
  'Clipped Planchet',
  'Curved Clip',
  'Double Denomination',
  'Lamination Error',
  'Missing/Partial Clad Layer',
  'Off-Center Strike',
  'Partial Collar',
  'Ragged Clip',
  'Straight Clip',
  'Double Strike',
  'Struck Through',
  'Wrong Planchet',
  'struck through GREASE',
] as const;

const renamedTypes = new Map([
  ['Large date', 'Large Date'], ['Small date', 'Small Date'],
  ['Close AM', 'CAM'], ['Wide AM', 'WAM'],
]);
const retiredTypes = ['Overdate', 'Large letters', 'Small letters'];

export function varietyLabel(coin: { variety_id?: string | null; variety_name?: string | null }) {
  const id = coin.variety_id ?? '';
  const type = varietyTypes.some(([key]) => key === id) || retiredTypes.includes(id) || renamedTypes.has(id) ? id : '';
  return [type, coin.variety_name].filter(Boolean).join(' · ');
}

export type Attribution = {
  entry_kind: EntryKind;
  choice?: string;
  detail?: string;
};

type SavedAttribution = Pick<CollectionItem, 'entry_kind' | 'variety_id' | 'variety_name' | 'error_name'>;

export function editAttribution(coin: SavedAttribution): Attribution {
  if (coin.entry_kind === 'error') {
    const name = coin.error_name ?? '';
    return errorTypes.some(type => type === name)
      ? { entry_kind: 'error', choice: name }
      : { entry_kind: 'error', choice: 'Other', detail: name };
  }
  if (coin.entry_kind === 'variety') {
    const id = coin.variety_id ?? '';
    const choice = renamedTypes.get(id) ?? id;
    return varietyTypes.some(([key]) => key === choice)
      ? { entry_kind: 'variety', choice, detail: coin.variety_name ?? '' }
      : { entry_kind: 'variety', choice: 'Other', detail: varietyLabel(coin) };
  }
  return { entry_kind: 'date' };
}

// "Other" is a form choice only. Save the collector's actual name.
export function attributionPayload({ entry_kind, choice, detail = '' }: Attribution): SavedAttribution {
  if (entry_kind === 'error') return { entry_kind, error_name: choice === 'Other' ? detail.trim() : choice };
  if (entry_kind === 'variety') {
    return { entry_kind, variety_id: choice === 'Other' ? null : choice, variety_name: detail.trim() };
  }
  return { entry_kind };
}
