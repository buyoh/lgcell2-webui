import { assert, describe, it, expect } from 'vitest';
import type { CircuitJson, ComponentJson } from 'lgcell2-core';
import {
  UI_PART_KINDS,
  moveUiPart,
  placeUiPart,
  removeComponentsAt,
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

describe('removeComponentsAt', () => {
  const input: CircuitJson = {
    wires: [],
    components: [
      { ...generator, target: [1, 0] },
      { ...tester, target: [1, 0] },
      { type: 'toggle_btn', target: [1, 0] },
      { type: 'cell_light', target: [1, 0] },
      { type: 'rand_in', target: [2, 0] },
      { type: 'clock', target: [3, 0], interval: '1' },
      { type: 'cell_color3_light', target: [5, 0] },
      { type: 'cell_light', target: [3, 3] },
    ],
  };

  it('セルを target とする全種類のコンポーネントを取り除く（UI パーツしか取り除かなかったバグの再現）', () => {
    const result = removeComponentsAt(input, [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
    expect(result!.components).toEqual([
      { type: 'cell_color3_light', target: [5, 0] },
      { type: 'cell_light', target: [3, 3] },
    ]);
  });

  it('cell_color3_light は R・G・B のどの端子を選んでも取り除き、右下のマスでは取り除かない', () => {
    for (const cell of [
      { x: 5, y: 0 },
      { x: 6, y: 0 },
      { x: 5, y: 1 },
    ]) {
      const result = removeComponentsAt(input, [cell]);
      expect(
        result!.components!.some((c) => c.type === 'cell_color3_light')
      ).toBe(false);
    }
    expect(removeComponentsAt(input, [{ x: 6, y: 1 }])).toBeNull();
  });

  it('instance を指定した tester は残す（ルートのセルを作らない）', () => {
    const instanceTester: ComponentJson = {
      type: 'tester',
      target: [0, 0],
      expected: '1',
      instance: 'inv0',
    };
    expect(
      removeComponentsAt({ wires: [], components: [instanceTester] }, [
        { x: 0, y: 0 },
      ])
    ).toBeNull();
  });

  it('取り除くものがなければ null', () => {
    expect(removeComponentsAt(input, [{ x: 9, y: 9 }])).toBeNull();
    expect(removeComponentsAt({ wires: [] }, [{ x: 1, y: 0 }])).toBeNull();
  });
});

describe('入力コンポーネント・cell_color3_light と UI パーツの配置', () => {
  const input: CircuitJson = {
    wires: [],
    components: [
      { type: 'rand_in', target: [1, 0] },
      { type: 'clock', target: [2, 0], interval: '1/2' },
      // 端子 (5, 5)・(6, 5)・(5, 6)、右下 (6, 6)
      { type: 'cell_color3_light', target: [5, 5] },
      { type: 'toggle_btn', target: [0, 3] },
      { type: 'cell_light', target: [1, 3] },
    ],
  };

  it('rand_in / clock の target にはボタンを置けない・動かせない（generator しか確かめなかったバグの再現）', () => {
    expect(placeUiPart(input, 'push_btn', { x: 1, y: 0 })).toEqual({
      success: false,
      error: 'このセルにはランダム入力があります',
    });
    expect(placeUiPart(input, 'pulse_btn', { x: 2, y: 0 })).toEqual({
      success: false,
      error: 'このセルにはクロックがあります',
    });
    expect(
      moveUiPart(input, 'toggle_btn', { x: 0, y: 3 }, { x: 2, y: 0 })
    ).toEqual({ success: false, error: 'このセルにはクロックがあります' });
  });

  it('cell_color3_light の右下のマスにはボタンを置けない・動かせない（右下のマスを見ていなかったバグの再現）', () => {
    const error = 'カラーライトの右下のマスにはセルを置けません';
    expect(placeUiPart(input, 'toggle_btn', { x: 6, y: 6 })).toEqual({
      success: false,
      error,
    });
    expect(
      moveUiPart(input, 'toggle_btn', { x: 0, y: 3 }, { x: 6, y: 6 })
    ).toEqual({ success: false, error });
    // 端子にはボタンを置ける（端子は入力コンポーネントの制約を受けない）
    expect(placeUiPart(input, 'toggle_btn', { x: 6, y: 5 }).success).toBe(true);
  });

  it('cell_color3_light の 4 マスには cell_light を置けない・動かせない（ライトに制約がなかったバグの再現）', () => {
    const error = 'カラーライトと重なる位置にはライトを置けません';
    for (const pos of [
      { x: 5, y: 5 },
      { x: 6, y: 5 },
      { x: 5, y: 6 },
      { x: 6, y: 6 },
    ]) {
      expect(placeUiPart(input, 'cell_light', pos)).toEqual({
        success: false,
        error,
      });
      expect(moveUiPart(input, 'cell_light', { x: 1, y: 3 }, pos)).toEqual({
        success: false,
        error,
      });
    }
    expect(placeUiPart(input, 'cell_light', { x: 7, y: 5 }).success).toBe(true);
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
