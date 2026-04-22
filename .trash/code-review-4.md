# コードレビュー #4

レビュー実施日: 2026-04-23
対象: `src/web/`, `src/tests/web/`, 設定ファイル（`package.json`, `presubmit.sh`）

## 進捗

| # | 問題 | 重要度 | 状態 |
|---|------|--------|------|
| 1 | `CircuitContainer.tsx` に TypeScript コンパイルエラーが 3 件残っている | high | 未着手 |
| 2 | `PaneContainer.tsx` で React Rules of Hooks 違反 | high | 未着手 |
| 3 | サブ回路ポート配置機能の配線漏れ | medium | 未着手 |
| 4 | `viewportOffsetAtom` で `activePanelAtom` が undefined の時クラッシュ | medium | 未着手 |
| 5 | `circuitAtom`（派生）とサブポート注入ロジックがデッドコード化 | medium | 未着手 |
| 6 | `GridSubPorts` コンポーネントがどこからも使われていない | medium | 未着手 |
| 7 | `PaneContainer` で回路入力解決ロジックが props と project の両方から二重取得 | medium | 未着手 |
| 8 | `projectAtom` のポート再配置・循環参照ユーティリティがテスト以外で未使用 | low | 未着手 |
| 9 | `CircuitContainer` / `PaneContainer` の Feature-Fake テストが存在しない | low | 未着手 |
| 10 | `PanelState.cellSize` のデフォルト値がハードコード（`DEFAULT_CELL_SIZE` 未使用） | low | 未着手 |
| 11 | `CreateSubCircuitDialog` の到達不能バリデーション | low | 未着手 |

---

## 1. `CircuitContainer.tsx` に TypeScript コンパイルエラーが 3 件残っている

**重要度: high**

### 問題点

`npm run build` / `tsc` レベルで以下のコンパイルエラーが検出される:

1. [src/web/containers/CircuitContainer.tsx](src/web/containers/CircuitContainer.tsx#L166)
   ```ts
   setProject(addSubCircuit(project, name));
   ```
   `addSubCircuit` のシグネチャは `(project, name, inputCount, outputCount)` の 4 引数。
   `handleAddSubCircuit` も `(name: string) => void` 型で、`CreateSubCircuitDialog` の
   `onSubmit: (name, inputCount, outputCount) => void` と不整合。
   その結果、**ダイアログから「追加」を押してもサブ回路が TypeScript 的に生成できない**状態。

2. [src/web/containers/CircuitContainer.tsx](src/web/containers/CircuitContainer.tsx#L265) の `<Toolbar ...>` に
   必須 prop `isSubCircuit` が渡されていない。

3. [src/web/containers/CircuitContainer.tsx](src/web/containers/CircuitContainer.tsx#L310) の `<ExecutionPanel ...>` に
   必須 prop `isSubCircuit` が渡されていない。

### 違反するルール / 設計原則

- 型安全性（TypeScript の必須プロパティ検査）
- サブ回路機能の契約破壊（`sub-circuit-ports` タスクで追加された API 拡張にコンテナ側が未追従）

### 可能な解決策

**案A**: `CircuitContainer` を新 API に合わせる（推奨）
- `handleAddSubCircuit` を `(name: string, inputCount: number, outputCount: number) => void` に変更し、`addSubCircuit(project, name, inputCount, outputCount)` を呼ぶ
- `activeCircuitRefAtom` から `isSubCircuit = activeCircuitRef !== null && !activeCircuitRef.main` を派生させ、`Toolbar` と `ExecutionPanel` に渡す
- `useSimulation.start` は既に Main 回路のみシミュレートするが、UI 側で `isSubCircuit` の場合は操作自体を抑止する方が一貫する

**案B**: `Toolbar` / `ExecutionPanel` / `addSubCircuit` の署名を逆に緩める（非推奨）
- `isSubCircuit` を optional にすると、サブ回路編集中の機能分岐が曖昧になる

### 影響範囲

- `src/web/containers/CircuitContainer.tsx`
- 既存テスト `CreateSubCircuitDialog.spec.tsx` は `(name, 1, 1)` 形式で `onSubmit` を呼んでおりそのまま動く
- Feature 相当のテストが無いため実際の配線を検証する新規テストが必要

---

## 2. `PaneContainer.tsx` で React Rules of Hooks 違反

**重要度: high**

### 問題点

[src/web/containers/PaneContainer.tsx](src/web/containers/PaneContainer.tsx#L46-L54) にて、
早期 `return null;` が複数の Hook 呼び出しより前にある:

```tsx
const panelAtom = panelIndex >= 0 ? panelAtomsList[panelIndex] : null;
// ...
if (!panelAtom) {
  return null;            // ← ここで early return
}

const panel = useAtomValue(panelAtom);           // ← この後で Hook を呼んでいる
const paneAtoms = usePaneScopedAtoms(panelAtom);
const offsetAtom = paneAtoms.viewportOffsetAtom;
const [offset, setOffset] = useAtom(offsetAtom);

const paneCircuitInput = useMemo(/* ... */);
const circuit = useMemo(/* ... */);
```

`panelAtom` が null になる経路は実際には低頻度だが、一度でも `null` になるとレンダリング間で
Hook の呼び出し順序が変わり、React が **警告を出し、state が壊れる**。
Rules of Hooks はコンポーネントが全レンダリングで同数の Hook を同じ順序で呼ぶことを要求する。

### 違反するルール / 設計原則

- React Rules of Hooks（最上位で常に同数・同順で Hook を呼ぶ）
- ESLint の `react-hooks/rules-of-hooks` ルール相当

### 可能な解決策

**案A**（推奨）: early return を Hook の後に移動する
```tsx
const panel = useAtomValue(panelAtom ?? someFallbackAtom);
// ... 全 Hook を呼び切ってから
if (!panelAtom) return null;
```
ただし `panelAtom` 自体が Atom なので、fallback を用意しづらい。

**案B**（推奨・現実的）: `PaneContainer` の外で `activePanelAtom` の有無を判定し、
ここに到達する時点で必ず `panelAtom` が存在するようにする
- `CircuitContainer` 側で `activePanelId !== null` ガードを既にしているが、`panels` と
  `activePanelId` の間でレース条件が発生しうる。`activePanelAtom` を直接使って
  undefined を排除するパターンに変える

**案C**: `PaneInner` コンポーネントに分離し、親で `panelAtom` の null 判定、
子では panelAtom を必須 prop として受け取って hooks を呼ぶ

### 影響範囲

- `src/web/containers/PaneContainer.tsx`
- 新規テストとして「パネルが 0 件になったとき PaneContainer が破棄される」ケースを追加

---

## 3. サブ回路ポート配置機能の配線漏れ

**重要度: medium**

### 問題点

`place-input-port` / `place-output-port` モードが `EditorMode` と `Toolbar` に存在し、
`useGridInteraction` は `onPlaceInputPort?` / `onPlaceOutputPort?` を受け取って呼び出す。
しかし [src/web/containers/CircuitContainer.tsx](src/web/containers/CircuitContainer.tsx) は
`<PaneContainer>` に **これらのコールバックを渡していない**。

結果として、「入力ポート配置」「出力ポート配置」ボタンを押しても何も起こらない。

### 違反するルール / 設計原則

- `sub-circuit-ports` タスクで定義された仕様との乖離
- UI 機能と状態更新ロジックの契約違反

### 可能な解決策

- `CircuitContainer` に `handlePlaceInputPort`, `handlePlaceOutputPort` を実装
- ポート再配置の API (`relocateSubInput`, `relocateSubOutput`) 及びバリデーション
  (`validatePortRelocation`) は `projectAtom.ts` に既に実装されている
- `activeCircuitRef` が `SubCircuitRef` のときのみ呼び出す
- 新規 Feature-Fake テストを追加してポート配置の end-to-end 挙動を検証

### 影響範囲

- `src/web/containers/CircuitContainer.tsx`（新ハンドラ追加 + PaneContainer へ配線）
- テストの新規追加

---

## 4. `viewportOffsetAtom` で `activePanelAtom` が undefined の時クラッシュ

**重要度: medium**

### 問題点

[src/web/stores/viewportAtom.ts](src/web/stores/viewportAtom.ts#L20-L25):

```ts
export const viewportOffsetAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).viewportOffset;  // panelAtom は undefined でありうる
  },
```

`activePanelAtom` は `activePanelIdAtom` が null、または対応パネルが存在しないとき
`undefined` を返す仕様になっているが、`viewportOffsetAtom` は null チェックをしていない。

一方、同ファイルの `cellSizeAtom` は `if (!panelAtom) return 60;` とガードしており、
同一モジュール内で一貫していない。

### 違反するルール / 設計原則

- 堅牢性（外部状態に依存するアクセスの防御）
- 同一モジュール内の一貫性

### 可能な解決策

- `cellSizeAtom` と同じく `if (!panelAtom) return { x: 0, y: 0 };` でガード
- setter 側も `if (!panelAtom) return;` を追加

### 影響範囲

- `src/web/stores/viewportAtom.ts` のみ
- 既存テストはタブ 1 個ある前提のため無影響だが、新規テストとして「タブ 0 件時のアクセスで例外にならない」を追加推奨

---

## 5. `circuitAtom`（派生）とサブポート注入ロジックがデッドコード化

**重要度: medium**

### 問題点

[src/web/stores/circuitAtom.ts](src/web/stores/circuitAtom.ts#L79-L110) に定義された
`circuitAtom`（パース済み Circuit の派生 atom）は、**本番コードから参照されていない**。

- `grep circuitAtom` の結果、`src/web/` 配下で該当 atom を使っているのは自身のみ
- 描画は `PaneContainer` が `parseCircuit(paneCircuitInput)` を直接呼ぶ方式に変わっている
- その結果、`circuitAtom` 内部の「サブ回路編集時に `subPorts` を注入し、ポートセルを `cells`/`bounds` にマージする」ロジック（L83-L109）も**実行されていない**

また、テスト `circuitAtom.spec.ts` は atom を呼び出しているが、本番描画では経由しない。

### 違反するルール / 設計原則

- YAGNI / デッドコードの除去
- 「実装が複数経路に分散」し、どちらが真実か不明瞭（`parseCircuit` の直接呼び出し vs `circuitAtom`）

### 可能な解決策

**案A**: `circuitAtom` を削除し、`circuitAtom.spec.ts` の該当 describe も除去。
サブポート注入は `parseCircuit` 自身で、または `PaneContainer` 内で行うようにする。

**案B**: 現在 `PaneContainer` が自前で `parseCircuit` を呼び出している部分を、
`panel.circuitRef` に対応する `circuitAtom` 派生を使うように統一する。
その場合 `circuitAtom` はパネル単位に切り替える必要がある。

### 影響範囲

- **案A**: `src/web/stores/circuitAtom.ts`, `src/tests/web/circuitAtom.spec.ts`。
  ただし `GridSubPorts` の組込み（項目 6）と合わせて検討する必要がある。
- **案B**: `PaneContainer`, `circuitAtom`, 関連テストに広く影響する

---

## 6. `GridSubPorts` コンポーネントがどこからも使われていない

**重要度: medium**

### 問題点

[src/web/components/GridSubPorts.tsx](src/web/components/GridSubPorts.tsx) は
「サブ回路のポート端子マーカーを描画する」コンポーネントだが、
`grep` しても `GridSubPorts` を import しているファイルが無い。

`GridView.tsx` はサブポートを描画しておらず、`Circuit.subPorts` フィールドも
上記 #5 により常に undefined のまま。結果として **サブ回路編集画面で入出力ポートが視覚的に区別されない**。

### 違反するルール / 設計原則

- `sub-circuit-ports` タスクの仕様未完了（コンポーネントは作成されたが配線漏れ）
- YAGNI / 未使用コードの削除

### 可能な解決策

**案A**（推奨）: `GridView` で `circuit.subPorts` が存在するとき `<GridSubPorts>` を描画する。
同時に `PaneContainer` が `subPorts` を供給するよう `parseCircuit` のラッパーを作成（または
`resolveCircuitInput` + sub 情報を返す関数を導入）。

**案B**: 今は不要として `GridSubPorts.tsx` を削除し、今後の要求時に再作成。

### 影響範囲

- `src/web/components/GridView.tsx`
- `src/web/components/GridSubPorts.tsx`（削除 or 使用）
- `src/web/containers/PaneContainer.tsx`（subPorts の供給ロジック追加）

---

## 7. `PaneContainer` で回路入力解決ロジックが props と project の両方から二重取得

**重要度: medium**

### 問題点

[src/web/containers/PaneContainer.tsx](src/web/containers/PaneContainer.tsx) は:

- props 経由で `circuitInput: WasmCircuitInput`（= `circuitInputAtom`、アクティブパネル分）を受け取る
- 同時に `resolveCircuitInput(project, panel.circuitRef)` で **もう一度同じ** データを解決

PaneContainer は現状アクティブパネル専用で描画されるため両者は常に一致するが、
将来的に非アクティブペインを描画する場合、props の `circuitInput` は誤った値になる。
また、`useGridInteraction` 内部では props 側の `circuitInput` / `setCircuitInput` を使うため、
**描画に使う入力と編集対象の入力の源泉が異なり**、混乱を招く。

### 違反するルール / 設計原則

- DRY / Single Source of Truth
- 「ペインごとの状態」という PaneContainer の責務の抽象化が完了していない

### 可能な解決策

- `PaneContainer` から `circuitInput` / `setCircuitInput` props を廃止
- 代わりに `panel.circuitRef` から projectAtom を介して読み書きする setter を内部で構築
  （`circuitInputAtom` のペイン版を `usePaneScopedAtoms` で提供する）
- `useGridInteraction` に渡す `circuitInput` / `setCircuitInput` もこの局所 atom から取得

### 影響範囲

- `src/web/containers/PaneContainer.tsx`, `src/web/containers/CircuitContainer.tsx`
- `src/web/hooks/usePaneScopedAtoms.ts`
- 関連テスト

---

## 8. `projectAtom` のポート再配置・循環参照ユーティリティがテスト以外で未使用

**重要度: low**

### 問題点

`relocateSubInput`, `relocateSubOutput`, `validatePortRelocation`, `hasCircularDependency`
は `projectAtom.ts` に定義され、テストは存在するが、本番コードから呼び出されていない。
項目 #3（ポート配置の配線）や、サブ回路を他サブ回路内に配置する際の循環チェックに
本来使うべき API が未配線。

### 違反するルール / 設計原則

- コードとテストのみで存在する「孤立した API」
- `validateModulePlacement` で循環参照チェックが行われていない

### 可能な解決策

- `CircuitContainer.handlePlaceModule` で `hasCircularDependency(project, placementTarget, activeCircuitRef.id)` を呼び、循環ならエラーメッセージ
- 項目 #3 と同時に `relocateSubInput/Output` を配線

### 影響範囲

- `src/web/containers/CircuitContainer.tsx`
- `src/web/services/circuitOperations.ts`（`validateModulePlacement` に依存注入）

---

## 9. `CircuitContainer` / `PaneContainer` の Feature-Fake テストが存在しない

**重要度: low**

### 問題点

`src/tests/web/` にはコンポーネント単位のテスト（Unit-Fake）は豊富にあるが、
アプリケーション機能の統合テスト（Feature-Fake）が無い。

- `CircuitContainer.spec.tsx` / `PaneContainer.spec.tsx` が存在しない
- サブ回路の追加 → タブ open → ポート配置 → Main に戻ってモジュール配置、といった
  フローが壊れても Unit テストだけでは検知できない（実際、項目 #1 の型エラーは
  テストが Unit のみなので検知されていない）

### 違反するルール / 設計原則

- `copilot-instructions.md` の「Feature-Fake test: アプリケーションの機能を確認する」

### 可能な解決策

- `WasmSimulatorFactory` をスタブ化した Feature-Fake テストを追加
- サブ回路作成・削除・タブ切替・配置の end-to-end を検証

### 影響範囲

- `src/tests/web/` に新規テストファイル

---

## 10. `PanelState.cellSize` のデフォルト値がハードコード（`DEFAULT_CELL_SIZE` 未使用）

**重要度: low**

### 問題点

[src/web/stores/panelAtom.ts](src/web/stores/panelAtom.ts#L14) と
[src/web/stores/panelAtom.ts](src/web/stores/panelAtom.ts#L33) で `cellSize: 60` が直接書かれている。
一方、`gridGeometry.ts` には `export const DEFAULT_CELL_SIZE = 60;` が存在する。

同じマジックナンバーが 3 箇所（`gridGeometry.ts`, `panelAtom.ts`×2, `viewportAtom.ts` の fallback）で重複。

### 違反するルール / 設計原則

- DRY 原則
- 定数の一元管理

### 可能な解決策

- `panelAtom.ts` と `viewportAtom.ts` で `DEFAULT_CELL_SIZE` を import して使用

### 影響範囲

- `src/web/stores/panelAtom.ts`, `src/web/stores/viewportAtom.ts`

---

## 11. `CreateSubCircuitDialog` の到達不能バリデーション

**重要度: low**

### 問題点

[src/web/components/CreateSubCircuitDialog.tsx](src/web/components/CreateSubCircuitDialog.tsx) の `handleSubmit`:

```ts
if (inputCount < 0 || outputCount < 0) {
  setError('ポート数は0以上にしてください');
  return;
}
```

`inputCount` / `outputCount` は `onChange` 側で `Math.max(0, Math.min(16, ...))` でクランプ
済みのため、このブランチは到達しない。

### 違反するルール / 設計原則

- デッドブランチ（到達不能コード）

### 可能な解決策

- このバリデーションブロックを削除するか、クランプ処理を削除してバリデーション側で弾く形に統一

### 影響範囲

- `src/web/components/CreateSubCircuitDialog.tsx` のみ
