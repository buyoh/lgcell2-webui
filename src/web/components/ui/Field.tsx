import React, { useId } from 'react';
import { cx } from '../../../lib/class-names';
import type { ControlTone } from './control-tone';
import styles from './Field.module.scss';

/** tone → 配色クラス */
export const FIELD_TONE_CLASS: Record<ControlTone, string | undefined> = {
  light: styles.light,
  dark: styles.dark,
};

export interface FieldProps {
  label: React.ReactNode;
  /** エラー文。指定されると aria-describedby で入力部品と関連付ける */
  error?: string | null;
  /** ラベルと入力部品を横並びにする（ツールバー用） */
  inline?: boolean;
  tone?: ControlTone;
  /** 外側の要素に付ける。レイアウト調整にだけ使う */
  className?: string;
  /** 入力部品を返す。受け取った id / describedBy を入力部品に渡す */
  children: (ids: {
    id: string;
    describedBy: string | undefined;
  }) => React.ReactNode;
}

/** Field — ラベル・入力部品・エラー文の組。useId で id を関連付ける */
export function Field({
  label,
  error,
  inline = false,
  tone = 'light',
  className,
  children,
}: FieldProps): React.ReactNode {
  const id = useId();
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : undefined;
  return (
    <div
      className={cx(
        styles.field,
        inline && styles.inline,
        FIELD_TONE_CLASS[tone],
        className
      )}
    >
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children({ id, describedBy })}
      {error && (
        <p id={errorId} role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
