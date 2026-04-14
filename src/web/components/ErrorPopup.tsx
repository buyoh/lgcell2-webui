import React, { useEffect, useRef } from 'react';
import './styles/errorPopup.scss';

export interface ErrorPopupProps {
  /** エラーメッセージ */
  message: string;
  /** 閉じるコールバック */
  onClose: () => void;
}

/** ErrorPopup — 画面右上に表示されるエラーポップアップコンポーネント */
export function ErrorPopup({
  message,
  onClose,
}: ErrorPopupProps): React.ReactNode {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    timerRef.current = setTimeout(() => {
      onClose();
    }, 3000);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, [onClose]);

  return (
    <div className="error-popup">
      <span className="error-popup__message">{message}</span>
      <button className="error-popup__close" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
