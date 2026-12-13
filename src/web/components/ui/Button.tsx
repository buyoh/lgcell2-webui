import React from 'react';
import { cx } from '../../../lib/class-names';
import styles from './Button.module.scss';

export type ButtonVariant =
  | 'primary' // 主操作（ダイアログの送信）
  | 'secondary' // 副操作（ダイアログのキャンセル）
  | 'success' // 開始
  | 'warning' // 一時停止
  | 'danger' // リセット
  | 'ghost' // 暗色面上の控えめな操作
  | 'subtle' // 明色面上の控えめな操作（問題パネルの見出し）
  | 'custom'; // 配色を利用側の className（--button-bg / --button-fg を設定するクラス）で与える

export type ButtonSize = 'sm' | 'md';

/** variant → 配色クラス。custom は利用側の className が配色を担うので、クラスを付けない */
export const BUTTON_VARIANT_CLASS: Record<
  Exclude<ButtonVariant, 'custom'>,
  string | undefined
> = {
  primary: styles.primary,
  secondary: styles.secondary,
  success: styles.success,
  warning: styles.warning,
  danger: styles.danger,
  ghost: styles.ghost,
  subtle: styles.subtle,
};

/** size → 寸法クラス */
export const BUTTON_SIZE_CLASS: Record<ButtonSize, string | undefined> = {
  sm: styles.sm,
  md: styles.md,
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** トグルボタンとして使う場合に指定する。aria-pressed を出力する */
  pressed?: boolean;
}

/** Button — テキストボタンの基本部品。variant で配色、size で寸法を切り替える */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = 'secondary',
      size = 'md',
      type = 'button',
      pressed,
      className,
      ...rest
    },
    ref
  ) {
    const isToggle = pressed !== undefined;
    return (
      <button
        ref={ref}
        type={type}
        aria-pressed={pressed}
        className={cx(
          styles.button,
          variant !== 'custom' && BUTTON_VARIANT_CLASS[variant],
          BUTTON_SIZE_CLASS[size],
          isToggle && styles.toggle,
          pressed && styles.pressed,
          className
        )}
        {...rest}
      />
    );
  }
);
