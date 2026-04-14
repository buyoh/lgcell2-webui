# tasks

## 作業中のタスク一覧

- [グリッドマウス操作の統合](unify-grid-interaction/index.md) — useCellSelection・useGridDrag・useRectangleSelection を状態遷移マシンで統合し、ドラッグ終了時の誤発火バグを修正
- [サブ回路 UI](sub-circuit-ui/index.md) — 複数回路編集をサブ回路エディタに置き換え（左サイドバー・タブ・作成ダイアログ）
- [複数回路の編集・表示](multi-circuit/index.md) — タブ・画面分割による複数回路の管理とマルチ回路シミュレーション
- [サブ回路配置モード](sub-circuit-placement/index.md) — サブ回路をモジュールとしてグリッドに配置する機能
- [テスト失敗修正: crypto.randomUUID](fix-crypto-randomuuid-in-tests.md) — jsdom 環境で crypto.randomUUID が未定義のため 7 テストスイートが失敗
