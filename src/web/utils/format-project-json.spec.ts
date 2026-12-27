import { describe, it, expect } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import { PROJECT_JSON_WIDTH, formatProjectJson } from './format-project-json';
import { sampleSources } from '../services/sample-sources';
import { toLoaders } from '../services/sample-catalog-impl';

/** 任意の値を整形する（形の検査はしないので、境界のテストでは CircuitJson 以外の値も渡す） */
function format(value: unknown): string {
  return formatProjectJson(value as CircuitJson);
}

describe('formatProjectJson', () => {
  it('短い要素は 1 行に収め、長い値は 1 要素 1 行に展開する', () => {
    const project: CircuitJson = {
      wires: [
        { s: [0, 0], d: [1, 0], k: 'p' },
        { s: [0, 1], d: [1, 0], k: 'p' },
      ],
    };
    // 全体を 1 行にすると幅以下なので 1 行になる
    expect(format(project)).toBe(
      '{ "wires": [{ "s": [0, 0], "d": [1, 0], "k": "p" }, { "s": [0, 1], "d": [1, 0], "k": "p" }] }\n'
    );

    const wide: CircuitJson = {
      wires: Array.from({ length: 3 }, (_, i) => ({
        s: [0, i] as [number, number],
        d: [1, 0] as [number, number],
        k: 'p' as const,
      })),
    };
    expect(format(wide)).toBe(
      [
        '{',
        '  "wires": [',
        '    { "s": [0, 0], "d": [1, 0], "k": "p" },',
        '    { "s": [0, 1], "d": [1, 0], "k": "p" },',
        '    { "s": [0, 2], "d": [1, 0], "k": "p" }',
        '  ]',
        '}',
        '',
      ].join('\n')
    );
  });

  it('幅ちょうどなら 1 行、1 文字超えると展開する（インデントとキーを含めて数える）', () => {
    // { "a": "xxx" } の長さは 11 + 文字列の長さ
    const exact = 'x'.repeat(PROJECT_JSON_WIDTH - 11);
    expect(format({ a: exact })).toBe(`{ "a": "${exact}" }\n`);
    expect(`{ "a": "${exact}" }`.length).toBe(PROJECT_JSON_WIDTH);

    const over = `${exact}x`;
    expect(format({ a: over })).toBe(`{\n  "a": "${over}"\n}\n`);

    // 展開した中の要素も、インデント（2）とキー（"b": ）を含めて幅と比べる
    const inner = [1, 2, 3];
    const fits = 'y'.repeat(PROJECT_JSON_WIDTH - 2 - '"b": '.length - 2);
    expect(format({ a: over, b: fits })).toBe(
      `{\n  "a": "${over}",\n  "b": "${fits}"\n}\n`
    );
    const notFit = `${fits}y`;
    const out = format({ a: over, b: { c: notFit, d: inner } });
    expect(out).toBe(
      `{\n  "a": "${over}",\n  "b": {\n    "c": "${notFit}",\n    "d": [1, 2, 3]\n  }\n}\n`
    );
  });

  it('空の配列・オブジェクトは [] / {} と書く', () => {
    expect(format({ wires: [], defs: {} })).toBe(
      '{ "wires": [], "defs": {} }\n'
    );
  });

  it('キーの順序を保ち、値が undefined のキーを落とす', () => {
    expect(
      format({ z: 1, wires: [], a: undefined, m: { y: undefined, x: 2 } })
    ).toBe('{ "z": 1, "wires": [], "m": { "x": 2 } }\n');
  });

  it('文字列のエスケープは JSON.stringify に任せる', () => {
    const text = 'a"b\\c\nd\u0001日本語';
    const out = format({ wires: [], name: text });
    expect(out).toBe(`{ "wires": [], "name": ${JSON.stringify(text)} }\n`);
    expect(JSON.parse(out).name).toBe(text);
  });

  it('全サンプルで、JSON.parse すると元と等しい', async () => {
    const loaders = toLoaders(sampleSources.globbed);
    for (const [id, load] of Object.entries(loaders)) {
      const original = JSON.parse(await load()) as CircuitJson;
      const out = formatProjectJson(original);
      expect(JSON.parse(out), id).toEqual(original);
      expect(out.endsWith('}\n'), id).toBe(true);
      // 幅を超える行を作らない（サンプルには長い文字列がない）。要素の区切りの , は幅に数えない
      const longest = Math.max(
        ...out.split('\n').map((l) => l.replace(/,$/, '').length)
      );
      expect(longest, id).toBeLessThanOrEqual(PROJECT_JSON_WIDTH);
    }
  });
});
