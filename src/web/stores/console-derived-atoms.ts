import { atom } from 'jotai';
import type { Circuit } from '../types/circuit';
import { MAIN_CIRCUIT_REF } from '../types/circuit';
import type { ConsoleTarget } from '../types/console';
import { parseCircuit } from '../services/circuitParser';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { listTargets, type TargetRole } from '../utils/console-targets';
import { projectAtom } from './projectAtom';

/**
 * コンソールボタン・ライトの参照先の候補。project が変わるたびに 1 回だけ列挙する
 * （ConsoleContainer と Inspector で共有する）
 */
export const consoleTargetsAtom = atom<Record<TargetRole, ConsoleTarget[]>>(
  (get) => {
    const project = get(projectAtom);
    return {
      button: listTargets(project, 'button'),
      light: listTargets(project, 'light'),
    };
  }
);

/** ルート回路（Main）のパース済みデータ。コンソールのウィンドウの描画と、新しいウィンドウの既定の領域に使う */
export const rootCircuitAtom = atom<Circuit>((get) =>
  parseCircuit(resolveCircuitInput(get(projectAtom), MAIN_CIRCUIT_REF))
);
