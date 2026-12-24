import React, { useState } from 'react';
import type { UnitSystem } from '../scene/types';
import { formatInputLength, parseLength } from '../scene/units';

interface NumericLengthInputProps {
  id?: string;
  valueMeters: number;
  units: UnitSystem;
  onCommit: (meters: number) => void;
  ariaLabel?: string;
  testId?: string;
}

export const NumericLengthInput: React.FC<NumericLengthInputProps> = ({
  id,
  valueMeters,
  units,
  onCommit,
  ariaLabel,
  testId,
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = draft ?? formatInputLength(valueMeters, units);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseLength(draft, units);
    setDraft(null);
    if (parsed !== null && Math.abs(parsed - valueMeters) > 1e-5) {
      onCommit(parsed);
    }
  };

  return (
    <input
      id={id}
      data-testid={testId}
      aria-label={ariaLabel}
      className="hs-input"
      value={displayValue}
      onFocus={() => setDraft(formatInputLength(valueMeters, units))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(null);
          e.currentTarget.blur();
        }
      }}
    />
  );
};
