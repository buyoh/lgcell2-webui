---
description: 設計・計画を行い、その内容を `docs-ai/task/` 配下のタスクドキュメントとして記述する
agent: agent
---

- 対象のタスクについて設計・計画を行い、`docs-ai/task/` にドキュメントとして記述する
- ドキュメントの書き方・構成・命名規則は `.github/skills/update-new-task-document/SKILL.md` を参照
- 規模が大きい場合は `docs-ai/task/<task-name>/` のようにサブディレクトリを作成し、複数のドキュメントに分割する
- `docs-ai/task/README.md` のインデックスにも新しいタスクへのリンクと概要を追加する
- この時点ではソースコードの実装は行わない（設計・計画のみ）
- 完了後、作成・更新したドキュメントをコミットする
