import { describe, it, expect } from 'vitest';
import type { CircuitJson, DefJson } from 'lgcell2-core';
import { listTargets, resolveTarget } from './console-targets';

const panel: DefJson = {
  wires: [],
  in: [[0, 0]],
  out: [[3, 0]],
  components: [
    { type: 'push_btn', target: [1, 1] },
    { type: 'cell_light', target: [2, 1] },
  ],
};

/** ルートのボタン・ライト・color3 と、名前のあるインスタンス（入れ子を含む）・名前のないモジュール */
const project: CircuitJson = {
  wires: [],
  components: [
    { type: 'toggle_btn', target: [0, 0] },
    { type: 'generator', target: [0, 5], pattern: '01' },
    { type: 'cell_color3_light', target: [4, 0] },
    { type: 'pulse_btn', target: [0, 1] },
    { type: 'tester', target: [9, 9], expected: '0' },
  ],
  modules: [
    { name: 'b', def: 'outer', in: [[10, 0]], out: [[13, 0]] },
    { name: 'a', def: 'panel', in: [[20, 0]], out: [[23, 0]] },
    { def: 'panel', in: [[30, 0]], out: [[33, 0]] },
  ],
  defs: {
    panel,
    outer: {
      wires: [],
      in: [[0, 0]],
      out: [[5, 0]],
      modules: [{ name: 'inner', def: 'panel', in: [[1, 0]], out: [[4, 0]] }],
    },
  },
};

describe('listTargets', () => {
  it('ボタンの候補: ルート（components の順）→ インスタンス（パスの辞書順）。名前のないモジュールは飛ばす', () => {
    expect(listTargets(project, 'button')).toEqual([
      { instance: '', target: [0, 0], kind: 'toggle_btn' },
      { instance: '', target: [0, 1], kind: 'pulse_btn' },
      { instance: 'a', target: [1, 1], kind: 'push_btn' },
      { instance: 'b/inner', target: [1, 1], kind: 'push_btn' },
    ]);
  });

  it('ライトの候補は cell_light と cell_color3_light（左上）。generator・tester は含めない', () => {
    expect(listTargets(project, 'light')).toEqual([
      { instance: '', target: [4, 0], kind: 'cell_color3_light' },
      { instance: 'a', target: [2, 1], kind: 'cell_light' },
      { instance: 'b/inner', target: [2, 1], kind: 'cell_light' },
    ]);
  });

  it('定義が循環していても止まる（同じ定義をたどっている途中なら打ち切る）', () => {
    const cyclic: CircuitJson = {
      wires: [],
      modules: [{ name: 'x', def: 'loop', in: [[0, 0]], out: [[3, 0]] }],
      defs: {
        loop: {
          wires: [],
          in: [[0, 0]],
          out: [[3, 0]],
          components: [{ type: 'toggle_btn', target: [1, 0] }],
          modules: [{ name: 'y', def: 'loop', in: [[1, 0]], out: [[2, 0]] }],
        },
      },
    };
    expect(listTargets(cyclic, 'button')).toEqual([
      { instance: 'x', target: [1, 0], kind: 'toggle_btn' },
    ]);
  });
});

describe('resolveTarget', () => {
  it('ルート・インスタンスのボタンを解決する', () => {
    expect(resolveTarget(project, 'button', '', [0, 1])).toEqual({
      ok: true,
      target: { instance: '', target: [0, 1], kind: 'pulse_btn' },
    });
    expect(resolveTarget(project, 'button', 'b/inner', [1, 1])).toEqual({
      ok: true,
      target: { instance: 'b/inner', target: [1, 1], kind: 'push_btn' },
    });
  });

  it('cell_color3_light は左上（R 端子）でだけ指せる', () => {
    expect(resolveTarget(project, 'light', '', [4, 0]).ok).toBe(true);
    expect(resolveTarget(project, 'light', '', [5, 0])).toEqual({
      ok: false,
      code: 'console-target-not-light',
    });
  });

  it('存在しないインスタンス・空の要素を含むパスは instance-not-found', () => {
    for (const instance of ['zz', 'b/zz', '/a', 'a/', 'b//inner']) {
      expect(resolveTarget(project, 'button', instance, [1, 1])).toEqual({
        ok: false,
        code: 'instance-not-found',
      });
    }
  });

  it('参照先の種類が違えば、役割ごとのコード（generator はボタンではない）', () => {
    expect(resolveTarget(project, 'button', '', [0, 5])).toEqual({
      ok: false,
      code: 'console-target-not-button',
    });
    expect(resolveTarget(project, 'light', '', [9, 9])).toEqual({
      ok: false,
      code: 'console-target-not-light',
    });
  });
});
