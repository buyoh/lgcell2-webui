import { atom } from 'jotai';
import type { LayoutNode, PaneNode, PanelId, SplitDirection } from '../types/circuit';
import { panelsAtom, activePanelIdAtom } from './panelAtom';

/** レイアウトツリーの初期値を取得する Atom */
const initialLayoutAtom = atom<LayoutNode>((get) => {
  const panels = get(panelsAtom);
  return { type: 'pane', panelId: panels[0].id };
});

/** レイアウトツリー */
export const layoutAtom = atom<LayoutNode>(
  (get) => get(internalLayoutAtom) ?? get(initialLayoutAtom),
  (_get, set, update: LayoutNode) => {
    set(internalLayoutAtom, update);
  }
);

const internalLayoutAtom = atom<LayoutNode | null>(null);

/** レイアウトツリーからすべてのパネル ID を収集する */
export function collectPanelIds(node: LayoutNode): PanelId[] {
  if (node.type === 'pane') {
    return [node.panelId];
  }
  return [...collectPanelIds(node.first), ...collectPanelIds(node.second)];
}

/** 指定した panelId のペインを SplitNode に置き換える */
export function splitPane(
  node: LayoutNode,
  targetPanelId: PanelId,
  newPanelId: PanelId,
  direction: SplitDirection
): LayoutNode {
  if (node.type === 'pane') {
    if (node.panelId === targetPanelId) {
      return {
        type: 'split',
        direction,
        ratio: 0.5,
        first: { type: 'pane', panelId: targetPanelId },
        second: { type: 'pane', panelId: newPanelId },
      };
    }
    return node;
  }
  return {
    ...node,
    first: splitPane(node.first, targetPanelId, newPanelId, direction),
    second: splitPane(node.second, targetPanelId, newPanelId, direction),
  };
}

/** 指定した panelId のペインを閉じる（親 SplitNode をもう一方の子に置き換え） */
export function closePane(
  node: LayoutNode,
  targetPanelId: PanelId
): LayoutNode | null {
  if (node.type === 'pane') {
    return node.panelId === targetPanelId ? null : node;
  }
  // SplitNode
  if (
    node.first.type === 'pane' &&
    node.first.panelId === targetPanelId
  ) {
    return node.second;
  }
  if (
    node.second.type === 'pane' &&
    node.second.panelId === targetPanelId
  ) {
    return node.first;
  }
  // 再帰的に子を探索
  const newFirst = closePane(node.first, targetPanelId);
  if (newFirst !== node.first) {
    return newFirst === null
      ? node.second
      : { ...node, first: newFirst };
  }
  const newSecond = closePane(node.second, targetPanelId);
  if (newSecond !== node.second) {
    return newSecond === null
      ? node.first
      : { ...node, second: newSecond };
  }
  return node;
}

/** 指定した panelId のペインの分割比率を更新する */
export function updateRatio(
  node: LayoutNode,
  targetPanelId: PanelId,
  ratio: number
): LayoutNode {
  if (node.type === 'pane') return node;
  // このSplitNodeの直接の子に targetPanelId があれば ratio を更新
  const hasTarget =
    (node.first.type === 'pane' && node.first.panelId === targetPanelId) ||
    (node.second.type === 'pane' && node.second.panelId === targetPanelId);
  if (hasTarget) {
    return { ...node, ratio: Math.max(0.1, Math.min(0.9, ratio)) };
  }
  return {
    ...node,
    first: updateRatio(node.first, targetPanelId, ratio),
    second: updateRatio(node.second, targetPanelId, ratio),
  };
}

/** レイアウトツリーがペインを1つしか持たないかどうか */
export function isSinglePane(node: LayoutNode): boolean {
  return node.type === 'pane';
}

/** 指定パネルIDをレイアウトツリーから除去する（タブ削除時用） */
export function removePanelFromLayout(
  node: LayoutNode,
  panelId: PanelId
): LayoutNode | null {
  return closePane(node, panelId);
}
