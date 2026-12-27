import { assert, describe, it, expect } from 'vitest';
import type { CircuitJson, ComponentJson } from 'lgcell2-core';
import {
  UI_PART_KINDS,
  moveUiPart,
  placeUiPart,
  removeUiPartsAt,
} from '../../../web/services/ui-part-operations';
import { UI_PART_LABEL } from '../../../web/components/ui-part-labels';

const generator: ComponentJson = {
  type: 'generator',
  target: [5, 5],
  pattern: '01',
};
const tester: ComponentJson = { type: 'tester', target: [6, 6], expected: '1' };

describe('UI_PART_KINDS', () => {
  it('UI_PART_LABEL のキー（全種類）と一致する', () => {
    expect([...UI_PART_KINDS].sort()).toEqual(
      Object.keys(UI_PART_LABEL).sort()
    );
  });
});

describe('placeUiPart', () => {
  const at = { x: 1, y: 0 };

  it('components がない回路に追加する（instance は書かない）', () => {
    const result = placeUiPart({ wires: [] }, 'toggle_btn', at);
    assert(result.success);
    expect(result.circuitInput.components).toEqual([
      { type: 'toggle_btn', target: [1, 0] },
    ]);
  });

  it('同じ種類のパーツがあるセルでは取り除く', () => {
    const input: CircuitJson = {
      wires: [],
      components: [generator, { type: 'cell_light', target: [1, 0] }],
    };
    const result = placeUiPart(input, 'cell_light', at);
    assert(result.success);
    expect(result.circuitInput.components).toEqual([generator]);
  });

  it('別の種類のボタンがあるセルでは、components の中の位置を保って種類を置き換える', () => {
    const input: CircuitJson = {
      wires: [],
      components: [generator, { type: 'toggle_btn', target: [1, 0] }, tester],
    };
    const result = placeUiPart(input, 'push_btn', at);
    assert(result.success);
    expect(result.circuitInput.components).toEqual([
      generator,
      { type: 'push_btn', target: [1, 0] },
      tester,
    ]);
  });

  it('generator の target にはボタンを置けない', () => {
    const result = placeUiPart(
      { wires: [], components: [generator] },
      'toggle_btn',
      { x: 5, y: 5 }
    );
    expect(result).toEqual({
      success: false,
      error: 'このセルにはジェネレータがあります',
    });
  });

  it('入力ワイヤのあるセルにはボタンを置けない', () => {
    const result = placeUiPart(
      { wires: [{ s: [0, 0], d: [1, 0], k: 'p' }] },
      'pulse_btn',
      at
    );
    expect(result).toEqual({
      success: false,
      error: 'ボタンのセルにはワイヤを入力できません',
    });
  });

  it('モジュールの出力ポートにはボタンを置けない（入力ポートには置ける）', () => {
    const input: CircuitJson = {
      wires: [],
      modules: [{ def: 'inv', in: [[0, 0]], out: [[1, 0]] }],
    };
    expect(placeUiPart(input, 'toggle_btn', at)).toEqual({
      success: false,
      error: 'モジュールの出力ポートにはボタンを置けません',
    });
    expect(placeUiPart(input, 'toggle_btn', { x: 0, y: 0 }).success).toBe(true);
  });

  it('ライトはボタン・generator・tester・入力ワイヤのセルにも置ける', () => {
    const input: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      components: [generator, tester, { type: 'toggle_btn', target: [2, 0] }],
    };
    for (const pos of [at, { x: 5, y: 5 }, { x: 6, y: 6 }, { x: 2, y: 0 }]) {
      const result = placeUiPart(input, 'cell_light', pos);
      assert(result.success);
      // generator / tester は順序も含めて残る
      expect(result.circuitInput.components!.slice(0, 2)).toEqual([
        generator,
        tester,
      ]);
    }
  });
});

describe('removeUiPartsAt', () => {
  const input: CircuitJson = {
    wires: [],
    components: [
      { ...generator, target: [1, 0] },
      { ...tester, target: [1, 0] },
      { type: 'toggle_btn', target: [1, 0] },
      { type: 'cell_light', target: [1, 0] },
      { type: 'cell_light', target: [3, 3] },
    ],
  };

  it('セルの UI パーツだけを取り除き、generator / tester は残す', () => {
    const result = removeUiPartsAt(input, [{ x: 1, y: 0 }]);
    expect(result!.components).toEqual([
      { ...generator, target: [1, 0] },
      { ...tester, target: [1, 0] },
      { type: 'cell_light', target: [3, 3] },
    ]);
  });

  it('取り除くものがなければ null', () => {
    expect(removeUiPartsAt(input, [{ x: 9, y: 9 }])).toBeNull();
    expect(removeUiPartsAt({ wires: [] }, [{ x: 1, y: 0 }])).toBeNull();
  });
});

describe('moveUiPart', () => {
  const input: CircuitJson = {
    wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
    modules: [{ def: 'inv', in: [[3, 0]], out: [[4, 0]] }],
    components: [
      { type: 'toggle_btn', target: [0, 0] },
      generator,
      { type: 'cell_light', target: [2, 2] },
      { type: 'push_btn', target: [2, 2] },
    ],
  };

  function moved(
    kind: Parameters<typeof moveUiPart>[1],
    from: [number, number],
    to: [number, number]
  ): ComponentJson[] {
    const result = moveUiPart(
      input,
      kind,
      { x: from[0], y: from[1] },
      { x: to[0], y: to[1] }
    );
    assert(result.success, '移動に失敗した');
    return result.circuitInput.components ?? [];
  }

  function rejected(
    kind: Parameters<typeof moveUiPart>[1],
    from: [number, number],
    to: [number, number]
  ): string {
    const result = moveUiPart(
      input,
      kind,
      { x: from[0], y: from[1] },
      { x: to[0], y: to[1] }
    );
    assert(!result.success, '移動を拒否しなかった');
    return result.error;
  }

  it('種類と元のセルで選んだパーツだけを動かし、components の中の位置は保つ', () => {
    expect(moved('cell_light', [2, 2], [7, 7])).toEqual([
      { type: 'toggle_btn', target: [0, 0] },
      generator,
      { type: 'cell_light', target: [7, 7] },
      { type: 'push_btn', target: [2, 2] },
    ]);
  });

  it('ボタンはライトのあるマスへ動かせる（種類が違えば重ねられる）', () => {
    expect(moved('toggle_btn', [0, 0], [2, 3])[0]).toEqual({
      type: 'toggle_btn',
      target: [2, 3],
    });
    expect(
      moveUiPart(
        {
          wires: [],
          components: [
            { type: 'toggle_btn', target: [0, 0] },
            { type: 'cell_light', target: [1, 1] },
          ],
        },
        'toggle_btn',
        { x: 0, y: 0 },
        { x: 1, y: 1 }
      ).success
    ).toBe(true);
  });

  it('移動先のパーツを外したり置き換えたりしない（同じ種類・別のボタンがあれば拒否する）', () => {
    expect(rejected('toggle_btn', [0, 0], [2, 2])).toBe(
      '移動先には別のボタンがあります'
    );
    expect(
      moveUiPart(
        {
          wires: [],
          components: [
            { type: 'cell_light', target: [0, 0] },
            { type: 'cell_light', target: [1, 1] },
          ],
        },
        'cell_light',
        { x: 0, y: 0 },
        { x: 1, y: 1 }
      )
    ).toEqual({
      success: false,
      error: '移動先に同じ種類の UI パーツがあります',
    });
  });

  it('ボタンの移動先の制約は配置と同じ（入力ワイヤ・ジェネレータ・モジュールの出力ポート）', () => {
    expect(rejected('push_btn', [2, 2], [1, 0])).toBe(
      'ボタンのセルにはワイヤを入力できません'
    );
    expect(rejected('push_btn', [2, 2], [5, 5])).toBe(
      'このセルにはジェネレータがあります'
    );
    expect(rejected('push_btn', [2, 2], [4, 0])).toBe(
      'モジュールの出力ポートにはボタンを置けません'
    );
    // ライトには制約がない
    expect(moved('cell_light', [2, 2], [1, 0])[2]).toEqual({
      type: 'cell_light',
      target: [1, 0],
    });
  });

  it('元のセルにその種類がなければ拒否する', () => {
    expect(rejected('pulse_btn', [0, 0], [9, 9])).toBe(
      '動かす UI パーツが見つかりません'
    );
  });
});
