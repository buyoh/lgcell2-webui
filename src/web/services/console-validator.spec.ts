import { describe, it, expect } from 'vitest';
import type { CircuitJson, ConsoleJson } from 'lgcell2-core';
import { validateConsoles } from './console-validator';

const base: CircuitJson = {
  wires: [],
  components: [
    { type: 'toggle_btn', target: [0, 0] },
    { type: 'cell_light', target: [2, 0] },
  ],
};

function withConsoles(...consoles: ConsoleJson[]): CircuitJson {
  return { ...base, consoles };
}

function codes(project: CircuitJson): [string, string, number | null][] {
  return validateConsoles(project).map((p) => [
    p.console.name,
    p.code,
    p.componentIndex,
  ]);
}

describe('validateConsoles', () => {
  it('妥当なコンソールは問題 0 件', () => {
    expect(
      validateConsoles(
        withConsoles({
          name: 'c',
          viewport: [16, 9],
          components: [
            { type: 'button', pos: [0, 0], size: [2, 2], target: [0, 0] },
            {
              type: 'button',
              pos: [2, 0],
              size: [2, 2],
              target: [0, 0],
              light: { target: [2, 0] },
            },
            { type: 'light', pos: [14, 7], size: [2, 2], target: [2, 0] },
            {
              type: 'window',
              pos: [4, 4],
              size: [4, 4],
              region: { min: [0, 0], max: [3, 3] },
            },
          ],
        })
      )
    ).toEqual([]);
  });

  it('報告順は core と同じ: 名前 → 名前の一意性 → 全コンソールの幾何 → 全コンソールの参照', () => {
    const project = withConsoles(
      {
        name: 'a',
        viewport: [4, 4],
        components: [
          { type: 'button', pos: [0, 0], size: [1, 1], target: [9, 9] },
          { type: 'light', pos: [3.5, 0], size: [1, 1], target: [2, 0] },
        ],
      },
      { name: '', viewport: [4, 4] },
      {
        name: 'a',
        viewport: [0, 4],
        components: [
          { type: 'light', pos: [0, 0], size: [1, 1], target: [0, 0] },
        ],
      },
      {
        name: 'w',
        viewport: [4, 4],
        components: [
          {
            type: 'window',
            pos: [0, 0],
            size: [1, -1],
            region: { min: [0, 0], max: [1, 1] },
          },
          {
            type: 'window',
            pos: [0, 0],
            size: [1, 1],
            region: { min: [2, 0], max: [1, 1] },
          },
        ],
      }
    );
    expect(codes(project)).toEqual([
      ['', 'invalid-console-name', null],
      ['a', 'duplicate-console-name', null],
      ['a', 'console-component-out-of-viewport', 1],
      // ビューポートが不正なら部品の幾何は見ない
      ['a', 'invalid-console-viewport', null],
      ['w', 'invalid-console-component-rect', 0],
      ['w', 'invalid-console-window-region', 1],
      ['a', 'console-target-not-button', 0],
      ['a', 'console-target-not-light', 0],
    ]);
  });

  it('参照: 存在しないインスタンス、ボタンの light の不正', () => {
    const project = withConsoles({
      name: 'c',
      viewport: [16, 9],
      components: [
        {
          type: 'button',
          pos: [0, 0],
          size: [1, 1],
          target: [0, 0],
          instance: 'nope',
        },
        {
          type: 'button',
          pos: [0, 0],
          size: [1, 1],
          target: [0, 0],
          light: { target: [0, 0] },
        },
        {
          type: 'button',
          pos: [0, 0],
          size: [1, 1],
          target: [0, 0],
          light: { target: [2, 0], instance: 'nope' },
        },
      ],
    });
    const problems = validateConsoles(project);
    expect(problems.map((p) => [p.code, p.componentIndex])).toEqual([
      ['instance-not-found', 0],
      ['console-button-light-not-light', 1],
      ['instance-not-found', 2],
    ]);
    expect(problems[0].message).toBe(
      '#0 ボタン: 参照先のインスタンスが見つかりません'
    );
    expect(problems[2].message).toBe(
      '#2 ボタン: 表示に使うライトのインスタンスが見つかりません'
    );
  });
});
