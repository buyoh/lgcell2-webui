import { describe, it, expect } from 'vitest';
import type { CircuitJson, DefJson } from 'lgcell2-core';
import { nextInstanceName, placementCandidates } from './circuitDefs';

const leaf: DefJson = { wires: [], in: [[0, 0]], out: [[3, 0]] };

describe('placementCandidates', () => {
  // outer は mid を使い、mid は inner を使う。empty はポートなし
  const project: CircuitJson = {
    wires: [],
    defs: {
      outer: {
        ...leaf,
        modules: [{ def: 'mid', in: [[1, 0]], out: [[2, 0]] }],
      },
      mid: {
        ...leaf,
        modules: [{ def: 'inner', in: [[1, 0]], out: [[2, 0]] }],
      },
      inner: leaf,
      empty: { wires: [], in: [], out: [[3, 0]] },
    },
  };

  it('Main には、ポートのない定義以外を置ける', () => {
    expect(placementCandidates(project, { main: true })).toEqual([
      { name: 'outer', placeable: true, reason: null },
      { name: 'mid', placeable: true, reason: null },
      { name: 'inner', placeable: true, reason: null },
      { name: 'empty', placeable: false, reason: 'ポートなし' },
    ]);
  });

  it('定義の中には、自身と、host へ（間接的にも）到達できる定義を置けない', () => {
    expect(placementCandidates(project, { main: false, id: 'inner' })).toEqual([
      { name: 'outer', placeable: false, reason: '循環参照' },
      { name: 'mid', placeable: false, reason: '循環参照' },
      { name: 'inner', placeable: false, reason: '自分自身' },
      { name: 'empty', placeable: false, reason: 'ポートなし' },
    ]);
  });
});

describe('nextInstanceName', () => {
  const body = (...names: (string | undefined)[]): CircuitJson => ({
    wires: [],
    modules: names.map((name) => ({
      ...(name !== undefined && { name }),
      def: 'x',
      in: [],
      out: [],
    })),
  });

  it('{定義名}{n} の、使われていない最小の n を返す（欠番を再利用する）', () => {
    expect(nextInstanceName({ wires: [] }, 'inverter')).toBe('inverter0');
    expect(nextInstanceName(body('inverter0', 'inverter2'), 'inverter')).toBe(
      'inverter1'
    );
    expect(nextInstanceName(body(undefined, 'inverter0'), 'inverter')).toBe(
      'inverter1'
    );
  });

  it('定義名が数字で終わるときは {base}_{n} にする', () => {
    expect(nextInstanceName({ wires: [] }, 'adder4')).toBe('adder4_0');
  });

  it('定義名の / は _ に置き換える', () => {
    expect(nextInstanceName({ wires: [] }, 'a/b')).toBe('a_b0');
  });
});
