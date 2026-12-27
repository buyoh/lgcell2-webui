import { atom } from 'jotai';
import type { SimulationStatus } from '../types/circuit';

/**
 * シミュレーションの状態。書くのは useSimulation だけ。
 * 編集の可否（editLockedAtom）を、プロジェクトを書くフック・atom から読めるように store に置く
 */
export const simulationStatusAtom = atom<SimulationStatus>('stopped');

/**
 * 回路の編集を止めているか（実行中・一時停止中）。シミュレータは開始時点の回路を持つので、
 * 動かしている間に編集すると表示と食い違う。stop で止めると編集できる
 */
export const editLockedAtom = atom(
  (get) => get(simulationStatusAtom) !== 'stopped'
);

/** シミュレーション中の編集を拒否した理由 */
export const SIMULATION_LOCK_REASON =
  'シミュレーション中は編集できません（stop で停止すると編集できます）';

/** シミュレーション中にプロジェクトを開く・新規作成する操作を拒否した理由（SIMULATION_LOCK_REASON に揃える） */
export const SIMULATION_OPEN_LOCK_REASON =
  'シミュレーション中は開けません（stop で停止すると開けます）';
