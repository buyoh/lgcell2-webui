import React from 'react';
import { Button } from './ui/Button';
import styles from './InstanceBreadcrumb.module.scss';

export interface InstanceBreadcrumbProps {
  /** ルートからのインスタンス名の列 */
  path: string[];
  /** 最後のインスタンスの定義名 */
  defName: string;
  /**
   * 段のクリック。depth = 0 は Main、1 以上はパスの先頭 depth 個が指すインスタンス
   */
  onNavigate: (depth: number) => void;
}

/** InstanceBreadcrumb — インスタンスタブのパンくず（Main › adder0 › ha1 : half_adder） */
export function InstanceBreadcrumb({
  path,
  defName,
  onNavigate,
}: InstanceBreadcrumbProps): React.ReactNode {
  const last = path.length - 1;
  return (
    <nav className={styles.breadcrumb} aria-label="インスタンスの階層">
      <Button
        variant="custom"
        size="sm"
        className={styles.link}
        onClick={() => onNavigate(0)}
      >
        Main
      </Button>
      {path.map((name, i) => (
        <React.Fragment key={i}>
          <span className={styles.separator} aria-hidden="true">
            ›
          </span>
          {i === last ? (
            <strong aria-current="page">{name}</strong>
          ) : (
            <Button
              variant="custom"
              size="sm"
              className={styles.link}
              onClick={() => onNavigate(i + 1)}
            >
              {name}
            </Button>
          )}
        </React.Fragment>
      ))}
      <span className={styles.def}>: {defName}</span>
      <span className={styles.readOnly}>読み取り専用（インスタンス）</span>
    </nav>
  );
}
