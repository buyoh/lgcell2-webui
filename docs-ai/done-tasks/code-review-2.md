# コードレビュー (2回目)

ソースコード、テストコード、設定ファイルのレビュー結果。

## 進捗

| # | 問題 | 重要度 | 状態 |
|---|------|--------|------|
| 1 | SplitView ドラッグ処理のイベントリスナー管理 | high | → `tasks/splitview-drag-listener.md` に分割 |
| 2 | CircuitContainer の SRP 違反 | medium | → `tasks/circuit-container-srp.md` に分割 |
| 3 | ペイン閉じ時のパネル孤立問題 | medium | → `tasks/pane-close-orphan.md` に分割 |
| 4 | presubmit.sh のパッケージマネージャ不一致 | medium | → `tasks/presubmit-package-manager.md` に分割 |
| 5 | posKey 関数の重複 | low | **完了** — `posKey` を `gridGeometry.ts` にエクスポート済 |
| 6 | useGridZoom の useEffect 再実行 | low | → `tasks/usegridzoom-effect-rerun.md` に分割 |
| 7 | CELL_SIZE レガシー定数 | low | **完了** — `DEFAULT_CELL_SIZE` にリネーム済 |

## 1. SplitView のドラッグ処理における非効率なイベントリスナー管理

**重要度: high**

### 問題点

`SplitView.tsx` の `SplitContainer` で、分割比率のドラッグ中に `useEffect` が `localRatio` に依存しているため、`handleMouseMove` で `setLocalRatio()` が呼ばれるたびに（＝マウス移動のたびに）以下のサイクルが発生する：

1. `setLocalRatio(newRatio)` → 再レンダリング
2. `useEffect` cleanup → `window.removeEventListener('mousemove', ...)` / `window.removeEventListener('mouseup', ...)`
3. `useEffect` 再実行 → `window.addEventListener('mousemove', ...)` / `window.addEventListener('mouseup', ...)`

これにより：
- マウス移動のたびにイベントリスナーの付け外しが発生し、パフォーマンスが低下する
- cleanup と再登録の間に `mouseup` イベントが発生した場合、イベントが捕捉されないレースコンディションが存在する

### 違反するルール / 設計原則

- 一般的な React パフォーマンスベストプラクティス（不要な副作用の再実行を避ける）
- ドラッグ操作中のイベントハンドリングの安定性

### 解決策

`localRatio` を `useRef` で保持し、`useEffect` の依存配列から除外する。`handleMouseUp` では ref の現在値を読み取る。

```typescript
const localRatioRef = useRef(ratio);
// handleMouseMove 内: localRatioRef.current = newRatio; setLocalRatio(newRatio);
// handleMouseUp 内: onRatioChange(firstPanelId, localRatioRef.current);
```

**影響範囲**: `SplitView.tsx` のみ。テスト `SplitView.spec.tsx` にドラッグ操作のテストを追加すべき。

---

## 2. CircuitContainer が単一責任原則 (SRP) に違反

**重要度: medium**

### 問題点

`CircuitContainer.tsx` が以下の責務を1ファイルに集約している：

- タブ管理（追加・削除・選択）
- レイアウトツリー管理（分割・閉じる・比率変更）
- シミュレーション制御の接続
- セル選択の接続
- ペインごとの Atom 生成（`PaneContent` 内部コンポーネント）

特に `PaneContent` は `useMemo` で複数の派生 Atom（`vpAtom`, `csAtom`, `syncBoundsAtom`）を生成しており、実質的にストア層のロジックがコンポーネント内に埋め込まれている。

### 違反するルール / 設計原則

- copilot-instructions.md「単一責任原則に従い、モジュール・構造体を分割する」
- コンポーネント層とストア層の関心の分離

### 解決策

**案A**: `PaneContent` を独立したコンテナコンポーネント `PaneContainer.tsx` に分離し、ペインごとの Atom 生成ロジックも分離する。

**案B**: タブ操作・レイアウト操作を専用のカスタムフック（`useTabManagement`, `useLayoutManagement`）に抽出する。

**影響範囲**: `CircuitContainer.tsx` → 新規ファイル作成。既存テストへの影響は小さい（内部リファクタリング）。

---

## 3. ペイン閉じ時のパネル孤立問題

**重要度: medium**

### 問題点

`handleClosePane` はレイアウトツリーからペインを除去するが、`panelsAtom` からパネルを削除しない。結果として：

- TabBar にタブが残るが、そのタブに対応するペインがレイアウトに存在しない
- タブをクリックしても `setActivePanelId` が呼ばれるだけで、パネルの内容を表示する場所がない
- 「幽霊タブ」が発生する

一方 `handleTabClose` は `panelsAtom` と `layoutAtom` の両方から正しく削除している。

### 違反するルール / 設計原則

- データの一貫性（パネルリストとレイアウトツリーの不整合）
- ユーザーの期待に反する UI 動作

### 解決策

**案A**: `handleClosePane` でもパネルを `panelsAtom` から削除し、`handleTabClose` と同じ動作にする。

**案B**: `handleClosePane` の後、パネルのタブを選択したときにレイアウトにペインを復元するロジックを追加する。

**案C**: ペイン閉じ時に、レイアウトに存在しないパネルを TabBar に表示しないようフィルタする。

**影響範囲**: `CircuitContainer.tsx`。案A が最も単純。案B/C はタブ復元 UX が必要で追加の設計が必要。

---

## 4. presubmit.sh のパッケージマネージャ不一致

**重要度: medium**

### 問題点

`presubmit.sh` が `yarn lint-fix` / `yarn test` を使用しているが、プロジェクトは `npm` を使用している（`package-lock.json` が存在し、`yarn.lock` は存在しない）。

yarn がインストールされていない環境ではプリサブミットチェックが実行できない。

### 違反するルール / 設計原則

- 開発環境の一貫性

### 解決策

`yarn` → `npm run` に変更する：

```bash
npm run lint-fix
npm test
```

**影響範囲**: `presubmit.sh` のみ。

---

## 5. posKey 関数の重複

**重要度: low**

### 問題点

`posKey(x: number, y: number): string` 関数が `circuitOperations.ts` と `circuitParser.ts` の両方に定義されている。同一のロジック（`${x},${y}` 形式の文字列生成）が重複している。

### 違反するルール / 設計原則

- DRY 原則（Don't Repeat Yourself）

### 解決策

共通ユーティリティとして `utils/gridGeometry.ts` または新規ファイル `utils/posKey.ts` にエクスポートする。

**影響範囲**: `circuitOperations.ts`, `circuitParser.ts`, 関連テストの import 変更。

---

## 6. useGridZoom の useEffect が毎ズームステップで再実行される

**重要度: low**

### 問題点

`useGridZoom` の `useEffect` が `[containerRef, cellSize, offset, setCellSize, setOffset]` に依存している。ズーム操作のたびに `cellSize` と `offset` が変化するため、effect が再実行されてイベントリスナーを付け直す。

問題点 1 と同様のパターンだが、ズーム操作はドラッグほど連続的でないため影響は軽微。

### 違反するルール / 設計原則

- React パフォーマンスベストプラクティス

### 解決策

`cellSize`, `offset`, `setCellSize`, `setOffset` を ref に保持し、`useEffect` の依存を `[containerRef]` のみにする。

**影響範囲**: `useGridZoom.ts` のみ。テスト `useGridZoom.spec.tsx` の修正は不要（外部動作は同じ）。

---

## 7. gridGeometry.ts のレガシー定数 CELL_SIZE

**重要度: low**

### 問題点

`gridGeometry.ts` で `export const CELL_SIZE = 60` がエクスポートされているが、セルサイズは現在動的に `cellSizeAtom` で管理されている。`CELL_SIZE` はデフォルト引数値やテストコードでのみ使用されており、実運用のコードパスでは使われない。

開発者が新しいコードで `CELL_SIZE` を使用してしまうリスクがある。

### 違反するルール / 設計原則

- 誤解を招くエクスポート（モジュールの利用者が定数値に依存してしまう）

### 解決策

**案A**: `CELL_SIZE` の export を削除し、テストでは直接 `60` を使用する。

**案B**: `DEFAULT_CELL_SIZE` にリネームして「デフォルト値」であることを明示する。関数のデフォルト引数もこの定数を参照する。

**影響範囲**: `gridGeometry.ts`, `gridGeometry.spec.ts`, `GridView.spec.tsx`。
