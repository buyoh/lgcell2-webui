import React from 'react';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import styles from './DeleteConsoleDialog.module.scss';

export interface DeleteConsoleDialogProps {
  /** 削除するコンソールの表示名と部品の数。null なら閉じている */
  target: { displayName: string; componentCount: number } | null;
  onClose: () => void;
  onConfirm: () => void;
}

/** DeleteConsoleDialog — 部品のあるコンソールの削除を確認するダイアログ */
export function DeleteConsoleDialog({
  target,
  onClose,
  onConfirm,
}: DeleteConsoleDialogProps): React.ReactNode {
  return (
    <Dialog
      isOpen={target !== null}
      title="コンソールの削除"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            キャンセル
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            削除
          </Button>
        </>
      }
    >
      {target && (
        <p className={styles.text}>
          {target.displayName} には {target.componentCount}{' '}
          個の部品があります。削除すると、部品も消えます。
        </p>
      )}
    </Dialog>
  );
}
