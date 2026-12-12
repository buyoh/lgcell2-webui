import React from 'react';
import { Toast } from './ui/Toast';

/** エラー通知を自動で閉じるまでの時間（ms） */
const ERROR_POPUP_DURATION_MS = 3000;

export interface ErrorPopupProps {
  /** エラーメッセージ */
  message: string;
  /** 閉じるコールバック */
  onClose: () => void;
}

/** ErrorPopup — 画面右上に表示するエラー通知。エラー通知の既定値（表示時間・配色）を 1 か所に置く */
export function ErrorPopup({
  message,
  onClose,
}: ErrorPopupProps): React.ReactNode {
  return (
    <Toast
      message={message}
      onClose={onClose}
      tone="error"
      durationMs={ERROR_POPUP_DURATION_MS}
    />
  );
}
