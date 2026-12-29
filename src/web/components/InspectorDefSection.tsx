import React from 'react';
import type { CircuitRef } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import { Field } from './ui/Field';
import { InputNumber } from './ui/InputNumber';
import { NavList } from './ui/NavList';
import { InspectorHint, InspectorRow } from './InspectorPanel';
import styles from './InspectorDefSection.module.scss';

/** 定義のポート数の上限（作成ダイアログと共通） */
export const MAX_DEF_PORT_COUNT = 16;

/** 定義の使用箇所 1 回路分 */
export interface DefUsageView {
  host: CircuitRef;
  count: number;
  /** その回路で定義を使っているモジュールのインスタンス名（名前なしは含めない） */
  names: string[];
}

export interface InspectorDefSectionProps {
  inCount: number;
  outCount: number;
  onPortCountChange: (side: 'in' | 'out', count: number) => void;
  /** ポート数の変更を拒否した理由（側ごと） */
  portErrors: { in: string[]; out: string[] };
  /** 帯の範囲の説明（入力列 x=0（y=0〜1）〜 出力列 x=3（y=0〜1）） */
  band: string;
  /** 帯の問題（「(3, 2) が帯の外です」など） */
  bandProblems: string[];
  usages: DefUsageView[];
  onOpenUsage: (host: CircuitRef) => void;
  /** ポートのないモジュールの一覧と削除 */
  children?: React.ReactNode;
  /** ポート数の編集を無効にする理由（シミュレーション中）。null なら有効 */
  lockedReason?: string | null;
}

/** InspectorDefSection — 定義のプロパティ（ポート数・帯・使用箇所） */
export function InspectorDefSection({
  inCount,
  outCount,
  onPortCountChange,
  portErrors,
  band,
  bandProblems,
  usages,
  onOpenUsage,
  children,
  lockedReason = null,
}: InspectorDefSectionProps): React.ReactNode {
  const usedModules = usages.reduce((sum, u) => sum + u.count, 0);
  const errors = [...portErrors.in, ...portErrors.out];
  return (
    <>
      <div className={styles.pair}>
        <Field tone="dark" label="入力ポート">
          {({ id }) => (
            <InputNumber
              id={id}
              tone="dark"
              commitOn="blur"
              min={1}
              max={MAX_DEF_PORT_COUNT}
              value={inCount}
              disabled={lockedReason !== null}
              title={lockedReason ?? undefined}
              onChange={(count) => onPortCountChange('in', count)}
              className={styles.number}
            />
          )}
        </Field>
        <Field tone="dark" label="出力ポート">
          {({ id }) => (
            <InputNumber
              id={id}
              tone="dark"
              commitOn="blur"
              min={1}
              max={MAX_DEF_PORT_COUNT}
              value={outCount}
              disabled={lockedReason !== null}
              title={lockedReason ?? undefined}
              onChange={(count) => onPortCountChange('out', count)}
              className={styles.number}
            />
          )}
        </Field>
      </div>
      {usedModules > 0 && (
        <InspectorHint>
          使用中の {usedModules} 個のモジュールにも反映されます
        </InspectorHint>
      )}
      {errors.map((e) => (
        <InspectorHint key={e} tone="error">
          {e}
        </InspectorHint>
      ))}
      <InspectorRow label="帯">
        {band}
        {bandProblems.map((p) => (
          <InspectorHint key={p} tone="error">
            ⚠ {p}
          </InspectorHint>
        ))}
      </InspectorRow>
      <InspectorRow label="使用箇所">
        {usages.length === 0 ? (
          <InspectorHint>使われていません</InspectorHint>
        ) : (
          <NavList
            variant="list"
            ariaLabel="使用箇所"
            removeLabel="削除"
            className={styles.usages}
            items={usages.map((u) => {
              const name = circuitRefDisplayName(u.host);
              return {
                key: u.host.main ? '__main__' : u.host.id,
                name,
                current: false,
                onSelect: () => onOpenUsage(u.host),
                content: (
                  <>
                    <span className={styles.usageHost}>{name}</span>
                    <span className={styles.usageCount}>
                      {u.count} 個
                      {u.names.length > 0 && `（${u.names.join(', ')}）`}
                    </span>
                  </>
                ),
              };
            })}
          />
        )}
      </InspectorRow>
      {children}
    </>
  );
}
