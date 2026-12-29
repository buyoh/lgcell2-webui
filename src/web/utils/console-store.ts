import type { CircuitJson, ConsoleJson } from 'lgcell2-core';
import type { ConsoleEntry, ConsoleRef } from '../types/console';

/*
 * project の `consoles`（回路 JSON のコンソールの配列）を読み書きするアダプタ。
 * ほかのモジュールは ConsoleRef と ConsoleJson だけを扱い、`consoles` に直接触らない。
 * コンソールは名前（`name`。回路の中で一意）で指す。名前が重複した project（core は拒否する。webui は作らない）は、
 * 読み込み時に付け直す（normalizeConsoleNames）ので、store に重複は入らない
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

/** used にない名前。base が使われていなければ base、使われていれば `base-2` から順に */
function uniqueConsoleName(base: string, used: ReadonlySet<string>): string {
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) {
    const name = `${base}-${i}`;
    if (!used.has(name)) return name;
  }
}

/** まだ使われていないコンソール名（`console`、`console-2`、…） */
export function nextConsoleName(project: CircuitJson): string {
  return uniqueConsoleName(
    NAME_PREFIX,
    new Set(consolesOf(project).map((c) => c.name))
  );
}

/** 付け直したコンソール名（from は元の名前。空の名前は ''） */
export interface ConsoleRename {
  from: string;
  to: string;
}

/**
 * 重複したコンソール名と空のコンソール名を、一意な名前に付け直す（読み込んだプロジェクト用）。
 * 先頭から見て、初めて現れた空でない名前はそのまま残す。2 つ目以降の重複は `<name>-2`・`<name>-3`…、
 * 空の名前は `console`・`console-2`…（nextConsoleName と同じ）にする。
 * 新しい名前は、元のどの名前とも、付け直した名前とも重ならない。付け直さなければ project のまま（参照も同じ）。
 * title（表示名）は変えない
 */
export function normalizeConsoleNames(project: CircuitJson): {
  project: CircuitJson;
  renamed: ConsoleRename[];
} {
  const consoles = consolesOf(project);
  // 後ろに現れる名前も避ける（['a', 'a', 'a-2'] の 2 つ目を a-2 にしない）
  const used = new Set(consoles.map((c) => c.name));
  const kept = new Set<string>();
  const renamed: ConsoleRename[] = [];
  const next = consoles.map((c) => {
    if (c.name !== '' && !kept.has(c.name)) {
      kept.add(c.name);
      return c;
    }
    const name = uniqueConsoleName(c.name === '' ? NAME_PREFIX : c.name, used);
    used.add(name);
    renamed.push({ from: c.name, to: name });
    return { ...c, name };
  });
  if (renamed.length === 0) return { project, renamed };
  return { project: { ...project, consoles: next }, renamed };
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
