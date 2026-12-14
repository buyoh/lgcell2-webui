import React from 'react';
import { cx } from '../../../lib/class-names';
import styles from './IconButton.module.scss';

export type IconButtonSize = 'xs' | 'sm';
export type IconButtonTone = 'on-dark' | 'on-color' | 'on-header';

/** size → 寸法クラス */
export const ICON_BUTTON_SIZE_CLASS: Record<
  IconButtonSize,
  string | undefined
> = {
  xs: styles.xs,
  sm: styles.sm,
};

/** tone → 配色クラス */
export const ICON_BUTTON_TONE_CLASS: Record<
  IconButtonTone,
  string | undefined
> = {
  'on-dark': styles.onDark,
  'on-color': styles.onColor,
  'on-header': styles.onHeader,
};

export interface IconButtonProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  /** aria-label と title に使う */
  label: string;
  /** 表示するアイコン（'×' など） */
  icon: React.ReactNode;
  size?: IconButtonSize;
  tone?: IconButtonTone;
  /** 親要素の hover / focus-within のときだけ表示する */
  revealOnParentHover?: boolean;
}

/** IconButton — アイコンだけのボタン。アクセシブルな名前のため label を必須にする */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      label,
      icon,
      size = 'xs',
      tone = 'on-dark',
      revealOnParentHover = false,
      type = 'button',
      className,
      ...rest
    },
    ref
  ) {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={cx(
          styles.iconButton,
          ICON_BUTTON_SIZE_CLASS[size],
          ICON_BUTTON_TONE_CLASS[tone],
          revealOnParentHover && styles.reveal,
          className
        )}
        {...rest}
      >
        <span aria-hidden="true">{icon}</span>
      </button>
    );
  }
);
