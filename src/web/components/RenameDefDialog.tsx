import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';
import { InputText } from './ui/InputText';

export interface RenameDefDialogProps {
  /** 改名する定義。null なら閉じている */
  target: string | null;
  onClose: () => void;
  onSubmit: (from: string, to: string) => void;
  /** 新しい名前の検証。null = 有効、string = エラー。元の名前と同じ名前は呼ばずに「変更なし」として閉じる */
  validateName: (name: string) => string | null;
}

/** RenameDefDialog — 定義の名前を変更するダイアログ */
export function RenameDefDialog({
  target,
  onClose,
  onSubmit,
  validateName,
}: RenameDefDialogProps): React.ReactNode {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (target !== null) {
      setName(target);
      setError(null);
    }
  }, [target]);

  const check = useCallback(
    (value: string) => (value === target ? null : validateName(value)),
    [target, validateName]
  );

  const handleSubmit = useCallback(() => {
    if (target === null) return;
    if (name === target) {
      onClose();
      return;
    }
    const err = check(name);
    if (err) {
      setError(err);
      return;
    }
    onSubmit(target, name);
  }, [target, name, check, onClose, onSubmit]);

  return (
    <Dialog
      isOpen={target !== null}
      title="定義の名前を変更"
      onClose={onClose}
      onSubmit={handleSubmit}
      initialFocusRef={inputRef}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            キャンセル
          </Button>
          <Button variant="primary" type="submit" disabled={error !== null}>
            変更
          </Button>
        </>
      }
    >
      <Field label="新しい名前:" error={error}>
        {({ id, describedBy }) => (
          <InputText
            ref={inputRef}
            id={id}
            aria-describedby={describedBy}
            invalid={error !== null}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(check(e.target.value));
            }}
          />
        )}
      </Field>
    </Dialog>
  );
}
