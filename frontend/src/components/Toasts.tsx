import React from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '../editor/store';

export const Toasts: React.FC = () => {
  const toasts = useEditorStore((s) => s.toasts);
  const dismissToast = useEditorStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="hs-toasts" role="status" aria-live="polite" data-testid="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className="hs-toast" data-kind={t.kind}>
          <span>{t.message}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            style={{ color: 'inherit' }}
            onClick={() => dismissToast(t.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
