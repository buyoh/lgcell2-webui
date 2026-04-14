# UI コンポーネント・インタラクション設計

## Toolbar の拡張

### Place モードボタン

既存の `MODES` 配列に `'place-sub'` を追加する。

```typescript
const MODES: { value: EditorMode; label: string }[] = [
  { value: 'view', label: 'View' },
  { value: 'positive', label: 'Positive' },
  { value: 'negative', label: 'Negative' },
  { value: 'delete', label: 'Delete' },
  { value: 'place-sub', label: 'Place' },
];
```

### サブ回路セレクタ

Place モードがアクティブな場合のみ、サブ回路を選択する `<select>` を表示する。

```
[View] [Positive] [Negative] [Delete] [Place▼]  Sub: [inverter ▼]
```

#### Props 拡張

```typescript
export interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  cellSize: number;
  onCellSizeChange: (size: number) => void;
  // 追加
  subCircuitNames: string[];
  placementTarget: string | null;
  onPlacementTargetChange: (name: string | null) => void;
}
```

#### 動作

- Place ボタンクリック → `'place-sub'` モードに切り替え
- サブ回路セレクタの初期値: `subCircuitNames[0]` または `null`（サブ回路が存在しない場合）
- サブ回路が存在しない場合: Place ボタンを `disabled` にする
- セレクタ変更 → `onPlacementTargetChange` で配置対象を更新

## GridView の拡張

### モジュールポートの描画

`Circuit.modules` （`ModuleRect[]`）を受け取り、モジュールを視覚的に描画する。

#### モジュール境界

各モジュールの占有領域（入力ポートと出力ポートを囲む最小矩形）にストローク付き半透明の背景矩形を描画する。

```
┌─────────────────┬─────────────────┐
│  [I] input      │  [O] output     │
│  [I] input      │  [O] output     │
└─────────────────┴─────────────────┘
 ← サブ回路名ラベル表示 →
```

#### ポートの色分け

| 要素 | 色 |
|---|---|
| モジュール境界ストローク | `#8b5cf6`（紫系） |
| モジュール境界背景 | `rgba(139, 92, 246, 0.08)` |
| サブ回路名ラベル | `#8b5cf6` |

通常のセル描画とは別レイヤーとして、ワイヤの下・セルの上に配置する。

#### GridViewProps の変更なし

`circuit: Circuit` の中に `modules: ModuleRect[]` が含まれるため、Props の変更は不要。

### 配置プレビュー（任意）

Place モードでマウスホバー時に配置先のプレビューを表示する。ただし初期実装では省略可能。実装する場合は `onMouseMove` でグリッド座標を計算し、半透明の矩形を描画する。

## useCellSelection の拡張

### place-sub モード時の動作

`handleCellClick` に `'place-sub'` モードの分岐を追加する。

```typescript
if (mode === 'place-sub') {
  // pos = クリックしたセル座標
  // 配置処理は CircuitContainer から注入するコールバックで実行
  onPlaceModule?.(pos);
  return;
}
```

#### Props 拡張案

`useCellSelection` にオプショナルなコールバックを追加する。

```typescript
export function useCellSelection(
  mode: EditorMode,
  circuitInput: WasmCircuitInput,
  setCircuitInput: (input: WasmCircuitInput) => void,
  options?: {
    onPlaceModule?: (pos: Pos) => void;
  }
): UseCellSelectionResult
```

## ErrorPopup コンポーネント

配置失敗時にエラーメッセージを表示する DOM ベースのポップアップ。`alert()` は使用しない。

### Props

```typescript
export interface ErrorPopupProps {
  message: string | null;
  onClose: () => void;
}
```

### 動作

- `message` が `null` でない場合にポップアップを表示
- 一定時間（3秒）後に自動で非表示、または閉じるボタンで即座に非表示
- 画面下部中央に固定配置（`position: fixed`）

### スタイル

```scss
.error-popup {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  background: #dc2626;
  color: #fff;
  padding: 8px 20px;
  border-radius: 6px;
  font-size: 14px;
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 12px;

  &__close {
    background: transparent;
    border: none;
    color: #fff;
    cursor: pointer;
    font-size: 16px;
  }
}
```

## CircuitContainer の統合

### 配置ハンドラ

```typescript
const handlePlaceModule = useCallback(
  (pos: Pos) => {
    if (!placementTarget) return;
    const subDef = project.sub_circuits?.get(placementTarget);
    if (!subDef) return;

    const error = validateModulePlacement(circuitInput, subDef, pos);
    if (error !== null) {
      setErrorMessage(error);
      return;
    }

    const updated = addModule(circuitInput, placementTarget, subDef, pos);
    setCircuitInput(updated);
  },
  [placementTarget, project, circuitInput, setCircuitInput]
);
```

### エラー状態管理

```typescript
const [errorMessage, setErrorMessage] = useState<string | null>(null);
```

### モード変更時の連動

```typescript
const handleModeChange = useCallback(
  (newMode: EditorMode) => {
    setMode(newMode);
    if (newMode !== 'place-sub') {
      setPlacementTarget(null);
    }
  },
  [setMode, setPlacementTarget]
);
```

### Place モード進入時にサブ回路が存在しない場合

`subCircuitNames` が空配列の場合、Toolbar の Place ボタンが `disabled` になるため、そもそもモードに入れない。

## 操作フロー

```
1. サイドバーでサブ回路を作成済み
2. Main 回路（または別サブ回路）のタブを選択
3. Toolbar で Place ボタンをクリック → place-sub モードに入る
4. サブ回路セレクタで配置対象を選択（例: "inverter"）
5. グリッド上のセルをクリック
   ├── 配置成功 → モジュールが追加される、引き続き配置モードを維持
   └── 配置失敗 → ErrorPopup にエラーメッセージ表示
6. 他のモードボタンをクリック → 配置モード終了
```

## テスト

### Toolbar.test.tsx

- Place ボタンの表示と mode 切り替え
- サブ回路セレクタの表示（place-sub モード時のみ）
- サブ回路が空の場合 Place ボタンが disabled

### GridView.test.tsx

- モジュール境界矩形の描画
- モジュールポートセルの表示

### useCellSelection.test.ts

- place-sub モードで `onPlaceModule` コールバックが呼ばれること

### ErrorPopup.test.tsx

- message が null のとき非表示
- message があるとき表示
- 閉じるボタンで `onClose` が呼ばれること

### CircuitContainer.test.tsx（統合）

- 配置成功で `modules` にモジュールが追加されること
- 配置失敗でエラーポップアップが表示されること
