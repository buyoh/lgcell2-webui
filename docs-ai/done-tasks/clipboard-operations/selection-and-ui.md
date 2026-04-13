# 矩形選択・コンテキストメニュー・エラーポップアップ

## 矩形範囲選択

### 動作仕様

| 操作 | モード | 動作 |
|---|---|---|
| 左クリックドラッグ | View | 矩形範囲を選択（既存の選択を置き換え） |
| Ctrl+左クリックドラッグ | View | 矩形範囲を既存の選択に追加 |
| 左クリック（セル外） | View | 選択をクリア |
| 左クリックドラッグ | positive/negative/delete | 何もしない（セルクリック操作を維持） |

### 選択判定

矩形範囲内に中心点が含まれるセルを選択対象とする。セルは回路の `cells` 配列（Wire の端点から導出）に存在するもののみ対象。

```
矩形の SVG 座標 (rx1, ry1, rx2, ry2)
  ↓
グリッド座標の範囲を算出
  ↓
circuit.cells から範囲内のセルをフィルタ
  ↓
Ctrl なし → selectedCells を置き換え
Ctrl あり → selectedCells に追加（重複は除外）
```

### 選択状態の型定義

`src/web/types/circuit.ts` に追加:

```typescript
/** 矩形選択中のドラッグ状態 */
export interface SelectionRect {
  /** SVG 座標系でのドラッグ開始点 */
  startX: number;
  startY: number;
  /** SVG 座標系での現在のマウス位置 */
  currentX: number;
  currentY: number;
}
```

### Atom 設計

`src/web/stores/selectionAtom.ts`:

```typescript
import { atom } from 'jotai';
import type { Pos, SelectionRect } from '../types/circuit';
import type { ClipboardData } from '../services/circuitOperations';

/** View モードで選択中のセル */
export const viewSelectedCellsAtom = atom<Pos[]>([]);

/** 矩形ドラッグ中の rect（ドラッグ中でなければ null） */
export const selectionRectAtom = atom<SelectionRect | null>(null);

/** アプリケーション内クリップボード */
export const clipboardAtom = atom<ClipboardData | null>(null);
```

#### 既存の selectedCells との区別

- `useCellSelection` 内の `selectedCells`（useState）: positive/negative/delete モードでの2セル選択用
- `viewSelectedCellsAtom`: View モードでの矩形選択用

この2つは異なるモードで使用するため、同時に有効になることはない。モード切替時にそれぞれの選択状態をクリアする。

### useRectangleSelection フック

`src/web/hooks/useRectangleSelection.ts`:

```typescript
export interface UseRectangleSelectionResult {
  /** ドラッグ中の矩形（SVG 座標系） */
  selectionRect: SelectionRect | null;
  /** 選択中のセル */
  selectedCells: Pos[];
  handlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
  clearSelection: () => void;
}

export function useRectangleSelection(
  mode: EditorMode,
  circuit: Circuit,
  svgRef: React.RefObject<SVGSVGElement | null>
): UseRectangleSelectionResult;
```

**フック内部ロジック:**

```
onMouseDown(event):
  mode !== 'view' → return
  event.button !== 0 → return (左クリックのみ)
  svgPoint = clientToSvg(event, svgRef)
  selectionRectAtom = { startX: svgPoint.x, startY: svgPoint.y,
                        currentX: svgPoint.x, currentY: svgPoint.y }
  ctrl が押されていない → viewSelectedCellsAtom = []

onMouseMove(event):
  selectionRect === null → return
  svgPoint = clientToSvg(event, svgRef)
  selectionRectAtom = { ...selectionRect, currentX: svgPoint.x, currentY: svgPoint.y }

onMouseUp(event):
  selectionRect === null → return
  矩形内のセルを计算
  ctrl → 既存選択に追加 / ctrl なし → 置き換え
  selectionRectAtom = null
```

**SVG 座標変換ヘルパー:**

```typescript
function clientToSvg(
  event: React.MouseEvent,
  svgRef: React.RefObject<SVGSVGElement | null>
): { x: number; y: number } | null {
  const svg = svgRef.current;
  if (!svg) return null;
  const pt = svg.createSVGPoint();
  pt.x = event.clientX;
  pt.y = event.clientY;
  const svgPt = pt.matrixTransform(svg.getScreenCTM()!.inverse());
  return { x: svgPt.x, y: svgPt.y };
}
```

### GridView の変更

#### SVG ref の追加

```typescript
const svgRef = useRef<SVGSVGElement>(null);
// ...
<svg ref={svgRef} ... >
```

#### 選択矩形のオーバーレイ描画

SVG 内に選択中の矩形を描画する:

```typescript
{selectionRect && (
  <rect
    x={Math.min(selectionRect.startX, selectionRect.currentX)}
    y={Math.min(selectionRect.startY, selectionRect.currentY)}
    width={Math.abs(selectionRect.currentX - selectionRect.startX)}
    height={Math.abs(selectionRect.currentY - selectionRect.startY)}
    fill="rgba(66, 133, 244, 0.15)"
    stroke="rgba(66, 133, 244, 0.6)"
    strokeWidth={1}
    strokeDasharray="4 2"
    pointerEvents="none"
  />
)}
```

#### 選択セル・ワイヤのハイライト

View モードで矩形選択されたセルの表示:

- 選択セル: 黄色の太枠（既存の `selectedCells` と同じスタイル）
- 選択ワイヤ（両端点が選択セル）: 強調色またはグロー効果

GridView の `selectedCells` props に `viewSelectedCellsAtom` の値を渡す。

### Props 変更

GridView へ追加の props:

```typescript
export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  selectedCells: Pos[];
  onCellClick: (pos: Pos, cellExists: boolean) => void;
  cellSize: number;
  // --- 追加 ---
  selectionRect: SelectionRect | null;
  selectionHandlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
}
```

---

## コンテキストメニュー

### 右クリックドラッグとの共存

`useGridDrag` を改修し、右クリック時に「ドラッグ」か「クリック」かを判別できるようにする。

#### useGridDrag の変更

```typescript
const DRAG_THRESHOLD = 5; // px

const onMouseDown = useCallback((event: React.MouseEvent<HTMLElement>) => {
  if (event.button !== 2) return;
  event.preventDefault();

  // すぐにドラッグ状態にせず、mousedown 位置のみ記録
  pendingDragRef.current = {
    startX: event.clientX,
    startY: event.clientY,
    offsetX: offset.x,
    offsetY: offset.y,
  };
}, [offset.x, offset.y]);

// mousemove ハンドラ内
const handleMouseMove = useCallback((event: MouseEvent) => {
  const pending = pendingDragRef.current;
  if (!pending) return;

  const dx = event.clientX - pending.startX;
  const dy = event.clientY - pending.startY;

  if (!isDragging && Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) {
    return; // まだ閾値に達していない
  }

  if (!isDragging) {
    setIsDragging(true);
    dragStateRef.current = pending;
  }

  setOffset({
    x: pending.offsetX - dx,
    y: pending.offsetY - dy,
  });
}, [isDragging]);

// mouseup ハンドラ内
const handleMouseUp = useCallback((event: MouseEvent) => {
  const wasDragging = isDragging;
  pendingDragRef.current = null;
  dragStateRef.current = null;
  setIsDragging(false);

  // ドラッグしていなかった場合はコンテキストメニューを許可
  if (!wasDragging) {
    didDragRef.current = false;
  } else {
    didDragRef.current = true;
  }
}, [isDragging]);
```

#### 戻り値の拡張

```typescript
export interface UseGridDragResult {
  isDragging: boolean;
  /** 直前の右クリックがドラッグだったかどうか */
  didDrag: boolean;
  handlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  };
}
```

### ContextMenu コンポーネント

`src/web/components/ContextMenu.tsx`:

```typescript
export interface ContextMenuProps {
  /** メニュー表示位置（ビューポート座標） */
  x: number;
  y: number;
  /** 選択セルが存在するか */
  hasSelection: boolean;
  /** クリップボードにデータがあるか */
  hasClipboard: boolean;
  /** 操作コールバック */
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onDeleteWithRelated: () => void;
  onClose: () => void;
}

export function ContextMenu(props: ContextMenuProps): React.ReactNode;
```

**表示仕様:**

```html
<div class="context-menu" style={{ left: x, top: y, position: 'fixed' }}>
  <button disabled={!hasSelection} onClick={onCopy}>Copy</button>
  <button disabled={!hasClipboard} onClick={onPaste}>Paste</button>
  <hr />
  <button disabled={!hasSelection} onClick={onDelete}>Delete</button>
  <button disabled={!hasSelection} onClick={onDeleteWithRelated}>
    Delete with Related Wires
  </button>
</div>
```

- 固定位置（`position: fixed`）で表示
- メニュー外をクリックで閉じる
- Escape キーで閉じる
- 画面端にメニューが収まらない場合は位置を調整

**クリーンアップ:**

```typescript
// メニュー外クリックで閉じる
useEffect(() => {
  const handler = (e: MouseEvent) => {
    if (!menuRef.current?.contains(e.target as Node)) {
      onClose();
    }
  };
  document.addEventListener('mousedown', handler);
  return () => document.removeEventListener('mousedown', handler);
}, [onClose]);

// Escape で閉じる
useEffect(() => {
  const handler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}, [onClose]);
```

### コンテキストメニューの表示制御

GridView（または CircuitContainer）で管理:

```typescript
const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

// GridView の onContextMenu ハンドラ
const handleContextMenu = useCallback((e: React.MouseEvent) => {
  e.preventDefault();
  if (mode !== 'view') return;
  if (didDrag) return; // 直前がドラッグだった場合は表示しない
  setContextMenu({ x: e.clientX, y: e.clientY });
}, [mode, didDrag]);
```

---

## エラーポップアップ

### ErrorPopup コンポーネント

`src/web/components/ErrorPopup.tsx`:

```typescript
export interface ErrorPopupProps {
  /** エラーメッセージ */
  message: string;
  /** 閉じるコールバック */
  onClose: () => void;
}

export function ErrorPopup({ message, onClose }: ErrorPopupProps): React.ReactNode;
```

**表示仕様:**

- 画面右上に固定表示
- 自動的に数秒後（3秒）でフェードアウトして消える
- 手動で × ボタンで閉じられる
- `alert()` は使用しない

```html
<div class="error-popup">
  <span class="error-popup__message">{message}</span>
  <button class="error-popup__close" onClick={onClose}>×</button>
</div>
```

**スタイル:**

```scss
.error-popup {
  position: fixed;
  top: 16px;
  right: 16px;
  padding: 12px 16px;
  background: #f44336;
  color: white;
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  gap: 12px;
  z-index: 1000;
  animation: error-popup-fadein 0.2s ease;
}
```

### ペースト時のエラー表示

CircuitContainer 内:

```typescript
const [errorMessage, setErrorMessage] = useState<string | null>(null);

const handlePaste = useCallback(() => {
  if (!clipboard) return;
  const result = pasteSelection(circuitInput, clipboard, pasteTargetPos);
  if (result.success) {
    setCircuitInput(result.circuitInput);
  } else {
    setErrorMessage('Cannot paste: cells already exist at the target position.');
  }
}, [clipboard, circuitInput, pasteTargetPos, setCircuitInput]);
```

ペーストの基準位置（`pasteTargetPos`）は、コンテキストメニューを開いた時のマウス位置をグリッド座標に変換して使用する。

---

## CircuitContainer の統合

### データフロー

```
CircuitContainer
├── useAtom(editorModeAtom) → mode
├── useAtom(circuitInputAtom) → circuitInput, setCircuitInput
├── useAtomValue(circuitAtom) → circuit
├── useCellSelection(mode, circuitInput, setCircuitInput) → selectedCells, handleCellClick
├── useAtom(viewSelectedCellsAtom) → viewSelectedCells
├── useAtom(clipboardAtom) → clipboard
├── useRectangleSelection(mode, circuit, svgRef) → selectionRect, selectionHandlers
│
├── 統合された selectedCells:
│     mode === 'view' → viewSelectedCells
│     otherwise → useCellSelection.selectedCells
│
├── コンテキストメニュー状態: contextMenu, setContextMenu
├── エラーポップアップ状態: errorMessage, setErrorMessage
│
├── <GridView
│     selectedCells={mergedSelectedCells}
│     selectionRect={selectionRect}
│     selectionHandlers={selectionHandlers}
│   />
├── {contextMenu && <ContextMenu ... />}
└── {errorMessage && <ErrorPopup ... />}
```

### モード切替時の選択クリア

`editorModeAtom` の変更を検知して、両方の選択状態をクリアする:

```typescript
useEffect(() => {
  clearSelection();          // useCellSelection の clearSelection
  setViewSelectedCells([]);  // viewSelectedCellsAtom のクリア
}, [mode]);
```

---

## テスト方針

### useRectangleSelection

- View モードで左ドラッグ → 矩形内のセルが選択される
- Ctrl+ドラッグ → 既存の選択に追加される
- View 以外のモードではドラッグしても選択されない
- セル外クリック → 選択がクリアされる

### ContextMenu

- 表示時に正しいメニュー項目が表示される
- hasSelection=false の場合、Copy/Delete/Delete with Related Wires が disabled
- hasClipboard=false の場合、Paste が disabled
- メニュー外クリックで閉じる
- Escape で閉じる

### ErrorPopup

- message が表示される
- × ボタンで onClose が呼ばれる
- 自動フェードアウト後に onClose が呼ばれる
