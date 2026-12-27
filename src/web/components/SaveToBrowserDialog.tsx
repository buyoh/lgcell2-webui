import React, { useState } from 'react';
import {
  PROJECT_NAME_MAX_LENGTH,
  normalizeProjectName,
  projectNameViolation,
} from '../services/project-storage';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';
import { InputText } from './ui/InputText';
import styles from './SaveToBrowserDialog.module.scss';

/** 名前の規則の違反 → 理由の文言 */
const NAME_VIOLATION_MESSAGE: Record<'empty' | 'too-long', string> = {
  empty: '名前を入力してください',
  'too-long': `名前は ${PROJECT_NAME_MAX_LENGTH} 文字以内にしてください`,
};

export interface SaveToBrowserDialogProps {
  /** 名前の初期値（保存の既定名） */
  initialName: string;
  /** 開いたときに 1 回だけ取った既存の名前。null なら保存先が使えない */
  existingNames: readonly string[] | null;
  /** 保存の失敗の文言。ダイアログ内に出す（閉じると入力した名前が失われるため） */
  saveError: string | null;
  /** 保存先が使えないときに出す文言 */
  unavailableMessage: string;
  /** 名前を変えたとき（前の保存の失敗の表示を消すため） */
  onNameChange: () => void;
  onSave: (name: string) => void;
  onClose: () => void;
}

/**
 * SaveToBrowserDialog — 名前を付けてブラウザに保存するダイアログ。開いている間だけマウントする。
 * 既存の名前と一致すれば上書きの警告を出し、送信ボタンを「上書き保存」にする
 */
export function SaveToBrowserDialog({
  initialName,
  existingNames,
  saveError,
  unavailableMessage,
  onNameChange,
  onSave,
  onClose,
}: SaveToBrowserDialogProps): React.ReactNode {
  const [name, setName] = useState(initialName);
  const violation = projectNameViolation(name);
  const unavailable = existingNames === null;
  const overwrite =
    violation === null &&
    (existingNames?.includes(normalizeProjectName(name)) ?? false);
  const canSave = violation === null && !unavailable;

  return (
    <Dialog
      isOpen
      title="ブラウザに保存"
      onClose={onClose}
      onSubmit={() => canSave && onSave(normalizeProjectName(name))}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            キャンセル
          </Button>
          <Button type="submit" variant="primary" disabled={!canSave}>
            {overwrite ? '上書き保存' : '保存'}
          </Button>
        </>
      }
    >
      <Field
        label="名前"
        error={violation !== null ? NAME_VIOLATION_MESSAGE[violation] : null}
      >
        {({ id, describedBy }) => (
          <InputText
            id={id}
            aria-describedby={describedBy}
            invalid={violation !== null}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              onNameChange();
            }}
          />
        )}
      </Field>
      {overwrite && (
        <p className={styles.warning}>⚠ 同じ名前のプロジェクトを上書きします</p>
      )}
      {unavailable && (
        <p className={styles.errorText} role="alert">
          {unavailableMessage}
        </p>
      )}
      {saveError !== null && (
        <p className={styles.errorText} role="alert">
          {saveError}
        </p>
      )}
    </Dialog>
  );
}
