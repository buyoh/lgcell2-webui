# PaneContainer の React Rules of Hooks 違反

`PaneContainer.tsx` で早期 return の後に Hook が呼ばれており、React Rules of Hooks に違反している。

作成日: 2026-04-23
ステータス: 未着手
重要度: high
元タスク: code-review-4 #2

## 背景・動機

React の Rules of Hooks は、全レンダリングで同数・同順の Hook 呼び出しを要求する。`PaneContainer` では `panelAtom` が null の場合に early return しているが、その後に複数の Hook（`useAtomValue`, `usePaneScopedAtoms`, `useAtom`, `useMemo`）が呼ばれている。

## 問題点

```tsx
const panelAtom = panelIndex >= 0 ? panelAtomsList[panelIndex] : null;
if (!panelAtom) {
  return null;            // ← early return
}
const panel = useAtomValue(panelAtom);           // ← Hook
const paneAtoms = usePaneScopedAtoms(panelAtom); // ← Hook
```

`panelAtom` が null になる経路は低頻度だが、一度でも発生すると Hook の呼び出し順序が変わり state が壊れる。

## 設計・方針

### 案A: early return を Hook の後に移動する

`panelAtom ?? someFallbackAtom` で fallback を用意し、全 Hook を呼び切ってから null 判定する。ただし `panelAtom` が Atom 型のため fallback の用意が煩雑。

### 案B（推奨）: PaneContainer の外で null を排除する

`CircuitContainer` 側で `activePanelId !== null` ガードを既にしているが、`panels` と `activePanelId` の間でレース条件が発生しうる。`activePanelAtom` を直接使って undefined を排除するパターンに変更する。

### 案C（推奨・現実的）: 内部コンポーネントに分離

`PaneInner` コンポーネントを作成し、親で `panelAtom` の null 判定、子では `panelAtom` を必須 prop として受け取って Hook を呼ぶ。

## 影響範囲

- `src/web/containers/PaneContainer.tsx`
- 新規テスト: パネル 0 件時に PaneContainer が破棄されるケース
