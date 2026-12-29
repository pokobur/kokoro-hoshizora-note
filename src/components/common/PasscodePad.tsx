import { useState } from 'react';
import {
  getPasscodeSymbol,
  PASSCODE_SYMBOLS,
  PasscodeSymbolOption,
} from '../../data/options';
import { PasscodeSymbolId } from '../../types/models';

interface PasscodePadProps {
  mode: 'verify' | 'create';
  expectedPasscode?: PasscodeSymbolId[];
  initialPasscode?: PasscodeSymbolId[];
  title?: string;
  description?: string;
  submitLabel?: string;
  onSuccess?: (entered: PasscodeSymbolId[]) => void;
  onSelectComplete?: (passcode: PasscodeSymbolId[]) => void;
  onCancel?: () => void;
}

function shuffleSymbols(items: PasscodeSymbolOption[]): PasscodeSymbolOption[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function PasscodePad({
  mode,
  expectedPasscode = [],
  initialPasscode = [],
  title,
  description,
  submitLabel = 'この合言葉で決める',
  onSuccess,
  onSelectComplete,
  onCancel,
}: PasscodePadProps) {
  const [shuffledSymbols] = useState<PasscodeSymbolOption[]>(() =>
    shuffleSymbols(PASSCODE_SYMBOLS)
  );
  const [selected, setSelected] = useState<PasscodeSymbolId[]>(
    mode === 'create' ? initialPasscode.slice(0, 3) : []
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const targetLength = mode === 'verify' ? Math.max(1, expectedPasscode.length) : 3;

  const handleTileClick = (symbolId: PasscodeSymbolId) => {
    setErrorMessage(null);
    if (selected.length >= targetLength) return;

    const next = [...selected, symbolId];
    setSelected(next);

    if (mode === 'verify' && next.length === targetLength) {
      const matched =
        next.length === expectedPasscode.length &&
        next.every((val, idx) => val === expectedPasscode[idx]);

      if (matched) {
        onSuccess?.(next);
      } else {
        setErrorMessage('合言葉が一致しませんでした。もう一度えらんでください。');
        window.setTimeout(() => {
          setSelected([]);
        }, 450);
      }
    }
  };

  const handleBackspace = () => {
    setErrorMessage(null);
    setSelected((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setErrorMessage(null);
    setSelected([]);
  };

  const handleConfirmCreate = () => {
    if (selected.length !== 3) return;
    onSelectComplete?.(selected);
  };

  return (
    <div style={{ textAlign: 'center' }}>
      {title && (
        <h3
          style={{
            margin: '0 0 6px',
            fontSize: '1.08rem',
            fontWeight: 600,
          }}
        >
          {title}
        </h3>
      )}
      {description && (
        <p className="text-muted" style={{ margin: '0 0 18px' }}>
          {description}
        </p>
      )}

      <div className="passcode-slots" aria-label="えらんだ絵の合言葉">
        {Array.from({ length: targetLength }).map((_, idx) => {
          const symId = selected[idx];
          const sym = symId ? getPasscodeSymbol(symId) : null;
          return (
            <div key={idx} className="passcode-slot">
              {sym ? (
                <>
                  <span style={{ fontSize: '1.5rem', lineHeight: 1.2 }}>{sym.emoji}</span>
                  <span style={{ fontSize: '0.74rem' }}>{sym.label}</span>
                </>
              ) : (
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>・</span>
              )}
            </div>
          );
        })}
      </div>

      {errorMessage && (
        <p
          style={{
            margin: '0 0 14px',
            fontSize: '0.88rem',
            color: '#8f5f52',
          }}
        >
          {errorMessage}
        </p>
      )}

      <div className="passcode-grid">
        {shuffledSymbols.map((sym) => (
          <button
            key={sym.id}
            type="button"
            className="passcode-tile"
            onClick={() => handleTileClick(sym.id)}
            disabled={selected.length >= targetLength}
          >
            <span style={{ fontSize: '1.55rem', lineHeight: 1.2 }}>{sym.emoji}</span>
            <span>{sym.label}</span>
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginTop: '18px',
        }}
      >
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={handleBackspace}
          disabled={selected.length === 0}
        >
          ひとつ戻る
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={handleClear}
          disabled={selected.length === 0}
        >
          やり直す
        </button>
        {mode === 'create' && onSelectComplete && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleConfirmCreate}
            disabled={selected.length !== 3}
          >
            {submitLabel}
          </button>
        )}
        {onCancel && (
          <button type="button" className="btn-link-quiet" onClick={onCancel}>
            もどる
          </button>
        )}
      </div>
    </div>
  );
}
