# コードレビュー #3

レビュー実施日: 2026-04-09

## 新規指摘事項

### 1. DRY 違反: CircuitRef → 回路入力データの解決ロジックが 3 箇所に重複 ✅ 完了

**重要度: medium**
**ステータス: 完了**

#### 実施内容

- `src/web/utils/circuitResolver.ts` に `resolveCircuitInput(project, ref)` を新規作成
- 3 箇所（`circuitAtom.ts`, `PaneContainer.tsx`, `useSimulation.ts`）の重複ロジックを置き換え
- テスト `src/tests/web/circuitResolver.spec.ts` を追加（4 ケース）
- 全テスト pass (22 suites, 183 tests)

#### 問題点

`CircuitRef` から `WasmCircuitInput` を解決するパターン（`if (ref.main) { wires, modules, generators } else { sub_circuits.get(ref.id) }`）が以下の 3 箇所に重複している:

- `src/web/stores/circuitAtom.ts` — `circuitInputAtom` の read 部分 (L24-32)
- `src/web/containers/CircuitContainer.tsx` — `ActivePaneContent` 内 (L213-220)
- `src/web/hooks/useSimulation.ts` — `start` コールバック内 (L67-75)

#### 違反するルール / 設計原則

- DRY (Don't Repeat Yourself) 原則
- copilot-instructions.md「単一責任原則に従い、モジュール・構造体を分割する」— 回路入力の解決という独立した責務が複数箇所に分散

#### 解決策

**案A**: `projectAtom.ts` または `circuitAtom.ts` にヘルパー関数 `resolveCircuitInput(project, ref)` を追加し、3 箇所から呼び出す。

```typescript
export function resolveCircuitInput(
  project: WasmCircuitInput,
  ref: CircuitRef
): WasmCircuitInput {
  if (ref.main) {
    return { wires: project.wires, modules: project.modules, generators: project.generators };
  }
  const sub = project.sub_circuits?.get(ref.id);
  return sub ? { wires: sub.wires } : { wires: [] };
}
```

**影響範囲**: `circuitAtom.ts`, `CircuitContainer.tsx`, `useSimulation.ts` の 3 ファイル。各ファイルの該当箇所を `resolveCircuitInput` 呼び出しに置き換える。既存テストへの影響は無し（外部動作は変わらない）。

---

### 2. デッドコード: 未使用の LayoutNode 関連型定義 ✅ 完了

**重要度: low**
**ステータス: 完了** — 再実装の可能性があるため、独立タスク `docs-ai/tasks/layout-node-dead-code.md` として分離

#### 問題点

`src/web/types/circuit.ts` に以下の型が定義されているが、ソースコード中に使用箇所が無い:

- `SplitDirection`
- `SplitNode`
- `PaneNode`
- `LayoutNode`

これらは画面分割 (SplitView) 機能のために作られたが、`sub-circuit-ui` タスクで SplitView が削除された際に型定義のみ残存した。使用箇所は `.trash/` 内の削除済みコードのみ。

#### 違反するルール / 設計原則

- YAGNI (You Aren't Gonna Need It)
- コードベースの可読性（不要な型がエクスポートされていると、使用可能な API が膨張して認知負荷が上がる）

#### 解決策

`circuit.ts` から 4 つの型定義を削除する。

**影響範囲**: `src/web/types/circuit.ts` のみ。他ファイルからの import は無い。

---

### 3. useSimulation のシミュレータ生成時エラーハンドリング不足 ✅ 完了

**重要度: low**
**ステータス: 完了**

#### 実施内容

- `ISimulatorFactory.create` の戻り値を `ISimulator | null` に変更（案B）
- `WasmSimulatorFactory.create` に try-catch を追加し、失敗時 null を返す
- `useSimulation` の `start` で null チェックし失敗パネルをスキップ
- テスト追加: 部分失敗ケース・全失敗ケースの 2 件
- 全テスト pass (22 suites, 185 tests)

#### 問題点

`useSimulation.ts` の `start` コールバック内で `factoryRef.current.create(circuitInput)` を呼んでいるが、例外発生時のハンドリングが無い。WASM モジュール側で不正な入力（空の wires 配列以外の異常値等）を受け取った場合、未処理例外が発生し React レンダリングが中断する可能性がある。

#### 違反するルール / 設計原則

- 堅牢性の原則（外部リソース呼び出しのエラーハンドリング）

#### 解決策

**案A**: `create()` 呼び出しを try-catch で囲み、失敗したパネルをスキップまたはエラー状態を設定する。

**案B**: `ISimulatorFactory.create` の戻り値を `ISimulator | null` に変更し、null チェックで対応する。

**影響範囲**: `useSimulation.ts` と `simulationService.ts`（インターフェース変更の場合）。スタブ実装も更新が必要。

---

## 既存タスクの陳腐化

### 4. pane-close-orphan.md が参照するコードが存在しない ✅ 完了

**重要度: high（タスク管理上）**
**ステータス: 完了** — `docs-ai/done-tasks/pane-close-orphan.md` に移動済み

#### 問題点

`docs-ai/tasks/pane-close-orphan.md` は `handleClosePane` と `layoutAtom` を参照しているが、これらは `sub-circuit-ui` タスク（`docs-ai/done-tasks/sub-circuit-ui/index.md` に記載）で削除済み。タスクが対象としていた問題は、コード削除により解消されている。

#### 解決策

`pane-close-orphan.md` を `docs-ai/done-tasks/` に移動し、「対象コード削除により解消」とステータスを更新する。

---

### 5. circuit-container-srp.md の記述が一部陳腐化 ✅ 完了

**重要度: low（タスク管理上）**
**ステータス: 完了** — 責務リスト更新済み、SRP対応実施後 `docs-ai/done-tasks/circuit-container-srp.md` に移動済み

#### 問題点

`docs-ai/tasks/circuit-container-srp.md` は「レイアウトツリー管理（分割・閉じる・比率変更）」を責務の一つとして挙げているが、SplitView 削除後はレイアウトツリー管理のコードは存在しない。

現在の CircuitContainer が持つ責務は:
- タブ管理（追加・削除・選択）
- シミュレーション制御の接続
- セル選択の接続
- ペインごとの Atom 生成（ActivePaneContent）
- サブ回路の追加・削除・バリデーション

SRP 違反自体は依然として存在するが、記述内容のアップデートが必要。

#### 解決策

`circuit-container-srp.md` の責務リストからレイアウトツリー管理を削除し、サブ回路管理を追加する。
