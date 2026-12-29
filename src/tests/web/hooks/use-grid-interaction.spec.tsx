import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import type { EditorMode, Circuit } from '../../../web/types/circuit';
import { useGridInteraction } from '../../../web/hooks/useGridInteraction';
import type { UseGridInteractionParams } from '../../../web/hooks/useGridInteraction';

const baseCircuit: CircuitJson = {
  wires: [
    { s: [0, 0], d: [1, 0], k: 'p' },
    { s: [1, 0], d: [2, 0], k: 'n' },
  ],
};

const parsedCircuit: Circuit = {
  bounds: { minX: 0, minY: 0, maxX: 2, maxY: 0 },
  cells: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ],
  wires: [
    { src: { x: 0, y: 0 }, dst: { x: 1, y: 0 }, kind: 'p' },
    { src: { x: 1, y: 0 }, dst: { x: 2, y: 0 }, kind: 'n' },
  ],
  modules: [],
  parts: [],
  markers: [],
};

function setup(
  mode: EditorMode,
  overrides?: Partial<UseGridInteractionParams>
) {
  const store = createStore();
  const setCircuitInput = vi.fn();
  const setOffset = vi.fn();

  const params: UseGridInteractionParams = {
    mode,
    circuitInput: baseCircuit,
    setCircuitInput,
    circuit: parsedCircuit,
    svgRef: { current: null },
    cellSize: 60,
    offset: { x: 0, y: 0 },
    setOffset,
    ...overrides,
  };

  const { result } = renderHook(
    (props: UseGridInteractionParams) => useGridInteraction(props),
    {
      wrapper: ({ children }: React.PropsWithChildren) => (
        <Provider store={store}>{children}</Provider>
      ),
      initialProps: params,
    }
  );

  const clickCell = (x: number, y: number): void => {
    act(() => {
      result.current.handleCellClick({ x, y });
    });
  };
  /** 背景のクリック（マスの当たり判定の外で <svg> に届いた click） */
  const clickBackground = (): void => {
    act(() => {
      result.current.handleBackgroundClick();
    });
  };
  const containerMouseDown = (
    init: { button?: number; shiftKey?: boolean } = {}
  ): void => {
    act(() => {
      result.current.containerHandlers.onMouseDown({
        button: 0,
        shiftKey: true,
        clientX: 100,
        clientY: 120,
        preventDefault: vi.fn(),
        ...init,
      } as unknown as React.MouseEvent<HTMLElement>);
    });
  };

  return {
    result,
    setCircuitInput,
    setOffset,
    clickCell,
    clickBackground,
    containerMouseDown,
  };
}

function windowMouse(type: 'mousemove' | 'mouseup', clientX = 0, clientY = 0) {
  act(() => {
    window.dispatchEvent(new MouseEvent(type, { clientX, clientY }));
  });
}

describe('useGridInteraction', () => {
  describe('セル選択（edit モード）', () => {
    it('view モードのクリックでそのマスを選択し、もう一度クリックすると解除する（回路は変えない）', () => {
      const { result, setCircuitInput, clickCell } = setup('view');
      clickCell(0, 0);
      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);
      clickCell(0, 0);
      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).not.toHaveBeenCalled();
    });

    it('view モードで別のマスをクリックすると、そのマスだけの選択に置き換える（セルのないマスも選べる）', () => {
      const { result, clickCell } = setup('view');
      clickCell(0, 0);
      clickCell(5, 5);
      expect(result.current.selectedCells).toEqual([{ x: 5, y: 5 }]);
    });

    it('view モードの背景のクリックは選択を変えない', () => {
      const { result, clickCell, clickBackground } = setup('view');
      clickCell(0, 0);
      clickBackground();
      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);
    });

    it('1つ目のセルが選択される', () => {
      const { result, clickCell } = setup('positive');
      clickCell(0, 0);
      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);
      expect(result.current.interactionState.kind).toBe('cell-selected');
    });

    it('背景をクリックすると、選んだ 1 つ目のセルが解除される', () => {
      const { result, clickCell, clickBackground } = setup('positive');
      clickCell(0, 0);
      clickBackground();
      expect(result.current.selectedCells).toEqual([]);
    });

    it('同じセルを再度クリックすると選択が解除される', () => {
      const { result, clickCell } = setup('positive');
      clickCell(0, 0);
      clickCell(0, 0);
      expect(result.current.selectedCells).toEqual([]);
    });

    it.each([
      ['positive', 'p'],
      ['negative', 'n'],
    ] as const)(
      '2つ目のセル選択で %s Wire（k = %s）が追加される',
      (mode, k) => {
        const { result, setCircuitInput, clickCell } = setup(mode);
        clickCell(5, 5);
        clickCell(6, 5);
        expect(result.current.selectedCells).toEqual([]);
        expect(setCircuitInput).toHaveBeenCalledTimes(1);
        const called = setCircuitInput.mock.calls[0][0] as CircuitJson;
        expect(called.wires).toContainEqual({ s: [5, 5], d: [6, 5], k });
      }
    );

    it('既存 Wire と同じ src/dst/kind の場合は Wire が増えない', () => {
      const { result, setCircuitInput, clickCell } = setup('positive');
      clickCell(0, 0);
      clickCell(1, 0);
      expect(setCircuitInput).not.toHaveBeenCalled();
      expect(result.current.selectedCells).toEqual([]);
    });

    it('delete モードで Wire が削除される', () => {
      const { result, setCircuitInput, clickCell } = setup('delete');
      clickCell(0, 0);
      clickCell(1, 0);
      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).toHaveBeenCalledTimes(1);
      const called = setCircuitInput.mock.calls[0][0] as CircuitJson;
      expect(called.wires).not.toContainEqual(
        expect.objectContaining({ s: [0, 0], d: [1, 0] })
      );
    });

    it('存在しない Wire を削除しようとしても setCircuitInput は呼ばれない', () => {
      const { setCircuitInput, clickCell } = setup('delete');
      clickCell(0, 0);
      clickCell(2, 2);
      expect(setCircuitInput).not.toHaveBeenCalled();
    });

    it('clearSelection で選択がクリアされる', () => {
      const { result, clickCell } = setup('positive');
      clickCell(0, 0);
      act(() => {
        result.current.clearSelection();
      });
      expect(result.current.selectedCells).toEqual([]);
      expect(result.current.interactionState).toEqual({ kind: 'idle' });
    });

    it('place-sub モードで onPlaceModule が呼ばれる', () => {
      const onPlaceModule = vi.fn();
      const { result, clickCell } = setup('place-sub', { onPlaceModule });
      clickCell(3, 4);
      expect(onPlaceModule).toHaveBeenCalledWith({ x: 3, y: 4 });
      expect(result.current.selectedCells).toEqual([]);
    });

    it('place-part モードでは、ワイヤのないマスでも onPlacePart が呼ばれる', () => {
      const onPlacePart = vi.fn();
      const { clickCell } = setup('place-part', { onPlacePart });
      clickCell(7, 8);
      expect(onPlacePart).toHaveBeenCalledWith({ x: 7, y: 8 });
    });

    // バグ修正: マスの外のクリックをダミー座標 (0, 0) で渡していたため、配置モードでそこに置いていた
    // （今は座標を持たない handleBackgroundClick）
    it.each([
      ['place-part', 'onPlacePart'],
      ['place-sub', 'onPlaceModule'],
      ['place-input-port', 'onPlaceInputPort'],
      ['place-output-port', 'onPlaceOutputPort'],
    ] as const)(
      '%s モードで背景をクリックしても %s を呼ばない',
      (mode, handler) => {
        const callback = vi.fn();
        const { clickBackground } = setup(mode, { [handler]: callback });
        clickBackground();
        expect(callback).not.toHaveBeenCalled();
      }
    );

    it('Positive モードでボタンのセルを dst にすると onEditError が呼ばれ、回路は変わらない', () => {
      const onEditError = vi.fn();
      const { setCircuitInput, clickCell } = setup('positive', {
        onEditError,
        circuitInput: {
          ...baseCircuit,
          components: [{ type: 'toggle_btn', target: [5, 5] }],
        },
      });
      clickCell(0, 0);
      clickCell(5, 5);
      expect(onEditError).toHaveBeenCalledWith(
        '入力コンポーネントのセルにはワイヤを入力できません'
      );
      expect(setCircuitInput).not.toHaveBeenCalled();
    });
  });

  describe('ドラッグパン', () => {
    it('shift+左クリックで dragging 状態になる', () => {
      const { result, containerMouseDown } = setup('positive');
      containerMouseDown();
      expect(result.current.isDragging).toBe(true);
      expect(result.current.interactionState.kind).toBe('dragging');
    });

    it.each([
      ['shift なしの左クリック', { button: 0, shiftKey: false }],
      ['右クリック', { button: 2, shiftKey: true }],
    ])('%s ではドラッグが開始されない', (_, init) => {
      const { result, containerMouseDown } = setup('positive');
      containerMouseDown(init);
      expect(result.current.isDragging).toBe(false);
    });

    it('ドラッグ中に mousemove で setOffset が呼ばれる', () => {
      const { setOffset, containerMouseDown } = setup('positive');
      containerMouseDown();
      windowMouse('mousemove', 80, 90);
      expect(setOffset).toHaveBeenCalledWith({ x: 20, y: 30 });
    });

    it('mouseup でドラッグが終了して idle に戻り、以降の mousemove で setOffset が呼ばれない', () => {
      const { result, setOffset, containerMouseDown } = setup('positive');
      containerMouseDown();
      windowMouse('mousemove', 10, 20);
      windowMouse('mouseup');
      expect(result.current.isDragging).toBe(false);
      expect(result.current.interactionState.kind).toBe('idle');

      setOffset.mockClear();
      windowMouse('mousemove', 0, 0);
      expect(setOffset).not.toHaveBeenCalled();
    });
  });

  describe('バグ修正: ドラッグ後のクリック抑制', () => {
    it('始点選択中のドラッグ開始で選択が破棄され、ドラッグ中のセルクリックは無視される', () => {
      const { result, setCircuitInput, clickCell, containerMouseDown } =
        setup('positive');
      clickCell(0, 0);
      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);

      containerMouseDown();
      expect(result.current.interactionState.kind).toBe('dragging');
      expect(result.current.selectedCells).toEqual([]);

      clickCell(1, 0);
      expect(setCircuitInput).not.toHaveBeenCalled();
    });

    /** グリッドの中（SVG の子）で離す。バブリングで window の mouseup に届く */
    function mouseUpInsideSvg(svg: SVGSVGElement): void {
      act(() => {
        svg.firstChild!.dispatchEvent(
          new MouseEvent('mouseup', { bubbles: true })
        );
      });
    }

    function svgInDocument(): SVGSVGElement {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.appendChild(
        document.createElementNS('http://www.w3.org/2000/svg', 'rect')
      );
      document.body.appendChild(svg);
      return svg;
    }

    it('左ボタンのパンをグリッドの中で離した直後のクリックは、dragEndedRef により抑制される', () => {
      const svg = svgInDocument();
      const { result, setCircuitInput, clickCell, containerMouseDown } = setup(
        'positive',
        { svgRef: { current: svg } }
      );
      clickCell(0, 0);
      containerMouseDown();
      mouseUpInsideSvg(svg);

      clickCell(2, 0);

      expect(setCircuitInput).not.toHaveBeenCalled();
      expect(result.current.interactionState.kind).toBe('idle');
      svg.remove();
    });

    it('左ボタンのパンを離した直後の click が背景に届いても、抑止を消費し、次のマスのクリックは捨てない', () => {
      const svg = svgInDocument();
      const { result, clickCell, clickBackground, containerMouseDown } = setup(
        'positive',
        { svgRef: { current: svg } }
      );
      containerMouseDown();
      mouseUpInsideSvg(svg);

      clickBackground(); // パンを離した click（抑止される）
      clickCell(2, 0);

      expect(result.current.selectedCells).toEqual([{ x: 2, y: 0 }]);
      svg.remove();
    });

    it.each([
      ['中ボタンでパンした', { button: 1, shiftKey: false }, true],
      ['左ボタンのパンをグリッドの外で離した', {}, false],
    ])(
      '%s後は click が来ないので、次のクリックを捨てない（フラグが残っていたバグの再現）',
      (_, init, inside) => {
        const svg = svgInDocument();
        const { result, clickCell, containerMouseDown } = setup('positive', {
          svgRef: { current: svg },
        });
        containerMouseDown(init);
        if (inside) mouseUpInsideSvg(svg);
        else windowMouse('mouseup');

        clickCell(2, 0);

        expect(result.current.selectedCells).toEqual([{ x: 2, y: 0 }]);
        svg.remove();
      }
    );
  });
});

/**
 * 画面の座標をそのまま SVG の座標として返す SVG 要素のスタブ（jsdom には createSVGPoint / getScreenCTM がない）。
 * 矩形選択（clientToSvg を使う経路）を jsdom で動かすために、svgRef に注入する
 */
function identitySvg(): SVGSVGElement {
  return {
    createSVGPoint: () => ({
      x: 0,
      y: 0,
      matrixTransform(this: { x: number; y: number }) {
        return { x: this.x, y: this.y };
      },
    }),
    getScreenCTM: () => ({ inverse: () => ({}) }),
  } as unknown as SVGSVGElement;
}

describe('useGridInteraction（View のクリックと矩形選択の区別）', () => {
  // ピッチ 62（cellSize 60 + 隙間 2）。セル (1, 0) の中心は (92, 30)
  function setupView() {
    const ctx = setup('view', { svgRef: { current: identitySvg() } });
    const event = (
      clientX: number,
      clientY: number,
      mod = false
    ): React.MouseEvent<SVGSVGElement> =>
      ({
        button: 0,
        clientX,
        clientY,
        ctrlKey: mod,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        target: null,
        preventDefault: vi.fn(),
      }) as unknown as React.MouseEvent<SVGSVGElement>;
    /** 押す → 動かす → 離す（SVG）→ click（マス） */
    const gesture = (
      from: [number, number],
      to: [number, number],
      clickCell: [number, number],
      mod = false
    ) => {
      act(() => {
        ctx.result.current.svgHandlers.onMouseDown(event(...from, mod));
      });
      act(() => {
        ctx.result.current.svgHandlers.onMouseMove(event(...to, mod));
      });
      act(() => {
        ctx.result.current.svgHandlers.onMouseUp(event(...to, mod));
      });
      ctx.clickCell(...clickCell);
    };
    return { ...ctx, gesture };
  }

  it('動かさずに離したら click としてマスを選択し、もう一度で解除する（押した時点で選択を消さない）', () => {
    const { result, gesture } = setupView();
    gesture([92, 30], [92, 30], [1, 0]);
    expect(result.current.selectedCells).toEqual([{ x: 1, y: 0 }]);
    gesture([93, 31], [94, 32], [1, 0]);
    expect(result.current.selectedCells).toEqual([]);
  });

  it('動かして離したら矩形選択で置き換え、続く click でマスの選択を切り替えない', () => {
    const { result, clickCell, gesture } = setupView();
    clickCell(5, 5);
    // (0,0)〜(1,0) の中心を囲む。離したマス (1, 0) の click は捨てる
    gesture([0, 0], [100, 40], [1, 0]);
    expect(result.current.selectedCells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
  });

  it('追加選択のジェスチャ（Ctrl/⌘+クリック）は、ほかの選択を残してマスを足す・外す', () => {
    const { result, clickCell, gesture } = setupView();
    clickCell(0, 0);
    gesture([92, 30], [92, 30], [1, 0], true);
    expect(result.current.selectedCells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    gesture([30, 30], [30, 30], [0, 0], true);
    expect(result.current.selectedCells).toEqual([{ x: 1, y: 0 }]);
  });
});
