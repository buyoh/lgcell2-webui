import React, { useCallback, useEffect, useRef, useState } from 'react';
import './styles/createSubCircuitDialog.scss';

/** CreateSubCircuitDialog — サブ回路の識別子とポート数を指定するポップアップダイアログ */
export interface CreateSubCircuitDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string, inputCount: number, outputCount: number) => void;
  validateName: (name: string) => string | null;
}

export function CreateSubCircuitDialog({
  isOpen,
  onClose,
  onSubmit,
  validateName,
}: CreateSubCircuitDialogProps): React.ReactNode {
  const [name, setName] = useState('');
  const [inputCount, setInputCount] = useState(1);
  const [outputCount, setOutputCount] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setInputCount(1);
      setOutputCount(1);
      setError(null);
      // 次のフレームでフォーカスを設定
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setName(value);
      setError(validateName(value));
    },
    [validateName]
  );

  const handleSubmit = useCallback(() => {
    const err = validateName(name);
    if (err) {
      setError(err);
      return;
    }
    if (inputCount + outputCount === 0) {
      setError('少なくとも1つのポートが必要です');
      return;
    }
    if (inputCount < 0 || outputCount < 0) {
      setError('ポート数は0以上にしてください');
      return;
    }
    onSubmit(name, inputCount, outputCount);
  }, [name, inputCount, outputCount, validateName, onSubmit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleSubmit();
      } else if (e.key === 'Escape') {
        onClose();
      }
    },
    [handleSubmit, onClose]
  );

  if (!isOpen) return null;

  return (
    <div className="create-sub-circuit-dialog__overlay" onClick={onClose}>
      <div
        className="create-sub-circuit-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="create-sub-circuit-dialog__title">サブ回路の追加</h3>
        <label className="create-sub-circuit-dialog__label">
          識別子:
          <input
            ref={inputRef}
            className="create-sub-circuit-dialog__input"
            type="text"
            value={name}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
          />
        </label>
        <label className="create-sub-circuit-dialog__label">
          入力ポート数:
          <input
            className="create-sub-circuit-dialog__input create-sub-circuit-dialog__input--number"
            type="number"
            min={0}
            max={16}
            value={inputCount}
            onChange={(e) =>
              setInputCount(
                Math.max(0, Math.min(16, parseInt(e.target.value, 10) || 0))
              )
            }
            onKeyDown={handleKeyDown}
          />
        </label>
        <label className="create-sub-circuit-dialog__label">
          出力ポート数:
          <input
            className="create-sub-circuit-dialog__input create-sub-circuit-dialog__input--number"
            type="number"
            min={0}
            max={16}
            value={outputCount}
            onChange={(e) =>
              setOutputCount(
                Math.max(0, Math.min(16, parseInt(e.target.value, 10) || 0))
              )
            }
            onKeyDown={handleKeyDown}
          />
        </label>
        {error && <p className="create-sub-circuit-dialog__error">{error}</p>}
        <div className="create-sub-circuit-dialog__actions">
          <button
            className="create-sub-circuit-dialog__btn create-sub-circuit-dialog__btn--cancel"
            onClick={onClose}
          >
            キャンセル
          </button>
          <button
            className="create-sub-circuit-dialog__btn create-sub-circuit-dialog__btn--submit"
            onClick={handleSubmit}
            disabled={error !== null}
          >
            追加
          </button>
        </div>
      </div>
    </div>
  );
}
