import type { CircuitJson } from 'lgcell2-core';
import {
  preprocessProjectText,
  type ParseProjectError,
  type ParseProjectResult,
  type ProjectFileParser,
} from '../../../web/services/project-file-parser';

/**
 * テスト用のパーサー。preprocessProjectText と JSON.parse で変換する（core の検証はしない）。
 * 拒否するテキストごとに返す ParseProjectError をまるごと指定できる。JSON.parse の例外は { kind: 'json', line: null } にする
 */
export class ProjectFileParserStub implements ProjectFileParser {
  private readonly rejections = new Map<string, ParseProjectError>();

  /** text を error で拒否する */
  rejectText(text: string, error: ParseProjectError): this {
    this.rejections.set(text, error);
    return this;
  }

  parse(text: string): ParseProjectResult {
    const rejected = this.rejections.get(text);
    if (rejected) return { ok: false, error: rejected };
    const pre = preprocessProjectText(text);
    if (!pre.ok) return pre;
    try {
      return { ok: true, project: JSON.parse(pre.text) as CircuitJson };
    } catch (e) {
      return {
        ok: false,
        error: { kind: 'json', message: String(e), line: null },
      };
    }
  }
}
