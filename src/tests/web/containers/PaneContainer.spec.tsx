import React from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { PaneContainer } from '../../../web/containers/PaneContainer';
import {
  panelsAtom,
  activePanelIdAtom,
  createDefaultPanel,
} from '../../../web/stores/panelAtom';
import { projectAtom } from '../../../web/stores/projectAtom';
import type { CircuitJson } from 'lgcell2-core';
import type { PanelState, Pos } from '../../../web/types/circuit';
import { DEFAULT_CELL_SIZE } from '../../../web/utils/gridGeometry';
import { fireGridPointer, gridHit } from '../fixtures/grid-pointer';

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver =
  StubResizeObserver as unknown as typeof ResizeObserver;

function createWrapper(
  store: ReturnType<typeof createStore>
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

const noop = (): void => {};
const emptyStates = (): Map<string, boolean> => new Map();

function renderPane(
  store: ReturnType<typeof createStore>,
  activePanelId: string
): ReturnType<typeof render> {
  return render(
    <PaneContainer
      activePanelId={activePanelId}
      getCellStates={emptyStates}
      mode="view"
      onContextMenu={noop}
      onClearSelection={noop}
    />,
    { wrapper: createWrapper(store) }
  );
}

/** サブ回路 Sub1（入力 (0,0)・出力 (2,0)）のパネル 'sub' をアクティブにした store */
function setupSubStore(): ReturnType<typeof createStore> {
  const store = createStore();
  store.set(projectAtom, {
    wires: [],
    defs: { Sub1: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
  });
  const subPanel: PanelState = {
    ...createDefaultPanel(() => 'sub'),
    circuitRef: { main: false, id: 'Sub1' },
  };
  store.set(panelsAtom, [subPanel]);
  store.set(activePanelIdAtom, 'sub');
  return store;
}

describe('PaneContainer', () => {
  it('activePanelId に対応するパネルが無い場合は何も描画しない', () => {
    const store = createStore();
    store.set(panelsAtom, []);
    const { container } = renderPane(store, 'missing');
    expect(container.innerHTML).toBe('');
  });

  // Rules of Hooks 違反の回帰テスト: 描画中にパネルが消えても Hook 数の不一致で落ちない
  it('描画中に該当パネルが 0 件になってもエラーにならず破棄される', () => {
    const store = createStore();
    const panel = createDefaultPanel(() => 'p1');
    store.set(panelsAtom, [panel]);
    store.set(activePanelIdAtom, 'p1');

    const { container } = renderPane(store, 'p1');
    expect(container.querySelector('svg')).not.toBeNull();

    act(() => {
      store.set(panelsAtom, []);
    });
    expect(container.innerHTML).toBe('');

    // 再度パネルが現れても描画できる
    act(() => {
      store.set(panelsAtom, [panel]);
    });
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('サブ回路パネルではポート端子マーカーが描画される', () => {
    const { container } = renderPane(setupSubStore(), 'sub');
    expect(container.querySelectorAll('[data-sub-port="input"]')).toHaveLength(
      1
    );
  });

  describe('ポート配置モードのセルクリック', () => {
    /** グリッド座標 (gx, gy) のマスをクリックする（当たり判定の rect に、そのマスを指す座標で送る） */
    function clickCell(container: HTMLElement, gx: number, gy: number): void {
      fireGridPointer('click', container, gx, gy);
    }

    function renderWithMode(
      store: ReturnType<typeof createStore>,
      mode: 'place-input-port' | 'place-output-port',
      onIn: (pos: Pos) => void,
      onOut: (pos: Pos) => void
    ): React.ReactElement {
      return (
        <PaneContainer
          activePanelId="sub"
          getCellStates={emptyStates}
          mode={mode}
          onPlaceInputPort={onIn}
          onPlaceOutputPort={onOut}
          onContextMenu={noop}
          onClearSelection={noop}
        />
      );
    }

    it('place-input-port / place-output-port でクリック位置がコールバックに渡される', () => {
      const store = setupSubStore();
      const inCalls: Pos[] = [];
      const outCalls: Pos[] = [];
      const onIn = (p: Pos): void => {
        inCalls.push(p);
      };
      const onOut = (p: Pos): void => {
        outCalls.push(p);
      };
      const { container, rerender } = render(
        renderWithMode(store, 'place-input-port', onIn, onOut),
        { wrapper: createWrapper(store) }
      );
      clickCell(container, 2, 0);
      expect(inCalls).toEqual([{ x: 2, y: 0 }]);

      rerender(renderWithMode(store, 'place-output-port', onIn, onOut));
      clickCell(container, 0, 0);
      expect(outCalls).toEqual([{ x: 0, y: 0 }]);
    });

    // 回帰テスト: useGridInteraction の deps 漏れで古いコールバックが呼ばれていた
    it('コールバックが差し替えられたら新しいコールバックが呼ばれる', () => {
      const store = setupSubStore();
      const calls: string[] = [];
      const { container, rerender } = render(
        renderWithMode(
          store,
          'place-input-port',
          () => calls.push('old'),
          noop
        ),
        { wrapper: createWrapper(store) }
      );
      rerender(
        renderWithMode(store, 'place-input-port', () => calls.push('new'), noop)
      );
      clickCell(container, 0, 0);
      expect(calls).toEqual(['new']);
    });
  });

  it('offset が 0 でないとき、右クリックのセルは offset を含めて画面の座標から求める', () => {
    const store = createStore();
    const pitch = DEFAULT_CELL_SIZE;
    store.set(panelsAtom, [
      {
        ...createDefaultPanel(() => 'p1'),
        viewportOffset: { x: 3 * pitch, y: 2 * pitch },
      },
    ]);
    store.set(activePanelIdAtom, 'p1');
    const cells: (Pos | null)[] = [];
    const { container } = render(
      <PaneContainer
        activePanelId="p1"
        getCellStates={emptyStates}
        mode="view"
        onContextMenu={(_, cell) => cells.push(cell)}
        onClearSelection={noop}
      />,
      { wrapper: createWrapper(store) }
    );

    // data-cell の無い要素（<svg>）に送る。jsdom の <svg> の矩形は左上が (0, 0)
    fireEvent.contextMenu(container.querySelector('svg')!, {
      clientX: pitch + pitch / 2,
      clientY: pitch / 2,
    });

    expect(cells).toEqual([{ x: 4, y: 2 }]);
  });

  describe('地のクリック（表示範囲を覆う当たり判定）', () => {
    /** Main のパネル（offset 付き）を place-part で描き、置いたマスを集める */
    function renderPlacePart(
      offset: Pos = { x: 0, y: 0 },
      project: CircuitJson = { wires: [] }
    ): { container: HTMLElement; placed: Pos[] } {
      const store = createStore();
      store.set(projectAtom, project);
      store.set(panelsAtom, [
        { ...createDefaultPanel(() => 'p1'), viewportOffset: offset },
      ]);
      store.set(activePanelIdAtom, 'p1');
      const placed: Pos[] = [];
      const { container } = render(
        <PaneContainer
          activePanelId="p1"
          getCellStates={emptyStates}
          mode="place-part"
          onPlacePart={(p) => placed.push(p)}
          onContextMenu={noop}
          onClearSelection={noop}
        />,
        { wrapper: createWrapper(store) }
      );
      return { container, placed };
    }

    it('offset が 0 でないとき、地のクリックは offset を含めたマスに届く', () => {
      const pitch = DEFAULT_CELL_SIZE;
      const { container, placed } = renderPlacePart({
        x: 3 * pitch,
        y: 2 * pitch,
      });
      // jsdom の <svg> の矩形は左上が (0, 0)。画面の (1.5, 0.5) マスの位置
      fireEvent.click(gridHit(container), {
        clientX: pitch + pitch / 2,
        clientY: pitch / 2,
      });
      expect(placed).toEqual([{ x: 4, y: 2 }]);
    });

    it('マスで押して別のマスで離した click は、背景のクリックとして扱い、置かない', () => {
      const { container, placed } = renderPlacePart();
      fireGridPointer('mouseDown', container, 1, 0, { button: 0 });
      fireGridPointer('mouseUp', container, 3, 0, { button: 0 });
      fireGridPointer('click', container, 3, 0);
      expect(placed).toEqual([]);

      // 同じマスで押して離せば置く
      fireGridPointer('mouseDown', container, 3, 0, { button: 0 });
      fireGridPointer('click', container, 3, 0);
      expect(placed).toEqual([{ x: 3, y: 0 }]);
    });

    it('ワイヤのモードでマスをまたいでドラッグした click は、ワイヤを足さず、選んだ 1 つ目を解除する', () => {
      const store = createStore();
      const project: CircuitJson = {
        wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      };
      store.set(projectAtom, project);
      store.set(panelsAtom, [createDefaultPanel(() => 'p1')]);
      store.set(activePanelIdAtom, 'p1');
      const { container } = render(
        <PaneContainer
          activePanelId="p1"
          getCellStates={emptyStates}
          mode="positive"
          onContextMenu={noop}
          onClearSelection={noop}
        />,
        { wrapper: createWrapper(store) }
      );
      const selected = () =>
        Array.from(container.querySelectorAll('[data-selected-pos]')).map(
          (el) => el.getAttribute('data-selected-pos')
        );

      // 1 つ目を選ぶ
      fireGridPointer('mouseDown', container, 1, 0, { button: 0 });
      fireGridPointer('click', container, 1, 0);
      expect(selected()).toEqual(['1,0']);

      // (2, 0) で押して (3, 0) で離す
      fireGridPointer('mouseDown', container, 2, 0, { button: 0 });
      fireGridPointer('mouseUp', container, 3, 0, { button: 0 });
      fireGridPointer('click', container, 3, 0);

      expect(store.get(projectAtom)).toBe(project);
      expect(selected()).toEqual([]);
    });

    it('目印の説明を持つマスの当たり判定（data-cell）のクリックで、そのマスの座標が渡る', () => {
      const { container, placed } = renderPlacePart(
        { x: 0, y: 0 },
        {
          wires: [{ s: [0, 0], d: [2, 0], k: 'p' }],
          components: [{ type: 'clock', target: [2, 0], interval: '1' }],
        }
      );
      const marker = container.querySelector('[data-cell="2,0"]');
      expect(marker).not.toBeNull();
      fireEvent.click(marker!);
      expect(placed).toEqual([{ x: 2, y: 0 }]);
    });
  });
});
