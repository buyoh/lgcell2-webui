import React from 'react';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import styles from './DiscardChangesDialog.module.scss';

export interface DiscardChangesDialogProps {
  onCancel: () => void;
  /** 選んだ操作を続ける。ファイルを開くはこのクリックの中でファイル選択を開く（ユーザー操作の中で click() する必要がある） */
  onConfirm: () => void;
}

/** DiscardChangesDialog — 未保存の変更を破棄して、新規作成・開く操作を続けるかを確認するダイアログ。開いている間だけマウントする */
export function DiscardChangesDialog({
  onCancel,
  onConfirm,
}: DiscardChangesDialogProps): React.ReactNode {
  return (
    <Dialog
      isOpen
      title="未保存の変更"
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            キャンセル
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            破棄して続ける
          </Button>
        </>
      }
    >
      <p className={styles.message}>
        保存していない変更があります。破棄して続けますか？
      </p>
    </Dialog>
  );
}
