import React from 'react';
import { cx } from '../../../lib/class-names';
import type { ControlTone } from './control-tone';
import styles from './Select.module.scss';

/** tone → 配色クラス */
export const SELECT_TONE_CLASS: Record<ControlTone, string | undefined> = {
  light: styles.light,
  dark: styles.dark,
};

export interface SelectProps<T extends string> extends Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'onChange'
> {
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  tone?: ControlTone;
}

/**
 * Select — 選択肢を配列で受け取るセレクトボックスの基本部品。
 * ジェネリック部品のため ref は転送しない（forwardRef で包むと型引数が失われる）
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  tone = 'light',
  className,
  ...rest
}: SelectProps<T>): React.ReactNode {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className={cx(styles.select, SELECT_TONE_CLASS[tone], className)}
      {...rest}
    >
      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
          disabled={option.disabled}
        >
          {option.label}
        </option>
      ))}
    </select>
  );
}
