import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Provider } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import { createProjectStore } from '../stores/project-store';
import { editLockedAtom } from '../stores/simulation-atom';
import { loadKeymapPreference } from '../hooks/use-keymap-preference';
import {
  ProjectSessionContext,
  type OpenProject,
} from '../hooks/ProjectSessionContext';
import type { PreferenceStorage } from '../services/preference-storage';

export interface ProjectSessionProps {
  initialProject: CircuitJson;
  preferenceStorage: PreferenceStorage;
  children: React.ReactNode;
}

/** いまの store と、木を作り直すための世代 */
interface SessionState {
  generation: number;
  store: ReturnType<typeof createProjectStore>;
}

/**
 * ProjectSession — プロジェクト 1 つ分の jotai store を持ち、差し替え（openProject）で store を作り直す。
 * 子の木は generation を key にして作り直し、局所状態も初期化する。
 * 編集状態を atom ごとにリセットしない（列挙の漏れが起きる）。持ち越すものは createProjectStore の CARRY_OVER だけ
 */
export function ProjectSession({
  initialProject,
  preferenceStorage,
  children,
}: ProjectSessionProps): React.ReactNode {
  // 保存済みの設定は最初の描画の前に読み込む
  const [session, setSession] = useState<SessionState>(() => {
    const store = createProjectStore({
      project: initialProject,
      source: { kind: 'new' },
    });
    loadKeymapPreference(store, preferenceStorage);
    return { generation: 0, store };
  });

  // openProject の本体から現在の store を読むための ref。setState の更新関数の中で store を作らない
  // （StrictMode で 2 回呼ばれる）ため、openProject は ref を読んで新しい store を作ってから setState する
  const currentRef = useRef(session);
  useLayoutEffect(() => {
    currentRef.current = session;
  }, [session]);

  // 世代ごとに作る。子の木は世代ごとに作り直されるので、子が持つ openProject は自分の世代のもの
  const generation = session.generation;
  const openProject = useMemo<OpenProject>(
    () => (project, source, options) => {
      const current = currentRef.current;
      // バグ修正: 差し替え前の木（作り直されて捨てられたコンテナ）が非同期の読み込みの後で呼ぶと、新しい世代の
      // プロジェクトを確認なしに差し替えていた。呼び出し元の世代が現在の世代でなければ拒否する
      if (current.generation !== generation) return false;
      if (current.store.get(editLockedAtom)) return false;
      const next: SessionState = {
        generation: current.generation + 1,
        store: createProjectStore({
          project,
          source,
          savedProject: options?.savedProject,
          notice: options?.notice,
          previous: current.store,
        }),
      };
      currentRef.current = next;
      setSession(next);
      return true;
    },
    [generation]
  );

  return (
    <ProjectSessionContext.Provider value={openProject}>
      <Provider key={session.generation} store={session.store}>
        {children}
      </Provider>
    </ProjectSessionContext.Provider>
  );
}
