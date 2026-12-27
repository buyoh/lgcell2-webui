import React, { useEffect, useState } from 'react';
import type { SampleEntry } from '../services/sample-catalog';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { NavList } from './ui/NavList';
import styles from './OpenSampleDialog.module.scss';

/** 一覧の取得の状態 */
type ListState =
  | { kind: 'loading' }
  | { kind: 'loaded'; entries: readonly SampleEntry[] }
  | { kind: 'failed' };

/** 目録の取得に失敗したときの文言 */
export const SAMPLE_LIST_FAILED_MESSAGE =
  'サンプルの一覧を読み込めませんでした。ページを再読み込みしてください';

export interface OpenSampleDialogProps {
  /** 一覧を取る（目録は別チャンクのため非同期）。開いたとき（マウント時）に 1 回呼ぶ */
  listSamples: () => Promise<readonly SampleEntry[]>;
  /** 読み込み中のサンプルの id。null なら読み込んでいない */
  loadingId: string | null;
  onSelect: (entry: SampleEntry) => void;
  onClose: () => void;
}

/**
 * OpenSampleDialog — サンプルの一覧から選ぶダイアログ。開いている間だけマウントする。
 * 一覧の取得はマウント時に行い、取得中に閉じたら届いた結果を捨てる
 */
export function OpenSampleDialog({
  listSamples,
  loadingId,
  onSelect,
  onClose,
}: OpenSampleDialogProps): React.ReactNode {
  const [list, setList] = useState<ListState>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    listSamples().then(
      (entries) => active && setList({ kind: 'loaded', entries }),
      () => active && setList({ kind: 'failed' })
    );
    return () => {
      active = false;
    };
    // 開いたときに 1 回だけ取る（親の再描画で listSamples が変わっても取り直さない）
  }, []);

  return (
    <Dialog
      isOpen
      title="サンプルを開く"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          キャンセル
        </Button>
      }
    >
      {list.kind === 'loading' && <p className={styles.message}>読み込み中…</p>}
      {list.kind === 'failed' && (
        <p className={styles.message} role="alert">
          {SAMPLE_LIST_FAILED_MESSAGE}
        </p>
      )}
      {list.kind === 'loaded' && (
        <NavList
          ariaLabel="サンプル"
          variant="list"
          tone="light"
          removeLabel="削除"
          className={styles.list}
          items={list.entries.map((entry) => ({
            key: entry.id,
            name: entry.title,
            current: false,
            onSelect: () => onSelect(entry),
            content: (
              <span className={styles.entry}>
                <span className={styles.entryTitle}>{entry.title}</span>
                <span className={styles.entryDetail}>
                  {loadingId === entry.id ? '読み込み中…' : entry.description}
                </span>
              </span>
            ),
          }))}
        />
      )}
    </Dialog>
  );
}
