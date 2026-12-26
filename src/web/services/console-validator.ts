import type {
  CircuitJson,
  ConsoleComponentJson,
  ConsoleJson,
} from 'lgcell2-core';
import type { ConsoleProblem, ConsoleRef } from '../types/console';
import { checkComponentRect, isValidViewport } from '../utils/console-geometry';
import {
  CONSOLE_KIND_DEFS,
  describeComponent,
} from '../utils/console-kind-defs';
import { resolveTarget } from '../utils/console-targets';
import { problemMessage } from './problem-messages';

/*
 * コンソールの検証。core はコンソールを回路の構築の後で検証し、最初の 1 件しか報告しないので、
 * 編集中に部品ごとの問題を示すには足りない。core の制約と同じ内容を webui で検証し、すべての問題を列挙する。
 * 順序は core の報告順（名前 → 名前の一意性 → 全コンソールの幾何 → 全コンソールの参照）にそろえ、
 * 先頭の問題が core のエラーと一致するようにする（Real テストで確かめる）
 */

const INSTANCE_NOT_FOUND = '参照先のインスタンスが見つかりません';
const LIGHT_INSTANCE_NOT_FOUND =
  '表示に使うライトのインスタンスが見つかりません';

function problem(
  ref: ConsoleRef,
  componentIndex: number | null,
  code: string,
  text: string,
  component?: ConsoleComponentJson
): ConsoleProblem {
  const message =
    component && componentIndex !== null
      ? `${describeComponent(componentIndex, component)}: ${text}`
      : text;
  return { console: ref, componentIndex, code, message };
}

/** 種類固有の幾何の検証（登録表の validateShape）。相関のある共用体を表で引けないので switch で振り分ける */
function validateShape(c: ConsoleComponentJson): string | null {
  switch (c.type) {
    case 'button':
    case 'light':
      return null;
    case 'window':
      return CONSOLE_KIND_DEFS.window.validateShape?.(c) ?? null;
    default: {
      const exhaustive: never = c;
      return exhaustive;
    }
  }
}

/** 1 つのコンソールの幾何の問題（ビューポート → 部品ごとに矩形・収まり・種類固有の形の最初の 1 件） */
function geometryProblems(layout: ConsoleJson): ConsoleProblem[] {
  const ref = { name: layout.name };
  if (!isValidViewport(layout.viewport)) {
    // ビューポートが不正なら収まりを判定できないので、部品の幾何は検証しない
    return [
      problem(
        ref,
        null,
        'invalid-console-viewport',
        problemMessage('invalid-console-viewport', '')
      ),
    ];
  }
  return (layout.components ?? []).flatMap((c, i) => {
    const code =
      checkComponentRect(layout.viewport, c.pos, c.size) ?? validateShape(c);
    return code ? [problem(ref, i, code, problemMessage(code, ''), c)] : [];
  });
}

/** 1 つのコンソールの参照の問題（部品の配列の順。ボタンは操作の参照 → 表示に使うライト） */
function referenceProblems(
  project: CircuitJson,
  layout: ConsoleJson
): ConsoleProblem[] {
  const ref = { name: layout.name };
  return (layout.components ?? []).flatMap((c, i) => {
    if (c.type === 'window') return [];
    const found: ConsoleProblem[] = [];
    const role = c.type === 'button' ? 'button' : 'light';
    const resolved = resolveTarget(project, role, c.instance ?? '', c.target);
    if (!resolved.ok) {
      const text =
        resolved.code === 'instance-not-found'
          ? INSTANCE_NOT_FOUND
          : problemMessage(resolved.code, '');
      found.push(problem(ref, i, resolved.code, text, c));
    }
    if (c.type === 'button' && c.light) {
      const light = resolveTarget(
        project,
        'light',
        c.light.instance ?? '',
        c.light.target
      );
      if (!light.ok) {
        const code =
          light.code === 'instance-not-found'
            ? 'instance-not-found'
            : 'console-button-light-not-light';
        const text =
          code === 'instance-not-found'
            ? LIGHT_INSTANCE_NOT_FOUND
            : problemMessage(code, '');
        found.push(problem(ref, i, code, text, c));
      }
    }
    return found;
  });
}

/**
 * project のすべてのコンソールの問題を列挙する。順序は core の報告順にそろえる。
 * 参照の検証は幾何と独立なので、幾何の問題があっても行う（core は最初の 1 件しか返さないが、編集のためにすべて出す）。
 * 回路そのものの問題（ワイヤ・モジュール）は CircuitValidator の担当で、ここでは見ない
 */
export function validateConsoles(project: CircuitJson): ConsoleProblem[] {
  const consoles = project.consoles ?? [];
  const names: ConsoleProblem[] = consoles.flatMap((c) =>
    c.name === ''
      ? [
          problem(
            { name: c.name },
            null,
            'invalid-console-name',
            problemMessage('invalid-console-name', '')
          ),
        ]
      : []
  );
  const seen = new Set<string>();
  const duplicates: ConsoleProblem[] = [];
  for (const c of consoles) {
    if (c.name === '') continue;
    if (seen.has(c.name)) {
      duplicates.push(
        problem(
          { name: c.name },
          null,
          'duplicate-console-name',
          problemMessage('duplicate-console-name', '')
        )
      );
    }
    seen.add(c.name);
  }
  return [
    ...names,
    ...duplicates,
    ...consoles.flatMap(geometryProblems),
    ...consoles.flatMap((c) => referenceProblems(project, c)),
  ];
}
