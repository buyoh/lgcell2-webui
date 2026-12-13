import React from 'react';
import { InspectorHint, InspectorRow } from './InspectorPanel';

export interface InspectorCircuitSectionProps {
  cellCount: number;
  wireCount: number;
  moduleCount: number;
  /** ポートのないモジュールの一覧と削除（定義のセクションでも使う） */
  children?: React.ReactNode;
}

/** InspectorCircuitSection — Main 回路のプロパティ（セル・ワイヤ・モジュールの数） */
export function InspectorCircuitSection({
  cellCount,
  wireCount,
  moduleCount,
  children,
}: InspectorCircuitSectionProps): React.ReactNode {
  return (
    <>
      <InspectorRow label="セル / ワイヤ / モジュール">
        {cellCount} / {wireCount} / {moduleCount}
      </InspectorRow>
      {children}
      <InspectorHint>
        モジュールの枠線かラベルをクリックすると、ここにモジュールのプロパティを表示します。
      </InspectorHint>
    </>
  );
}
