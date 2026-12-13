import React from 'react';
import type { CircuitRef } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import styles from './DeleteDefDialog.module.scss';

export interface DeleteDefDialogProps {
  /** 削除する定義と、その使用箇所。null なら閉じている */
  target: {
    name: string;
    usages: { host: CircuitRef; count: number }[];
  } | null;
  onClose: () => void;
  onConfirm: (name: string) => void;
}

/** DeleteDefDialog — 使われている定義の削除を確認するダイアログ。確定するとモジュールも削除する */
export function DeleteDefDialog({
  target,
  onClose,
  onConfirm,
}: DeleteDefDialogProps): React.ReactNode {
  return (
    <Dialog
      isOpen={target !== null}
      title="定義の削除"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            キャンセル
          </Button>
          <Button
            variant="danger"
            onClick={() => target && onConfirm(target.name)}
          >
            モジュールごと削除
          </Button>
        </>
      }
    >
      {target && (
        <>
          <p className={styles.text}>
            {target.name}{' '}
            は次の回路で使われています。削除すると、これらのモジュールも削除されます（ワイヤは残ります）。
          </p>
          <ul className={styles.usages}>
            {target.usages.map((u) => (
              <li key={circuitRefDisplayName(u.host)}>
                {circuitRefDisplayName(u.host)}（{u.count} 個）
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
