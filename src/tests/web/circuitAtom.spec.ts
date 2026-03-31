import { createStore } from 'jotai';
import { cellSizeAtom, circuitAtom, circuitInputAtom } from '../../web/stores/circuitAtom';
import { panelsAtom, activePanelIdAtom } from '../../web/stores/panelAtom';
import defaultCircuitJson from '../../web/resources/default-circuit.json';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';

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
      const panels = store.get(panelsAtom);
      const activeId = store.get(activePanelIdAtom);
      const activePanel = panels.find(p => p.id === activeId)!;
      expect(activePanel.circuitInput).toEqual(newInput);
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
      expect(circuit.wires[0]).toMatchObject({ src: { x: 5, y: 5 }, dst: { x: 6, y: 5 } });
    });
  });

  describe('cellSizeAtom', () => {
    it('初期値は 60', () => {
      const store = createStore();
      expect(store.get(cellSizeAtom)).toBe(60);
    });

    it('set で値が更新される', () => {
      const store = createStore();
      store.set(cellSizeAtom, 120);
      expect(store.get(cellSizeAtom)).toBe(120);
    });

    it('アクティブパネルの cellSize が更新される', () => {
      const store = createStore();
      store.set(cellSizeAtom, 120);
      const panels = store.get(panelsAtom);
      const activeId = store.get(activePanelIdAtom);
      const activePanel = panels.find(p => p.id === activeId)!;
      expect(activePanel.cellSize).toBe(120);
    });

    it('範囲内の各種サイズを設定できる', () => {
      const store = createStore();
      for (const size of [16, 60, 128, 256]) {
        store.set(cellSizeAtom, size);
        expect(store.get(cellSizeAtom)).toBe(size);
      }
    });
  });
});
