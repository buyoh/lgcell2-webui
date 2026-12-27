import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import type { CircuitRef, Pos } from '../types/circuit';
import {
  validateModulePlacement,
  type PlacementCheck,
} from '../services/circuitOperations';
import { placementTargetAtom } from '../stores/editorAtom';
import { projectAtom } from '../stores/projectAtom';
import { getDef } from '../utils/circuitDefs';
import {
  placementLayout,
  portsFromLayout,
  type ModulePorts,
} from '../utils/module-geometry';

/** 配置の計算結果。プレビュー（ゴースト）とクリックの両方で使う */
export interface PlacementPlan {
  defName: string;
  ports: ModulePorts;
  check: PlacementCheck;
}

/**
 * 配置の幅（入力列から出力列までの x の差）。1 に固定する（置いた後の形は Inspector で変えられる）
 */
export const PLACEMENT_WIDTH = 1;

/**
 * アンカー（クリック・ホバーしたセル）に defName を置いたときの形と可否。
 * 定義がなければ null。プレビューとクリックで同じ計算を使うため、関数として切り出す
 */
export function planPlacement(
  project: CircuitJson,
  host: CircuitRef,
  defName: string,
  anchor: Pos
): PlacementPlan | null {
  const def = getDef(project, defName);
  if (!def) return null;
  const ports = portsFromLayout(def, placementLayout(anchor, PLACEMENT_WIDTH));
  return {
    defName,
    ports,
    check: validateModulePlacement(project, host, defName, ports),
  };
}

/** 配置プレビュー。配置対象・表示中の回路（host）から、ホバー中のセルに置いたときの形と可否を求める */
export function usePlacementPreview(
  hoverCell: Pos | null,
  host: CircuitRef
): PlacementPlan | null {
  const project = useAtomValue(projectAtom);
  const target = useAtomValue(placementTargetAtom);
  return useMemo(
    () =>
      hoverCell && target
        ? planPlacement(project, host, target, hoverCell)
        : null,
    [project, host, target, hoverCell]
  );
}
