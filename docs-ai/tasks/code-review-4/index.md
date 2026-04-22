# コードレビュー #4 — インデックス

レビュー実施日: 2026-04-23
対象: `src/web/`, `src/tests/web/`, 設定ファイル

## 指摘一覧

| # | タスク | 重要度 | 状態 |
|---|--------|--------|------|
| 1 | [CircuitContainer の TypeScript コンパイルエラー](../../done-tasks/code-review-4/fix-circuit-container-compile-errors.md) | high | 完了 |
| 2 | [PaneContainer の Rules of Hooks 違反](fix-pane-container-hooks-violation.md) | high | 未着手 |
| 3 | [サブ回路ポート配置機能の配線漏れ](wire-sub-circuit-port-placement.md) | medium | 未着手 |
| 4 | [viewportOffsetAtom の undefined クラッシュ](fix-viewport-offset-null-guard.md) | medium | 未着手 |
| 5 | [circuitAtom / GridSubPorts のデッドコード整理](cleanup-dead-circuit-atom-subports.md) | medium | 未着手 |
| 6 | [PaneContainer の回路入力二重取得](fix-pane-container-dual-circuit-input.md) | medium | 未着手 |
| 7 | [Feature-Fake テストの欠如](add-container-feature-tests.md) | low | 未着手 |
| 8 | [cellSize デフォルト値のマジックナンバー重複](fix-cellsize-magic-number.md) | low | 未着手 |
| 9 | [CreateSubCircuitDialog の到達不能バリデーション](fix-dialog-unreachable-validation.md) | low | 未着手 |

※ 元 #5(circuitAtom デッドコード) と #6(GridSubPorts 未使用) は密接に関連するため統合。
※ 元 #3(ポート配線漏れ) と #8(relocate/循環参照 API 未使用) は同じ修正で解消されるため統合。
