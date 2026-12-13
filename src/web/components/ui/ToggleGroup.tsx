import React, { useId } from 'react';
import { cx } from '../../../lib/class-names';
import { Button, type ButtonSize } from './Button';
import styles from './ToggleGroup.module.scss';

/** ToggleGroupOption — ToggleGroup の選択肢 1 つ分 */
export interface ToggleGroupOption<T extends string> {
  value: T;
  label: string;
  /** Button の variant="custom" に渡す配色クラス（--button-bg / --button-fg を設定するクラス） */
  className?: string;
  disabled?: boolean;
  /** 補足（無効な理由など） */
  title?: string;
}

export interface ToggleGroupProps<T extends string> {
  /** グループの見出し。表示し、aria-labelledby で関連付ける */
  label?: React.ReactNode;
  /** 見出しを表示しない場合のアクセシブルな名前 */
  ariaLabel?: string;
  /** 選択中の値。グループ内に該当がなければどれも押下状態にしない */
  value: T | null;
  options: readonly ToggleGroupOption<T>[];
  onChange: (value: T) => void;
  size?: ButtonSize;
  className?: string;
}

/**
 * ToggleGroup — 排他的に 1 つを選ぶボタン群（aria-pressed のボタンを並べる）。
 * ジェネリック部品のため ref は転送しない
 */
export function ToggleGroup<T extends string>({
  label,
  ariaLabel,
  value,
  options,
  onChange,
  size = 'sm',
  className,
}: ToggleGroupProps<T>): React.ReactNode {
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={label ? labelId : undefined}
      aria-label={label ? undefined : ariaLabel}
      className={cx(styles.group, className)}
    >
      {label && (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      )}
      <div className={styles.buttons}>
        {options.map((option) => (
          <Button
            key={option.value}
            variant="custom"
            size={size}
            pressed={option.value === value}
            className={option.className}
            disabled={option.disabled}
            title={option.title}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
