import { WasmSimulator, type CircuitJson } from 'lgcell2-core';
import {
  preprocessProjectText,
  type ParseProjectResult,
  type ProjectFileParser,
} from './project-file-parser';
import { toSimulatorError } from './simulationService';

/** core が throw した値が、文字列のコードを持つか（持たない値は WASM のトラップなど） */
function hasErrorCode(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    typeof (e as { code: unknown }).code === 'string'
  );
}

/** core の json エラーの行（1 始まり）。SimulatorError には足さず、同じ例外から直接読む */
function errorLine(e: unknown): number | null {
  if (typeof e === 'object' && e !== null && 'line' in e) {
    const line = (e as { line: unknown }).line;
    if (typeof line === 'number') return line;
  }
  return null;
}

/**
 * ProjectFileParserImpl — WasmSimulator.fromJson で構築してみて、形の検査を core に任せる本番の実装。
 * コード json（構文・スキーマ・旧スキーマ・必須フィールドの欠落・defs のキーの重複）だけを拒否し、
 * それ以外のコード（回路の問題）は読み込んで既存の検証に任せる
 */
export class ProjectFileParserImpl implements ProjectFileParser {
  parse(text: string): ParseProjectResult {
    const pre = preprocessProjectText(text);
    if (!pre.ok) return pre;
    try {
      // 型付きコンストラクタではなく fromJson を使う（行が得られ、defs のキーの重複も JSON.parse の前に検出できる）
      WasmSimulator.fromJson(pre.text).free();
    } catch (e) {
      if (!hasErrorCode(e)) {
        return {
          ok: false,
          error: { kind: 'unexpected', message: toSimulatorError(e).message },
        };
      }
      const error = toSimulatorError(e);
      if (error.code === 'json') {
        return {
          ok: false,
          error: { kind: 'json', message: error.message, line: errorLine(e) },
        };
      }
      // json 以外は回路の問題。デシリアライズ（形の検査）は通っているので読み込む
    }
    try {
      return { ok: true, project: JSON.parse(pre.text) as CircuitJson };
    } catch (e) {
      // core が受理して JSON.parse が拒否するテキストは想定しないが、形が判断できないので読み込まない
      return { ok: false, error: { kind: 'unexpected', message: String(e) } };
    }
  }
}
