import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../../lib/class-names';
import { useLatest } from '../../hooks/useLatest';
import { IconButton } from './IconButton';
import styles from './Toast.module.scss';

export type ToastTone = 'error';

/** tone → 配色クラス */
export const TOAST_TONE_CLASS: Record<ToastTone, string | undefined> = {
  error: styles.error,
};

export interface ToastProps {
  message: string;
  onClose: () => void;
  tone?: ToastTone;
  /** 自動で閉じるまでの時間（ms）。0 以下なら自動で閉じない */
  durationMs?: number;
  closeLabel?: string;
}

/** Toast — 画面右上に表示する通知。role="alert" で読み上げられ、一定時間後に自動で閉じる */
export function Toast({
  message,
  onClose,
  tone = 'error',
  durationMs = 3000,
  closeLabel = '閉じる',
}: ToastProps): React.ReactNode {
  const onCloseRef = useLatest(onClose);

  // バグ修正: 旧 ErrorPopup は useEffect(…, [onClose]) でタイマーを張っていた。
  // CircuitContainer はインライン関数を onClose に渡すため、再描画のたびにタイマーがリセットされ、
  // シミュレーション実行中（tick ごとに再描画される）はエラー表示が自動で閉じなかった。
  // 依存を表示内容（message, durationMs）に限定し、onClose は最新値を ref から呼ぶ。
  useEffect(() => {
    if (durationMs <= 0) return;
    const timer = setTimeout(() => onCloseRef.current(), durationMs);
    return () => clearTimeout(timer);
  }, [message, durationMs]);

  return createPortal(
    <div role="alert" className={cx(styles.toast, TOAST_TONE_CLASS[tone])}>
      <span className={styles.message}>{message}</span>
      <IconButton
        label={closeLabel}
        icon="×"
        size="sm"
        tone="on-color"
        onClick={() => onCloseRef.current()}
      />
    </div>,
    document.body
  );
}
