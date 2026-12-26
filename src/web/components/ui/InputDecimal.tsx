import React, { useEffect, useState } from 'react';
import { cx } from '../../../lib/class-names';
import type { ControlTone } from './control-tone';
import styles from './InputDecimal.module.scss';

/** tone → 配色クラス */
export const INPUT_DECIMAL_TONE_CLASS: Record<ControlTone, string | undefined> =
  {
    light: styles.light,
    dark: styles.dark,
  };

/** 有限の実数の表記（1.5・.5・-0・1e3 は受け付けない。指数表記は入力の誤りを見落としやすいため） */
const DECIMAL_PATTERN = /^-?(\d+\.?\d*|\.\d+)$/;
const INTEGER_PATTERN = /^-?\d+$/;

/** 数として読めない入力の理由 */
export const NOT_A_NUMBER_REASON = '数を入力してください';
export const NOT_AN_INTEGER_REASON = '整数を入力してください';

function parse(draft: string, integer: boolean): number | null {
  const trimmed = draft.trim();
  const pattern = integer ? INTEGER_PATTERN : DECIMAL_PATTERN;
  if (!pattern.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export interface InputDecimalProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> {
  value: number;
  /**
   * 確定（Enter・blur）したときに呼ぶ。拒否するなら理由を返す（入力は元の値に戻る）。
   * 丸め・範囲はもたない（呼び出し側が判断する）
   */
  onCommit: (value: number) => string | null;
  /** 確定を拒否したとき（数でない入力・onCommit の拒否）の理由。呼び出し側が Field のエラーに出す */
  onRejected?: (reason: string) => void;
  /** true なら整数だけを受け付ける */
  integer?: boolean;
  tone?: ControlTone;
}

/**
 * InputDecimal — 実数の入力の基本部品。
 * InputNumber（整数・範囲外は丸める）と違い、有限の実数を受け付け、範囲外を丸めずに呼び出し側が理由を示して拒否できる。
 * 編集中の文字列（下書き）を内部に持ち、Enter・blur で確定する。Escape で元の値に戻す
 */
export const InputDecimal = React.forwardRef<
  HTMLInputElement,
  InputDecimalProps
>(function InputDecimal(
  {
    value,
    onCommit,
    onRejected,
    integer = false,
    tone = 'light',
    className,
    onBlur,
    onKeyDown,
    ...rest
  },
  ref
) {
  const [draft, setDraft] = useState(String(value));

  // 外部から value が変わったら下書きを同期する
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    if (draft === String(value)) return;
    const parsed = parse(draft, integer);
    if (parsed === null) {
      setDraft(String(value));
      onRejected?.(integer ? NOT_AN_INTEGER_REASON : NOT_A_NUMBER_REASON);
      return;
    }
    if (parsed === value) {
      setDraft(String(value));
      return;
    }
    const reason = onCommit(parsed);
    if (reason !== null) {
      setDraft(String(value));
      onRejected?.(reason);
    }
    // 採用されれば value が変わり、effect で表記をそろえる
  };

  return (
    <input
      ref={ref}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      value={draft}
      aria-invalid={parse(draft, integer) === null || undefined}
      className={cx(styles.input, INPUT_DECIMAL_TONE_CLASS[tone], className)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => {
        commit();
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          // ダイアログ・コンソールの Escape（選択の解除）に流さない
          e.stopPropagation();
          setDraft(String(value));
        }
        onKeyDown?.(e);
      }}
      {...rest}
    />
  );
});
