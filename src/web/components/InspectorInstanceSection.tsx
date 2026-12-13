import React from 'react';
import { Button } from './ui/Button';
import { InspectorHint, InspectorRow } from './InspectorPanel';
import styles from './InspectorInstanceSection.module.scss';

/** ポートの現在値。シミュレーションしていなければ undefined */
export type PortValue = boolean | undefined;

export interface InspectorInstanceSectionProps {
  /** ルートからのインスタンス名の列 */
  path: string[];
  defName: string;
  inputValues: PortValue[];
  outputValues: PortValue[];
  /** 値の tick。停止中は null */
  tick: number | null;
  onOpenDef: () => void;
}

function ValueChip({ value }: { value: PortValue }): React.ReactNode {
  if (value === undefined) return <span className={styles.none}>—</span>;
  return (
    <span className={value ? styles.on : styles.off}>{value ? '1' : '0'}</span>
  );
}

/** InspectorInstanceSection — インスタンスタブのプロパティ（読み取り専用）。パス・定義・ポートの現在値 */
export function InspectorInstanceSection({
  path,
  defName,
  inputValues,
  outputValues,
  tick,
  onOpenDef,
}: InspectorInstanceSectionProps): React.ReactNode {
  const rows = Math.max(inputValues.length, outputValues.length);
  return (
    <>
      <InspectorRow label="パス">{path.join('/')}</InspectorRow>
      <InspectorRow label="定義">
        <div className={styles.line}>
          <span>{defName}</span>
          <Button variant="ghost" size="sm" onClick={onOpenDef}>
            定義を開く
          </Button>
        </div>
      </InspectorRow>
      <InspectorRow
        label={tick === null ? 'ポートの値' : `ポートの値（Tick ${tick}）`}
      >
        <table className={styles.ports}>
          <tbody>
            {Array.from({ length: rows }, (_, i) => (
              <tr key={i}>
                <td className={styles.in}>
                  {i < inputValues.length && `in${i}`}
                </td>
                <td>
                  {i < inputValues.length && (
                    <ValueChip value={inputValues[i]} />
                  )}
                </td>
                <td className={styles.out}>
                  {i < outputValues.length && `out${i}`}
                </td>
                <td>
                  {i < outputValues.length && (
                    <ValueChip value={outputValues[i]} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </InspectorRow>
      <InspectorHint>
        中のモジュールをダブルクリックすると、さらに中のインスタンスを開きます。
      </InspectorHint>
    </>
  );
}
