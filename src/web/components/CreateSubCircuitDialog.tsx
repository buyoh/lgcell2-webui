import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';
import { InputNumber } from './ui/InputNumber';
import { InputText } from './ui/InputText';

/** ポート数の上限 */
const MAX_PORT_COUNT = 16;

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
  // 入力・出力ポート数の下限は 1（どちらかが 0 の定義はインスタンス化できない。core の module-port-empty）。
  // 以前の「少なくとも1つのポートが必要です」の検査は、下限で満たすため不要になった
  const [nameError, setNameError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setInputCount(1);
      setOutputCount(1);
      setNameError(null);
    }
  }, [isOpen]);

  const handleNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setName(value);
      setNameError(validateName(value));
    },
    [validateName]
  );

  const handleSubmit = useCallback(() => {
    const err = validateName(name);
    if (err) {
      setNameError(err);
      return;
    }
    onSubmit(name, inputCount, outputCount);
  }, [name, inputCount, outputCount, validateName, onSubmit]);

  return (
    <Dialog
      isOpen={isOpen}
      title="サブ回路の追加"
      onClose={onClose}
      onSubmit={handleSubmit}
      initialFocusRef={nameRef}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            キャンセル
          </Button>
          <Button variant="primary" type="submit" disabled={nameError !== null}>
            追加
          </Button>
        </>
      }
    >
      <Field label="識別子:" error={nameError}>
        {({ id, describedBy }) => (
          <InputText
            ref={nameRef}
            id={id}
            aria-describedby={describedBy}
            invalid={nameError !== null}
            value={name}
            onChange={handleNameChange}
          />
        )}
      </Field>
      <Field label="入力ポート数:">
        {({ id }) => (
          <InputNumber
            id={id}
            min={1}
            max={MAX_PORT_COUNT}
            value={inputCount}
            onChange={setInputCount}
          />
        )}
      </Field>
      <Field label="出力ポート数:">
        {({ id }) => (
          <InputNumber
            id={id}
            min={1}
            max={MAX_PORT_COUNT}
            value={outputCount}
            onChange={setOutputCount}
          />
        )}
      </Field>
    </Dialog>
  );
}
