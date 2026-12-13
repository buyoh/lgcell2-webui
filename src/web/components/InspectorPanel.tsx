import React from 'react';
import styles from './InspectorPanel.module.scss';

export interface InspectorPanelProps {
  /** セクションの種類（回路 / 定義 / モジュール / インスタンス） */
  heading: string;
  /** 対象の名前 */
  title: React.ReactNode;
  /** 名前の横に置く操作（名前を変更など） */
  titleAction?: React.ReactNode;
  children?: React.ReactNode;
}

/** InspectorPanel — 右側のプロパティ表示の枠。中身は Inspector*Section が描く */
export function InspectorPanel({
  heading,
  title,
  titleAction,
  children,
}: InspectorPanelProps): React.ReactNode {
  return (
    <aside className={styles.inspector} aria-label="Inspector">
      <h2 className={styles.heading}>{heading}</h2>
      <div className={styles.title}>
        <span className={styles.name}>{title}</span>
        {titleAction}
      </div>
      {children}
    </aside>
  );
}

export interface InspectorRowProps {
  /** 項目名。入力部品を持つ行は Field のラベルを使うので省略する */
  label?: string;
  children: React.ReactNode;
}

/** InspectorRow — Inspector の 1 項目（項目名と値） */
export function InspectorRow({
  label,
  children,
}: InspectorRowProps): React.ReactNode {
  return (
    <div className={styles.row}>
      {label && <div className={styles.key}>{label}</div>}
      {children}
    </div>
  );
}

/** InspectorHint — 補足（灰色）。tone="error" で検証エラー */
export function InspectorHint({
  tone = 'hint',
  children,
}: {
  tone?: 'hint' | 'error';
  children: React.ReactNode;
}): React.ReactNode {
  return (
    <p
      className={tone === 'error' ? styles.error : styles.hint}
      role={tone === 'error' ? 'alert' : undefined}
    >
      {children}
    </p>
  );
}
