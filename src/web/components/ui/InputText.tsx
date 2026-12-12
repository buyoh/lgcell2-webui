import React from 'react';
import { cx } from '../../../lib/class-names';
import type { ControlTone } from './control-tone';
import styles from './InputText.module.scss';

/** tone → 配色クラス */
export const INPUT_TEXT_TONE_CLASS: Record<ControlTone, string | undefined> = {
  light: styles.light,
  dark: styles.dark,
};

export interface InputTextProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type'
> {
  tone?: ControlTone;
  /** true のとき aria-invalid を出力する */
  invalid?: boolean;
}

/** InputText — テキスト入力の基本部品 */
export const InputText = React.forwardRef<HTMLInputElement, InputTextProps>(
  function InputText({ tone = 'light', invalid, className, ...rest }, ref) {
    return (
      <input
        ref={ref}
        type="text"
        aria-invalid={invalid || undefined}
        className={cx(styles.input, INPUT_TEXT_TONE_CLASS[tone], className)}
        {...rest}
      />
    );
  }
);
