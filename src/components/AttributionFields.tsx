import React from 'react';
import type { CoinIssue } from '../types';
import { type Attribution, errorTypes, varietyTypes } from '../varietyTypes';

export function dateLabel(issue: CoinIssue) {
  return issue.mint && issue.mint !== 'P' ? issue.year + '-' + issue.mint : String(issue.year);
}

export function AttributionFields({ value, onChange }: {
  value: Attribution;
  onChange: (next: Attribution) => void;
}) {
  if (value.entry_kind === 'date') return null;
  const input = 'mt-1.5 w-full rounded-xl border border-rule bg-sheet px-3 py-2.5 text-sm font-medium text-ink focus:ring-2 focus:ring-pine';
  const isError = value.entry_kind === 'error';
  const custom = value.choice === 'Other';
  const label = isError ? 'Error' : 'Variety';

  return (
    <div className="space-y-3 text-sm font-semibold text-pine">
      <label className="block">
        {label} type
        <select className={input} required value={value.choice ?? ''}
          onChange={e => onChange({ entry_kind: value.entry_kind, choice: e.target.value })}>
          <option value="" disabled>{isError ? 'Choose an error' : 'Choose a variety'}</option>
          {isError
            ? errorTypes.map(name => <option key={name} value={name}>{name}</option>)
            : varietyTypes.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          <option value="Other">Other</option>
        </select>
      </label>
      {value.choice && (custom || !isError) && (
        <label className="block">
          {custom ? label + ' name' : 'Variety number (optional)'}
          <input className={input} maxLength={140} required={custom} pattern=".*\S.*"
            placeholder={custom ? 'Enter ' + label.toLowerCase() + ' name' : 'e.g. FS-101'}
            value={value.detail ?? ''}
            onChange={e => onChange({ ...value, detail: e.target.value })} />
        </label>
      )}
    </div>
  );
}
