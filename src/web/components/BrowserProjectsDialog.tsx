import React, { useState } from 'react';
import type {
  ProjectStorageResult,
  StoredProjectMeta,
} from '../services/project-storage';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { NavList } from './ui/NavList';
import styles from './BrowserProjectsDialog.module.scss';

/** 保存先が使えないときの文言（一覧） */
export const BROWSER_STORAGE_UNAVAILABLE_LIST_MESSAGE =
  'このブラウザでは保存できません（プライベートモードなど）';

/** 保存日時の表示（例: 2026-12-28 18:00）。不明なら「日時不明」 */
export function formatSavedAt(date: Date | null): string {
  if (!date) return '日時不明';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 大きさ（文字数）の表示。1 文字 1 バイトとみなした目安（例: 1.2 KB）。不明なら「大きさ不明」 */
export function formatLength(length: number | null): string {
  if (length === null) return '大きさ不明';
  if (length < 1024) return `${length} B`;
  if (length < 1024 * 1024) return `${(length / 1024).toFixed(1)} KB`;
  return `${(length / (1024 * 1024)).toFixed(1)} MB`;
}

export interface BrowserProjectsDialogProps {
  /** ProjectStorage.list() の結果。開いたときと削除の後に親が取り直す */
  list: ProjectStorageResult<StoredProjectMeta[]>;
  onOpen: (name: string) => void;
  onRemove: (name: string) => void;
  onClose: () => void;
}

/**
 * BrowserProjectsDialog — ブラウザ保存の一覧から開く・削除するダイアログ。開いている間だけマウントする。
 * 削除は取り消せないので、一覧の下で確認してから親に伝える（選択のボタンの中にボタンを入れ子にできないため、行の中には出さない）
 */
export function BrowserProjectsDialog({
  list,
  onOpen,
  onRemove,
  onClose,
}: BrowserProjectsDialogProps): React.ReactNode {
  const [removing, setRemoving] = useState<string | null>(null);

  const body = () => {
    if (!list.ok) {
      return (
        <p className={styles.message} role="alert">
          {BROWSER_STORAGE_UNAVAILABLE_LIST_MESSAGE}
        </p>
      );
    }
    if (list.value.length === 0) {
      return (
        <p className={styles.message}>
          ブラウザに保存したプロジェクトはありません
        </p>
      );
    }
    return (
      <NavList
        ariaLabel="ブラウザに保存したプロジェクト"
        variant="list"
        tone="light"
        removeLabel="削除"
        className={styles.list}
        items={list.value.map((meta) => ({
          key: meta.name,
          name: meta.name,
          current: false,
          onSelect: () => onOpen(meta.name),
          onRemove: () => setRemoving(meta.name),
          content: (
            <span className={styles.entry}>
              <span className={styles.entryTitle}>{meta.name}</span>
              <span className={styles.entryDetail}>
                <span className={styles.detailItem}>
                  {formatSavedAt(meta.savedAt)}
                </span>
                <span className={styles.detailItem}>
                  {formatLength(meta.length)}
                </span>
              </span>
            </span>
          ),
        }))}
      />
    );
  };

  return (
    <Dialog
      isOpen
      title="ブラウザから開く"
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          閉じる
        </Button>
      }
    >
      {body()}
      {removing !== null && (
        <div className={styles.confirm} role="group" aria-label="削除の確認">
          <p className={styles.confirmText}>{removing} を削除しますか？</p>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              onRemove(removing);
              setRemoving(null);
            }}
          >
            削除する
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setRemoving(null)}
          >
            やめる
          </Button>
        </div>
      )}
    </Dialog>
  );
}
