import type { CircuitJson, ConsoleJson } from 'lgcell2-core';
import type { ConsoleEntry, ConsoleRef } from '../types/console';

/*
 * project の `consoles`（回路 JSON のコンソールの配列）を読み書きするアダプタ。
 * ほかのモジュールは ConsoleRef と ConsoleJson だけを扱い、`consoles` に直接触らない。
 * コンソールは名前（`name`。回路の中で一意）で指す。名前が重複した project（core は拒否する。webui は作らない）では、
 * 先頭のものを指す
 */

/** 新しいコンソールのビューポート */
export const DEFAULT_CONSOLE_VIEWPORT: [number, number] = [16, 9];

/** 新しいコンソールの名前の接頭辞（`console`、`console-2`、…） */
const NAME_PREFIX = 'console';

function consolesOf(project: CircuitJson): ConsoleJson[] {
  return project.consoles ?? [];
}

/** components を配列に正規化する（生成物の型では省略可能） */
function normalize(layout: ConsoleJson): ConsoleJson {
  return layout.components ? layout : { ...layout, components: [] };
}

/** 表示名。title があればそれ（空なら name） */
export function consoleDisplayName(layout: ConsoleJson): string {
  return layout.title ? layout.title : layout.name;
}

/** コンソールの一覧（回路 JSON の順。表示順） */
export function listConsoles(project: CircuitJson): ConsoleEntry[] {
  return consolesOf(project).map((layout) => ({
    ref: { name: layout.name },
    displayName: consoleDisplayName(layout),
    layout: normalize(layout),
  }));
}

/** ref のコンソール（components は配列に正規化済み）。なければ undefined */
export function getConsole(
  project: CircuitJson,
  ref: ConsoleRef
): ConsoleJson | undefined {
  const found = consolesOf(project).find((c) => c.name === ref.name);
  return found ? normalize(found) : undefined;
}

/** ref のコンソールを layout にした project。ref がなければ project のまま。layout.name は ref に合わせる */
export function setConsole(
  project: CircuitJson,
  ref: ConsoleRef,
  layout: ConsoleJson
): CircuitJson {
  const consoles = consolesOf(project);
  const index = consoles.findIndex((c) => c.name === ref.name);
  if (index < 0) return project;
  const next = consoles.map((c, i) =>
    i === index ? { ...layout, name: ref.name } : c
  );
  return { ...project, consoles: next };
}

/** まだ使われていないコンソール名（`console`、`console-2`、…） */
export function nextConsoleName(project: CircuitJson): string {
  const used = new Set(consolesOf(project).map((c) => c.name));
  if (!used.has(NAME_PREFIX)) return NAME_PREFIX;
  for (let i = 2; ; i++) {
    const name = `${NAME_PREFIX}-${i}`;
    if (!used.has(name)) return name;
  }
}

/** 既定のコンソール（空のビューポート 16 × 9）を末尾に足す */
export function addConsole(project: CircuitJson): {
  project: CircuitJson;
  ref: ConsoleRef;
} {
  const name = nextConsoleName(project);
  const layout: ConsoleJson = {
    name,
    viewport: [...DEFAULT_CONSOLE_VIEWPORT],
    components: [],
  };
  return {
    project: { ...project, consoles: [...consolesOf(project), layout] },
    ref: { name },
  };
}

/** ref のコンソールを消す。最後の 1 つを消したら `consoles` のキーごと消す（undefined の値を残さない） */
export function removeConsole(
  project: CircuitJson,
  ref: ConsoleRef
): CircuitJson {
  const consoles = consolesOf(project);
  const index = consoles.findIndex((c) => c.name === ref.name);
  if (index < 0) return project;
  const rest = consoles.filter((_, i) => i !== index);
  if (rest.length > 0) return { ...project, consoles: rest };
  const next = { ...project };
  delete next.consoles;
  return next;
}

/** すべてのコンソールを fn で写す（改名への追従に使う）。どれも変わらなければ project のまま */
export function mapConsoles(
  project: CircuitJson,
  fn: (layout: ConsoleJson) => ConsoleJson
): CircuitJson {
  const consoles = project.consoles;
  if (!consoles || consoles.length === 0) return project;
  let changed = false;
  const next = consoles.map((c) => {
    const mapped = fn(c);
    if (mapped !== c) changed = true;
    return mapped;
  });
  return changed ? { ...project, consoles: next } : project;
}
