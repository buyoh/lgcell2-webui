import type { CircuitJson, ComponentJson } from 'lgcell2-core';
import { posKey } from '../utils/gridGeometry';

/** 入力コンポーネント（値を外から決める）の type */
const INPUT_COMPONENT_TYPES: ReadonlySet<ComponentJson['type']> = new Set([
  'generator',
  'toggle_btn',
  'pulse_btn',
  'push_btn',
]);

/** 入力コンポーネント（generator・ボタン）の target のキー（posKey）の集合 */
export function inputTargetKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (INPUT_COMPONENT_TYPES.has(c.type)) {
      keys.add(posKey(c.target[0], c.target[1]));
    }
  }
  return keys;
}

/** ルートのセルを指すコンポーネント（generator・tester・UI パーツ）の target のキーの集合。instance 付きの tester は除く */
export function componentTargetKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (c.type === 'tester' && c.instance) continue;
    keys.add(posKey(c.target[0], c.target[1]));
  }
  return keys;
}
