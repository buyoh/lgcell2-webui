import React, { useEffect, useState } from 'react';
import { cx } from '../../../lib/class-names';
import type { ControlTone } from './control-tone';
import styles from './InputNumber.module.scss';

/** tone → 配色クラス */
export const INPUT_NUMBER_TONE_CLASS: Record<ControlTone, string | undefined> =
  {
    light: styles.light,
    dark: styles.dark,
  };

const INTEGER_PATTERN = /^-?\d+$/;

/** 下書き文字列の解釈結果 */
type ParsedDraft =
  | { kind: 'valid'; value: number }
  | { kind: 'out-of-range'; value: number }
  | { kind: 'invalid' };

function parseDraft(draft: string, min: number, max: number): ParsedDraft {
  // parseInt の部分一致（'12abc' → 12）や小数（'1.5'）を通さないため、整数の形だけを受け付ける
  if (!INTEGER_PATTERN.test(draft)) return { kind: 'invalid' };
  const value = Number.parseInt(draft, 10);
  if (value < min || value > max) return { kind: 'out-of-range', value };
  return { kind: 'valid', value };
}

export interface InputNumberProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max'
> {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  tone?: ControlTone;
  /**
   * 範囲内の値を外へ出す時機。change（既定）: 入力のたびに即時。blur: blur / Enter のときだけ。
   * 途中の値で確定すると困る欄（ポート数を 3 → 12 にする途中の 1 で、ポートが減る）では blur にする
   */
  commitOn?: 'change' | 'blur';
}

/**
 * バグ修正: 旧 Toolbar は `Math.min(256, Math.max(16, parseInt(value)))` を入力のたびに呼んでいた。
 * 入力欄を空にすると parseInt('') が NaN を返し、NaN がそのまま cellSize に入っていた。
 * また入力のたびにクランプしていたため、「64」と打つ途中の「6」で 16 に書き換わり、目的の値を入力できなかった。
 * 下書きを内部に持ち、確定できる値だけを外へ出す部品にして解消する（ダイアログのポート数も同じ部品を使う）。
 *
 * InputNumber — 整数入力の基本部品。
 * 編集中の文字列（下書き）を内部に持ち、確定できる値だけを onChange で外へ出す。NaN は外へ出さない。
 * - 範囲内の整数: 入力のたびに即時に onChange する
 * - 範囲外の整数: blur / Enter でクランプして onChange する
 * - 空・整数でない値: blur / Enter で直前の value に戻す
 */
export const InputNumber = React.forwardRef<HTMLInputElement, InputNumberProps>(
  function InputNumber(
    {
      value,
      onChange,
      min,
      max,
      tone = 'light',
      commitOn = 'change',
      className,
      onBlur,
      onKeyDown,
      disabled,
      ...rest
    },
    ref
  ) {
    const [draft, setDraft] = useState(String(value));

    // 外部から value が変わったら下書きを同期する
    useEffect(() => {
      setDraft(String(value));
    }, [value]);

    // 無効になったら下書きを捨てる。フォーカスがあるまま無効になると blur が起きず、
    // 確定していない下書きが有効に戻った後の blur で書かれうる（シミュレーションの開始で編集を止める場合など）
    useEffect(() => {
      if (disabled) setDraft(String(value));
    }, [disabled]);

    const parsed = parseDraft(draft, min, max);

    /** 下書きを確定する。下書きを書き換えた場合は true を返す */
    const commit = (): boolean => {
      if (parsed.kind === 'valid') {
        if (commitOn === 'blur' && parsed.value !== value) {
          onChange(parsed.value);
          // 親が採用すれば value が変わり、effect で新しい値に同期する。拒否すれば元の値に戻る
          setDraft(String(value));
          return false;
        }
        // 親が値を採用しなかった場合（value が変わらない）や「060」のような表記の場合も、
        // 表示を実際の値にそろえる。送信は止めない
        if (draft !== String(value)) setDraft(String(value));
        return false;
      }
      if (parsed.kind === 'out-of-range') {
        const clamped = Math.min(max, Math.max(min, parsed.value));
        setDraft(String(clamped));
        onChange(clamped);
        return true;
      }
      setDraft(String(value));
      return true;
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      setDraft(next);
      const nextParsed = parseDraft(next, min, max);
      if (nextParsed.kind === 'valid' && commitOn === 'change') {
        onChange(nextParsed.value);
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      commit();
      onBlur?.(e);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      // 確定できない下書きのまま form が暗黙送信されると、画面の値と送信される値が食い違う。
      // 下書きを書き換えた場合は、今回の送信を止める（もう一度 Enter で送信できる）
      if (e.key === 'Enter' && commit()) e.preventDefault();
      onKeyDown?.(e);
    };

    return (
      <input
        ref={ref}
        type="number"
        min={min}
        max={max}
        step={1}
        value={draft}
        aria-invalid={parsed.kind !== 'valid' || undefined}
        className={cx(styles.input, INPUT_NUMBER_TONE_CLASS[tone], className)}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        {...rest}
      />
    );
  }
);
