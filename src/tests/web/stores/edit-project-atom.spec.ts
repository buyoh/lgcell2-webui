import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import { editProjectAtom } from '../../../web/stores/edit-project-atom';
import { projectAtom } from '../../../web/stores/projectAtom';
import { simulationStatusAtom } from '../../../web/stores/simulation-atom';
import type { SimulationStatus } from '../../../web/types/circuit';
import { EDIT_LOCK_MESSAGES } from '../../../web/services/edit-lock-messages';

/** editProjectAtom のガード（入口の拒否が漏れた場合の最後の砦。UI からは入口の拒否が先に止める） */
describe('editProjectAtom', () => {
  const project: CircuitJson = {
    wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
    modules: [{ name: 'inv0', def: 'inv', in: [[1, 0]], out: [[2, 0]] }],
    defs: { inv: { wires: [], in: [[0, 0]], out: [[1, 0]] } },
    consoles: [{ name: 'panel', viewport: [16, 9], components: [] }],
  };

  function storeWith(
    status: SimulationStatus,
    initial: CircuitJson = project
  ): ReturnType<typeof createStore> {
    const store = createStore();
    store.set(projectAtom, initial);
    store.set(simulationStatusAtom, status);
    return store;
  }

  const retitled = (p: CircuitJson): CircuitJson => ({
    ...p,
    consoles: [{ ...p.consoles![0], title: '入力' }],
  });

  it('一時停止中、wires を変える書き込みは理由を返し、projectAtom を変えない', () => {
    const store = storeWith('paused');
    const reason = store.set(editProjectAtom, (p) => ({ ...p, wires: [] }));
    expect(reason).toBe(EDIT_LOCK_MESSAGES.simulation);
    expect(store.get(projectAtom)).toBe(project);
  });

  it('一時停止中、consoles だけを変える書き込みは null を返して書く', () => {
    const store = storeWith('paused');
    expect(store.set(editProjectAtom, retitled)).toBeNull();
    expect(store.get(projectAtom).consoles![0].title).toBe('入力');
  });

  it('一時停止中、consoles と modules を同時に変える書き込みは拒否する', () => {
    const store = storeWith('paused');
    const reason = store.set(editProjectAtom, (p) => ({
      ...retitled(p),
      modules: [],
    }));
    expect(reason).toBe(EDIT_LOCK_MESSAGES.simulation);
    expect(store.get(projectAtom)).toBe(project);
  });

  it('停止中はどの書き込みも通る。同じ参照を返す更新は一時停止中も null', () => {
    const stopped = storeWith('stopped');
    expect(
      stopped.set(editProjectAtom, (p) => ({ ...p, wires: [], modules: [] }))
    ).toBeNull();
    expect(stopped.get(projectAtom)).toMatchObject({ wires: [], modules: [] });

    for (const status of ['running', 'paused'] as const) {
      const store = storeWith(status);
      expect(store.set(editProjectAtom, (p) => p)).toBeNull();
      expect(store.set(editProjectAtom, project)).toBeNull();
      expect(store.get(projectAtom)).toBe(project);
    }
  });

  it('キーを足す・消す変更も、シミュレータの入力の変更として拒否する', () => {
    const withoutModules: CircuitJson = { wires: [] };
    const adding = storeWith('paused', withoutModules);
    expect(adding.set(editProjectAtom, { wires: [], modules: [] })).toBe(
      EDIT_LOCK_MESSAGES.simulation
    );
    expect(adding.get(projectAtom)).toBe(withoutModules);

    const removing = storeWith('paused');
    const reason = removing.set(editProjectAtom, (p) => {
      const next = { ...p };
      delete next.defs;
      return next;
    });
    expect(reason).toBe(EDIT_LOCK_MESSAGES.simulation);
    expect(removing.get(projectAtom)).toBe(project);
  });
});
