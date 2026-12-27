import { createContext, useContext } from 'react';
import type { CircuitJson } from 'lgcell2-core';
import type { ProjectSource } from '../stores/project-file-atom';

/**
 * プロジェクトを差し替える。シミュレーション中（editLockedAtom）なら何もせず false を返す
 * （UI で無効にしているが、非同期の読み込みの間に開始された場合の最後の砦）。
 * 呼び出し元の木の世代がすでに差し替えられていても false を返す（古い木からの遅れた呼び出しを拒否する）。
 * true を返したら、呼び出し元のコンポーネントも作り直される
 */
export type OpenProject = (
  project: CircuitJson,
  source: ProjectSource
) => boolean;

/** ProjectSession が提供する差し替えの関数。ProjectSession の外では null */
export const ProjectSessionContext = createContext<OpenProject | null>(null);

/** プロジェクトを差し替える関数。ProjectSession の外で呼ぶと例外 */
export function useOpenProject(): OpenProject {
  const openProject = useContext(ProjectSessionContext);
  if (!openProject) {
    throw new Error('useOpenProject は ProjectSession の中で使う');
  }
  return openProject;
}
