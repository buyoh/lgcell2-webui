import type { CircuitJson } from 'lgcell2-core';

/** 読み込むテキストの大きさの上限（文字数）。メインスレッドの長時間の停止を避ける。展開サイズの上限とは別 */
export const MAX_PROJECT_TEXT_LENGTH = 16 * 1024 * 1024;

/**
 * 拒否の理由。parser は core の値を加工せずに返し、表示用の文言は projectLoadErrorMessage が作る。
 * json: core の構文・スキーマのエラー / too-large: 大きさの上限 / unexpected: code のない例外（WASM のトラップなど）
 */
export type ParseProjectError =
  | { kind: 'json'; message: string; line: number | null }
  | { kind: 'too-large' }
  | { kind: 'unexpected'; message: string };

/** テキストからプロジェクトへの変換の結果 */
export type ParseProjectResult =
  | { ok: true; project: CircuitJson }
  | { ok: false; error: ParseProjectError };

/** 読み込んだテキストを検証し、プロジェクトにする */
export interface ProjectFileParser {
  parse(text: string): ParseProjectResult;
}

/** 先頭の BOM。メモ帳などで保存した UTF-8 に付きうるが、serde_json も JSON.parse も受け付けない */
const BOM = '\uFEFF';

/** BOM の除去・大きさの上限など、core に渡す前の処理（Impl とスタブで共有する純粋関数） */
export function preprocessProjectText(
  text: string
): { ok: true; text: string } | { ok: false; error: ParseProjectError } {
  if (text.length > MAX_PROJECT_TEXT_LENGTH) {
    return { ok: false, error: { kind: 'too-large' } };
  }
  return { ok: true, text: text.startsWith(BOM) ? text.slice(1) : text };
}

/** 読み込みの入口（readTextFile の大きさの上限など）が ParseProjectError を Promise の reject で伝えるためのエラー */
export class ProjectLoadError extends Error {
  constructor(readonly error: ParseProjectError) {
    super(projectLoadErrorMessage(error));
    this.name = 'ProjectLoadError';
  }
}

/** 上限の表示（MiB） */
const MAX_PROJECT_TEXT_MIB = MAX_PROJECT_TEXT_LENGTH / (1024 * 1024);

/** 拒否の理由を利用者に見せる文言にする（表示の文言はここだけで作る） */
export function projectLoadErrorMessage(error: ParseProjectError): string {
  switch (error.kind) {
    case 'json': {
      // 列は出さない（core の列は行頭からのバイト数で、日本語を含む行では文字の位置とずれる）
      const where = error.line !== null ? `（${error.line} 行目）` : '';
      return `プロジェクトを読み込めません${where}: ${error.message}`;
    }
    case 'too-large':
      return `ファイルが大きすぎます（上限 ${MAX_PROJECT_TEXT_MIB} MiB）`;
    case 'unexpected':
      return `プロジェクトの検証中に予期しないエラーが起きました: ${error.message}`;
  }
}
