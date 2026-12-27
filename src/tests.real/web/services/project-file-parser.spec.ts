import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { assert, describe, it, expect } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import { ProjectFileParserImpl } from '../../../web/services/project-file-parser-impl';
import { CircuitValidatorImpl } from '../../../web/services/circuit-validator';
import { WasmSimulatorFactory } from '../../../web/services/wasmSimulatorFactory';
import { formatProjectJson } from '../../../web/utils/format-project-json';

/*
 * 実際の WASM で、読み込んだテキストの検証（コード json だけを拒否する）を確かめる。
 * サンプルはリポジトリのファイルを読むだけで、ファイルの作成やリモートアクセスは行わない。
 */
const EXAMPLE_DIR = fileURLToPath(
  new URL('../../../../packages/lgcell2-example/', import.meta.url)
);

/** packages/lgcell2-example/<id>/circuit.json をすべて読む */
async function readSamples(): Promise<{ id: string; text: string }[]> {
  const entries = await readdir(EXAMPLE_DIR, { withFileTypes: true });
  const ids = entries.filter((e) => e.isDirectory()).map((e) => e.name);
  return Promise.all(
    ids.map(async (id) => ({
      id,
      text: await readFile(path.join(EXAMPLE_DIR, id, 'circuit.json'), 'utf8'),
    }))
  );
}

const parser = new ProjectFileParserImpl();

/** 受理されることを確かめて、プロジェクトを返す */
function parseOk(text: string): CircuitJson {
  const result = parser.parse(text);
  assert(result.ok, result.ok ? '' : JSON.stringify(result.error));
  return result.project;
}

/** コード json で拒否されることを確かめて、行を返す */
function parseJsonError(text: string): number | null {
  const result = parser.parse(text);
  assert(!result.ok, `受理された: ${text}`);
  assert(result.error.kind === 'json', JSON.stringify(result.error));
  return result.error.line;
}

describe('ProjectFileParserImpl（実際の WASM）', () => {
  it('全サンプルの circuit.json を受理する', async () => {
    const samples = await readSamples();
    expect(samples.length).toBeGreaterThan(0);
    for (const { id, text } of samples) {
      expect(parseOk(text), id).toEqual(JSON.parse(text));
    }
  });

  it('全サンプルで、CircuitValidatorImpl が問題を返さない', async () => {
    const validator = new CircuitValidatorImpl(new WasmSimulatorFactory());
    for (const { id, text } of await readSamples()) {
      expect(validator.validate(parseOk(text)), id).toEqual([]);
    }
  });

  it('構文エラーを json として拒否し、行が付く', () => {
    expect(parseJsonError('{\n  "wires": [\n')).toBeGreaterThanOrEqual(2);
  });

  it('必須フィールドの欠落・旧スキーマ v1・consoles: null を拒否する', () => {
    for (const text of [
      '{}',
      '{"wires": [], "subs": {}}',
      '{"wires": [], "consoles": null}',
    ]) {
      expect(parser.parse(text), text).toMatchObject({
        ok: false,
        error: { kind: 'json' },
      });
    }
  });

  it('回路の問題（自己ループ）は受理する', () => {
    const text = '{"wires": [{"s": [0, 0], "d": [0, 0], "k": "p"}]}';
    expect(parseOk(text)).toEqual(JSON.parse(text));
  });

  it('defs のキーの重複を json として拒否する（JSON.parse に渡る前に止まり、定義が黙って消えない）', () => {
    const def = '{"wires": [], "in": [[0, 0]], "out": [[1, 0]]}';
    const result = parser.parse(
      `{"wires": [], "defs": {"a": ${def}, "a": ${def}}}`
    );
    expect(result).toMatchObject({ ok: false, error: { kind: 'json' } });
  });

  it('先頭の BOM 付きのテキストを受理する', () => {
    expect(parseOk('\uFEFF{"wires": []}')).toEqual({ wires: [] });
  });

  it('書き出し → 読み込みの往復: 全サンプルで元と等しい', async () => {
    for (const { id, text } of await readSamples()) {
      const project = parseOk(text);
      expect(parseOk(formatProjectJson(project)), id).toEqual(project);
    }
  });
});
