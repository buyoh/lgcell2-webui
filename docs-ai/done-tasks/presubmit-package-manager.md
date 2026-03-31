# presubmit.sh のパッケージマネージャ不一致

**重要度: medium**
**元タスク: code-review-2.md #4**

## 問題点

`presubmit.sh` が `yarn lint-fix` / `yarn test` を使用しているが、プロジェクトは `npm` を使用している（`package-lock.json` が存在し、`yarn.lock` は存在しない）。

yarn がインストールされていない環境ではプリサブミットチェックが実行できない。

## 違反するルール / 設計原則

- 開発環境の一貫性

## 解決策

`yarn` → `npm run` に変更する：

```bash
npm run lint-fix
npm test
```

## 影響範囲

- `presubmit.sh` のみ
