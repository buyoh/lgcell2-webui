import React from 'react';
import { Button } from './ui/Button';
import { InspectorHint, InspectorRow } from './InspectorPanel';
import { moduleLabel } from './GridModules';
import styles from './InspectorPortlessModules.module.scss';

export interface PortlessModule {
  /** 本体の modules の添字 */
  index: number;
  name: string | null;
  def: string;
}

export interface InspectorPortlessModulesProps {
  modules: PortlessModule[];
  onRemove: (index: number) => void;
  /** 削除を無効にする理由（シミュレーション中）。null なら有効 */
  lockedReason?: string | null;
}

/**
 * InspectorPortlessModules — in / out の両方が空のモジュール（読み込んだ JSON など）の一覧。
 * グリッドに描けず選択もできないので、ここから削除できるようにする
 */
export function InspectorPortlessModules({
  modules,
  onRemove,
  lockedReason = null,
}: InspectorPortlessModulesProps): React.ReactNode {
  if (modules.length === 0) return null;
  return (
    <InspectorRow label="ポートのないモジュール">
      <InspectorHint>
        グリッドに表示できません（module-port-empty）
      </InspectorHint>
      <ul className={styles.list}>
        {modules.map((m) => {
          const label = moduleLabel(m);
          return (
            <li key={m.index} className={styles.item}>
              <span className={styles.label}>{label}</span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${label} を削除`}
                onClick={() => onRemove(m.index)}
                disabled={lockedReason !== null}
                title={lockedReason ?? undefined}
              >
                削除
              </Button>
            </li>
          );
        })}
      </ul>
    </InspectorRow>
  );
}
