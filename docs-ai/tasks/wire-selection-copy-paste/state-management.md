# 状態管理設計

## Atom 設計

`src/web/stores/editorAtom.ts` を拡張する。

```typescript
import { atom } from 'jotai';
import type { EditorMode, WireSelection, WireClipboard, UiError } from '../types/circuit';

/** 現在のエディタモード */
export const editorModeAtom = atom<EditorMode>('view');

/** 選択中 Wire 集合（wire key で保持） */
export const selectedWireKeysAtom = atom<Set<string>>(new Set());

/** コピー済み Wire（相対座標） */
export const wireClipboardAtom = atom<WireClipboard | null>(null);

/** 直近UIエラー */
export const editorErrorAtom = atom<UiError | null>(null);
```

## 型定義

`src/web/types/circuit.ts` を拡張する。

```typescript
export type EditorMode =
  | 'view'
  | 'positive'
  | 'negative'
  | 'delete'
  | 'select-rect'
  | 'paste';

export interface RelativePos {
  x: number;
  y: number;
}

export interface RelativeWire {
  src: RelativePos;
  dst: RelativePos;
  kind: WireKind;
}

export interface WireClipboard {
  origin: Pos; // minX, minY
  wires: RelativeWire[];
}

export interface UiError {
  code: 'PASTE_OVERLAP';
  message: string;
}
```

## Wire キーの標準化

選択・差分更新の安定化のため、Wire を一意キー化する。

```typescript
function wireKey(w: Wire): string {
  return `${w.src.x},${w.src.y}->${w.dst.x},${w.dst.y}:${w.kind}`;
}
```

## 新規フック設計

## `useWireRectSelection`

責務:

- ドラッグ矩形の状態管理
- 矩形と接触するセル集合の算出
- Wire 選択の置換 / 追加（Ctrl）

入出力:

```typescript
interface UseWireRectSelectionArgs {
  mode: EditorMode;
  circuit: Circuit;
  selectedWireKeys: Set<string>;
  setSelectedWireKeys: (next: Set<string>) => void;
}

interface UseWireRectSelectionResult {
  selectionRect: Rect | null;
  onDragStart: (event: React.MouseEvent<SVGElement>) => void;
  onDragMove: (event: MouseEvent) => void;
  onDragEnd: (event: MouseEvent) => void;
}
```

## `useWireClipboard`

責務:

- Copy / Delete の実行
- Paste 実行時の相対座標変換
- 重複検知とエラー通知

入出力:

```typescript
interface UseWireClipboardResult {
  copySelected: () => void;
  deleteSelected: () => void;
  pasteAt: (anchor: Pos) => boolean;
}
```

`pasteAt` の戻り値:

- `true`: 追加成功
- `false`: エラー（重複）またはクリップボード空

## 既存フックとの役割分離

- `useCellSelection` は従来どおりセル2点ベース操作のみ担当
- `select-rect` / `paste` モード中は `useCellSelection` のクリック処理を無効化する
- `GridView` のイベント分岐でモード別にフック呼び出しを切り替える

## データフロー

```text
CircuitContainer
├── circuitAtom / circuitInputAtom
├── editorModeAtom
├── selectedWireKeysAtom
├── wireClipboardAtom
├── editorErrorAtom
├── useCellSelection(...)            // positive/negative/delete モード
├── useWireRectSelection(...)        // select-rect モード
└── useWireClipboard(...)            // copy/delete/paste 共通
```

## 失敗時の一貫性

- Paste 重複エラー時は `circuitInputAtom` を更新しない
- 選択状態とクリップボード状態も変更しない
- `editorErrorAtom` のみ更新して UI 通知する
