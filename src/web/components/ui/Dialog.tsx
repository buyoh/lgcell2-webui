import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLatest } from '../../hooks/useLatest';
import { getFocusableElements, isRestorableFocusTarget } from './focusable';
import styles from './Dialog.module.scss';

export interface DialogProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  /** 指定すると本文とフッターを <form> で包み、submit 時に呼ぶ（preventDefault 済み） */
  onSubmit?: () => void;
  /** 開いたときに最初にフォーカスする要素。省略時はダイアログ内の最初のフォーカス可能要素 */
  initialFocusRef?: React.RefObject<HTMLElement>;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Dialog — モーダルダイアログの基本部品。
 * portal で body 直下に描画し、Escape・背景クリックでの close、focus trap、閉じた後のフォーカス復帰を担う。
 */
export function Dialog({
  isOpen,
  title,
  onClose,
  onSubmit,
  initialFocusRef,
  children,
  footer,
}: DialogProps): React.ReactNode {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useLatest(onClose);
  const onSubmitRef = useLatest(onSubmit);

  // フォーカスの保存・初期フォーカス・復帰。
  // 依存は isOpen だけにする（親の再描画でコールバックが変わっても、フォーカスを動かさない）
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    if (dialog) {
      const target =
        initialFocusRef?.current ?? getFocusableElements(dialog)[0] ?? dialog;
      target.focus();
    }
    return () => {
      if (isRestorableFocusTarget(previous)) previous.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (e.key !== 'Tab' || !dialogRef.current) return;

    // focus trap: Tab / Shift+Tab でダイアログの外へフォーカスを出さない
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    if (index === -1) {
      // dialog 自身（余白のクリック後など）にフォーカスがある
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && index === 0) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && index === focusable.length - 1) {
      e.preventDefault();
      first.focus();
    }
  };

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // ダイアログ内で押して外で離した場合に閉じないよう、背景自身での mousedown だけを扱う
    if (e.target === e.currentTarget) onCloseRef.current();
  };

  const content = (
    <>
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </>
  );

  return createPortal(
    <div className={styles.backdrop} onMouseDown={handleBackdropMouseDown}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={styles.dialog}
        onKeyDown={handleKeyDown}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {onSubmit ? (
          <form
            className={styles.content}
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitRef.current?.();
            }}
          >
            {content}
          </form>
        ) : (
          <div className={styles.content}>{content}</div>
        )}
      </div>
    </div>,
    document.body
  );
}
