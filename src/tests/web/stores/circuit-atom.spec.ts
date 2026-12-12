import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { circuitAtom, circuitInputAtom } from '../../../web/stores/circuitAtom';
import {
  panelsAtom,
  activePanelIdAtom,
  createDefaultPanel,
} from '../../../web/stores/panelAtom';
import { projectAtom } from '../../../web/stores/projectAtom';
import defaultCircuitJson from '../../../web/resources/default-circuit.json';
import type { WasmCircuitInput } from '../../../web/libs/lgcell2-core/lgcell2_core';

describe('circuitAtom', () => {
  describe('circuitInputAtom', () => {
    it('初期値は defaultCircuitJson', () => {
      const store = createStore();
      expect(store.get(circuitInputAtom)).toEqual(defaultCircuitJson);
    });

    it('set で値が更新される', () => {
      const store = createStore();
      const newInput: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      store.set(circuitInputAtom, newInput);
      expect(store.get(circuitInputAtom)).toEqual(newInput);
    });

    it('アクティブパネルの circuitInput が更新される', () => {
      const store = createStore();
      const newInput: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      store.set(circuitInputAtom, newInput);
      expect(store.get(circuitInputAtom)).toEqual(newInput);
    });
  });

  describe('circuitAtom', () => {
    it('初期値は defaultCircuitJson をパースした結果である', () => {
      const store = createStore();
      const circuit = store.get(circuitAtom);
      expect(circuit).toHaveProperty('cells');
      expect(circuit).toHaveProperty('wires');
      expect(circuit).toHaveProperty('bounds');
    });

    it('circuitInputAtom が更新されると circuitAtom も更新される', () => {
      const store = createStore();
      const newInput: WasmCircuitInput = {
        wires: [{ src: [5, 5], dst: [6, 5], kind: 'negative' }],
      };
      store.set(circuitInputAtom, newInput);
      const circuit = store.get(circuitAtom);
      expect(circuit.cells).toHaveLength(2);
      expect(circuit.wires[0]).toMatchObject({
        src: { x: 5, y: 5 },
        dst: { x: 6, y: 5 },
      });
    });
  });

  describe('サブ回路がアクティブな場合', () => {
    it('circuitAtom にポート端子情報が付与される', () => {
      const store = createStore();
      store.set(projectAtom, {
        wires: [],
        sub_circuits: new Map([
          ['Sub1', { wires: [], sub_input: [[0, 0]], sub_output: [[2, 0]] }],
        ]),
      });
      const subPanel = {
        ...createDefaultPanel(() => 'sub'),
        circuitRef: { main: false as const, id: 'Sub1' },
      };
      store.set(panelsAtom, [subPanel]);
      store.set(activePanelIdAtom, 'sub');

      const circuit = store.get(circuitAtom);
      expect(circuit.subPorts).toEqual({
        inputPorts: [{ x: 0, y: 0 }],
        outputPorts: [{ x: 2, y: 0 }],
      });
      expect(circuit.cells).toHaveLength(2);
    });
  });
});
