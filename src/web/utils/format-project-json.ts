import type { CircuitJson } from 'lgcell2-core';

/** 1 行に収める幅（インデントを含む文字数） */
export const PROJECT_JSON_WIDTH = 100;

/** 展開するときの 1 段のインデント */
const INDENT = '  ';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** オブジェクトの書き出すエントリ。値が undefined のキーは JSON の規則どおり落とす */
function definedEntries(value: Record<string, unknown>): [string, unknown][] {
  return Object.entries(value).filter(([, v]) => v !== undefined);
}

/** 値を 1 行で書く。`:` と `,` の後に空白、`{` の内側に空白、空は `{}` / `[]` */
function oneLine(value: unknown): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    // 配列の中の undefined は JSON.stringify と同じく null にする
    return `[${value.map((v) => oneLine(v === undefined ? null : v)).join(', ')}]`;
  }
  if (isPlainObject(value)) {
    const entries = definedEntries(value);
    if (entries.length === 0) return '{}';
    return `{ ${entries
      .map(([k, v]) => `${JSON.stringify(k)}: ${oneLine(v)}`)
      .join(', ')} }`;
  }
  // 文字列・数値・真偽値・null の書き方は JSON.stringify に任せる
  return JSON.stringify(value);
}

/**
 * indent の深さに prefix（`"key": ` など）を付けて value を書く。1 行の長さ（インデントとキーを含む）が
 * 幅以下なら 1 行、超えるならオブジェクト・配列を 1 要素 1 行に展開して再帰する
 */
function formatValue(value: unknown, indent: string, prefix: string): string {
  const line = oneLine(value);
  if (indent.length + prefix.length + line.length <= PROJECT_JSON_WIDTH) {
    return `${indent}${prefix}${line}`;
  }
  const inner = indent + INDENT;
  if (Array.isArray(value) && value.length > 0) {
    const items = value.map((v) =>
      formatValue(v === undefined ? null : v, inner, '')
    );
    return `${indent}${prefix}[\n${items.join(',\n')}\n${indent}]`;
  }
  if (isPlainObject(value)) {
    const entries = definedEntries(value);
    if (entries.length > 0) {
      const items = entries.map(([k, v]) =>
        formatValue(v, inner, `${JSON.stringify(k)}: `)
      );
      return `${indent}${prefix}{\n${items.join(',\n')}\n${indent}}`;
    }
  }
  // 展開できない値（長い文字列など）は幅を超えても 1 行のまま
  return `${indent}${prefix}${line}`;
}

/**
 * プロジェクトを保存用の JSON テキストにする。値を 1 行で書いた長さ（インデントとキーを含む）が
 * PROJECT_JSON_WIDTH 以下なら 1 行、超えるならオブジェクト・配列を 1 要素 1 行に展開して再帰する。
 * 1 行の書式は `{ "s": [0, 0], "d": [1, 0], "k": "p" }`（`:` と `,` の後に空白、`{` の内側に空白、空は `{}` / `[]`）。
 * 末尾に改行を 1 つ付ける
 */
export function formatProjectJson(project: CircuitJson): string {
  return `${formatValue(project, '', '')}\n`;
}
