import { describe, it, expect } from 'vitest';
import {
  WasmSimulator,
  type CircuitJson,
  type ConsoleComponentJson,
  type ConsoleJson,
} from 'lgcell2-core';
import { validateConsoles } from '../../../web/services/console-validator';
import { resolveSimulationInput } from '../../../web/utils/circuitResolver';
import { resolveTarget } from '../../../web/utils/console-targets';
import { toSimulatorError } from '../../../web/services/simulationService';

/*
 * 実際の WASM で、webui のコンソールの検証・参照先の解決が core と一致することを確かめる。
 * core はコンソールを回路の構築の後で検証するので、回路そのものはすべて妥当にし、コンソールだけを変えて各エラーを起こす。
 * リモートアクセスやファイル作成は行わない。
 */

/** ルートのボタン・ライト・color3 ライトと、名前のあるインスタンス（中にボタン・ライト）を持つ妥当な回路 */
const circuit: CircuitJson = {
  wires: [{ s: [0, 0], d: [2, 0], k: 'p' }],
  components: [
    { type: 'toggle_btn', target: [0, 0] },
    { type: 'push_btn', target: [0, 2] },
    { type: 'cell_light', target: [2, 0] },
    { type: 'cell_color3_light', target: [4, 4] },
  ],
  modules: [
    { name: 'p', def: 'panel', in: [[10, 0]], out: [[13, 0]] },
    // 名前のないモジュール（パスで指せない）
    { def: 'plain', in: [[20, 0]], out: [[23, 0]] },
  ],
  defs: {
    plain: {
      wires: [{ s: [0, 0], d: [3, 0], k: 'n' }],
      in: [[0, 0]],
      out: [[3, 0]],
    },
    panel: {
      wires: [{ s: [0, 0], d: [3, 0], k: 'p' }],
      in: [[0, 0]],
      out: [[3, 0]],
      components: [
        { type: 'pulse_btn', target: [1, 1] },
        { type: 'cell_light', target: [2, 1] },
      ],
    },
  },
};

function withConsoles(...consoles: ConsoleJson[]): CircuitJson {
  return { ...circuit, consoles };
}

/** core のエラーのうち、webui の問題と比べる部分 */
interface CoreError {
  code: string;
  consoleName: string | null;
  componentIndex: number | null;
}

/** core で構築する。throw されたらエラー、構築できればシミュレータ */
function build(
  project: CircuitJson,
  typed = false
): { error: CoreError | null; sim: WasmSimulator | null } {
  const input = {
    ...resolveSimulationInput(project),
    consoles: project.consoles,
  };
  try {
    // NaN・Infinity は JSON に書けないので、型付きコンストラクタに渡す。
    // resolveSimulationInput は値が undefined のキーを作ることがあり、型付きコンストラクタはそれを拒否するので取り除く
    const sim = typed
      ? new WasmSimulator({
          ...(JSON.parse(
            JSON.stringify(resolveSimulationInput(project))
          ) as CircuitJson),
          consoles: project.consoles,
        })
      : WasmSimulator.fromJson(JSON.stringify(input));
    return { error: null, sim };
  } catch (e) {
    const info = e as {
      console_name?: string | null;
      console_component_index?: number | null;
    };
    return {
      error: {
        code: toSimulatorError(e).code,
        consoleName: info.console_name ?? null,
        componentIndex: info.console_component_index ?? null,
      },
      sim: null,
    };
  }
}

function button(
  extra: Partial<ConsoleComponentJson> = {}
): ConsoleComponentJson {
  return {
    type: 'button',
    pos: [0, 0],
    size: [1, 1],
    target: [0, 0],
    ...extra,
  } as ConsoleComponentJson;
}

function light(
  extra: Partial<ConsoleComponentJson> = {}
): ConsoleComponentJson {
  return {
    type: 'light',
    pos: [0, 0],
    size: [1, 1],
    target: [2, 0],
    ...extra,
  } as ConsoleComponentJson;
}

/**
 * webui の最初の問題と core のエラーが一致する（コード・コンソール名・部品の添字）。
 * invalid-console-name は core がコンソール名を持たない（null）ので、名前は比べない
 */
function expectSameFirstProblem(project: CircuitJson, typed = false): string {
  const problems = validateConsoles(project);
  const core = build(project, typed);
  core.sim?.free();
  const first = problems[0];
  const fromWebui = first
    ? {
        code: first.code,
        consoleName:
          first.code === 'invalid-console-name' ? null : first.console.name,
        componentIndex: first.componentIndex,
      }
    : null;
  expect(fromWebui).toEqual(core.error);
  return core.error?.code ?? '';
}

describe('コンソールの検証（実際の WASM）', () => {
  it('妥当なコンソールは webui の問題が 0 件で、core の参照先の種類・instance が webui の解決と一致する', () => {
    const components: ConsoleComponentJson[] = [
      button(),
      button({ target: [0, 2], light: { target: [4, 4] } }),
      light(),
      light({ target: [4, 4] }),
      button({ instance: 'p', target: [1, 1] }),
      light({ instance: 'p', target: [2, 1] }),
      {
        type: 'window',
        pos: [2, 2],
        size: [4, 4],
        region: { min: [0, 0], max: [5, 5] },
      },
    ];
    const project = withConsoles(
      { name: 'main', title: '入力', viewport: [16, 9], components },
      { name: 'empty', viewport: [4, 3] }
    );
    expect(validateConsoles(project)).toEqual([]);
    const { error, sim } = build(project);
    expect(error).toBeNull();
    const consoles = sim!.getConsoles();
    sim!.free();
    expect(consoles.map((c) => c.name)).toEqual(['main', 'empty']);
    // core の参照先の種類（button の light を含む）と instance の正規化を、webui の解決と並べて比べる
    const kindOf = (
      role: 'button' | 'light',
      instance: string | undefined,
      target: [number, number]
    ) => {
      const resolved = resolveTarget(project, role, instance ?? '', target);
      return resolved.ok ? resolved.target.kind : null;
    };
    const fromCore = consoles[0].components.map((c) =>
      c.type === 'window'
        ? null
        : {
            instance: c.instance,
            kind: c.kind,
            light: c.type === 'button' ? (c.light?.kind ?? null) : null,
          }
    );
    const fromWebui = components.map((c) =>
      c.type === 'window'
        ? null
        : {
            // core は instance を省略しても空文字列で返す（webui の扱いと同じ）
            instance: c.instance ?? '',
            kind: kindOf(c.type, c.instance, c.target),
            light:
              c.type === 'button' && c.light
                ? kindOf('light', c.light.instance, c.light.target)
                : null,
          }
    );
    expect(fromCore).toEqual(fromWebui);
  });

  it.each<[string, ConsoleJson[]]>([
    ['invalid-console-name', [{ name: '', viewport: [4, 4] }]],
    [
      'duplicate-console-name',
      [
        { name: 'a', viewport: [4, 4] },
        { name: 'a', viewport: [4, 4] },
      ],
    ],
    ['invalid-console-viewport', [{ name: 'a', viewport: [0, 4] }]],
    [
      'invalid-console-component-rect',
      [{ name: 'a', viewport: [4, 4], components: [button({ pos: [-1, 0] })] }],
    ],
    [
      'console-component-out-of-viewport',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ pos: [3.5, 0] })],
        },
      ],
    ],
    [
      'invalid-console-window-region',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [
            {
              type: 'window',
              pos: [0, 0],
              size: [1, 1],
              region: { min: [2, 0], max: [1, 1] },
            },
          ],
        },
      ],
    ],
    [
      'instance-not-found',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ instance: 'zz' })],
        },
      ],
    ],
    [
      'instance-not-found',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ light: { target: [2, 0], instance: 'a//b' } })],
        },
      ],
    ],
    [
      'console-target-not-button',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ target: [2, 0] })],
        },
      ],
    ],
    [
      'console-target-not-light',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [light({ target: [5, 4] })],
        },
      ],
    ],
    [
      'console-button-light-not-light',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ light: { target: [0, 0] } })],
        },
      ],
    ],
    [
      // ε の境界: ちょうど端（0.1 + 0.2 > 0.3 の丸め誤差を含む）は収まる。わずかに超えるとはみ出し
      'console-component-out-of-viewport',
      [
        {
          name: 'a',
          viewport: [0.3, 4],
          components: [button({ pos: [0.1, 0], size: [0.2, 1] })],
        },
        {
          name: 'b',
          viewport: [16, 4],
          components: [button({ pos: [14, 0], size: [2 + 16 * 1e-8, 1] })],
        },
      ],
    ],
    [
      // 報告順: 名前の問題（2 つ目のコンソール）は幾何（1 つ目のコンソール）より先
      'invalid-console-name',
      [
        { name: 'a', viewport: [0, 4] },
        { name: '', viewport: [4, 4] },
      ],
    ],
    [
      // 名前のないモジュールはパスで指せない（plain の名前はないので、定義名でも指せない）
      'instance-not-found',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ instance: 'plain', target: [1, 1] })],
        },
      ],
    ],
    [
      // cell_color3_light は G 端子では指せない
      'console-target-not-light',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [light({ target: [5, 4] })],
        },
      ],
    ],
    [
      // 報告順: 幾何（2 つ目のコンソール）は参照（1 つ目のコンソール）より先
      'console-component-out-of-viewport',
      [
        {
          name: 'a',
          viewport: [4, 4],
          components: [button({ target: [9, 9] })],
        },
        { name: 'b', viewport: [4, 4], components: [light({ pos: [3.5, 0] })] },
      ],
    ],
  ])('%s: webui の最初の問題が core のエラーと一致する', (code, consoles) => {
    expect(expectSameFirstProblem(withConsoles(...consoles))).toBe(code);
  });

  it('NaN・Infinity（型付き入力）も有限でない数としてエラーになる', () => {
    expect(
      expectSameFirstProblem(
        withConsoles({ name: 'a', viewport: [Number.NaN, 4] }),
        true
      )
    ).toBe('invalid-console-viewport');
    expect(
      expectSameFirstProblem(
        withConsoles({
          name: 'a',
          viewport: [4, 4],
          components: [button({ size: [Number.POSITIVE_INFINITY, 1] })],
        }),
        true
      )
    ).toBe('invalid-console-component-rect');
  });
});
