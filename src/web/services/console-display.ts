import type { CircuitJson, ConsoleJson } from 'lgcell2-core';
import type {
  ButtonKind,
  ButtonRef,
  ButtonStateMap,
  ConsoleMode,
  SimulationStatus,
} from '../types/circuit';
import { buttonKey } from '../types/circuit';
import type { ConsoleProblem, ConsoleTarget } from '../types/console';
import { color3Of, type Color3Index } from '../utils/color3-light';
import { resolveTarget } from '../utils/console-targets';
import { cellRefKey, targetCells } from './panel-values';

/*
 * コンソール部品の表示（点灯・色・押せるか・問題）を求める。描画（ConsoleView）は結果を描くだけにする。
 * 参照先は project から解決する（停止中も編集・描画するため getConsoles() は使わない）
 */

/** 部品の灯り。binary は cell_light・ボタンの値（on が null なら値なし）、color3 は cell_color3_light の色 */
export type ConsoleLamp =
  | { type: 'binary'; on: boolean | null }
  | { type: 'color3'; index: Color3Index | null };

/** ボタンを押せるか。押せないなら理由（title・aria-disabled に出す） */
export type ConsolePress =
  | { operable: true; ref: ButtonRef; pressed: boolean }
  | { operable: false; reason: string | null };

/** ボタン・ライト・ウィンドウに共通の表示 */
interface DisplayBase {
  /** 部品の問題の文言（なければ空） */
  problems: string[];
}

export type ConsoleComponentDisplay =
  | (DisplayBase & {
      type: 'button';
      /** 操作するボタンの種類。宙に浮いていれば null */
      buttonKind: ButtonKind | null;
      lamp: ConsoleLamp;
      press: ConsolePress;
    })
  | (DisplayBase & {
      type: 'light';
      /** 参照先が宙に浮いているか */
      dangling: boolean;
      lamp: ConsoleLamp;
    })
  | (DisplayBase & { type: 'window' });

/** 表示に使うシミュレーションの状態 */
export interface ConsoleSimulationView {
  status: SimulationStatus;
  /** 参照先のセルの値（ConsolePanelValues.cells）。停止中は null */
  cells: Map<string, boolean> | null;
  buttonStates: ButtonStateMap;
}

export const PRESS_REASON = {
  stopped: 'シミュレーションを開始すると押せます',
  stale: '開始後に追加・変更・改名されたボタンです。リセットすると押せます',
  dangling: '参照先のボタンがありません',
} as const;

function lampOf(
  target: ConsoleTarget | null,
  cells: Map<string, boolean> | null
): ConsoleLamp {
  if (target?.kind === 'cell_color3_light') {
    if (!cells) return { type: 'color3', index: null };
    const values = targetCells(target).map(([x, y]) =>
      cells.get(cellRefKey(target.instance, x, y))
    );
    if (values.some((v) => v === undefined)) {
      return { type: 'color3', index: null };
    }
    const [r, g, b] = values as boolean[];
    return { type: 'color3', index: color3Of(r, g, b) };
  }
  if (!target || !cells) return { type: 'binary', on: null };
  const [x, y] = target.target;
  return {
    type: 'binary',
    on: cells.get(cellRefKey(target.instance, x, y)) ?? null,
  };
}

function pressOf(
  target: ConsoleTarget | null,
  mode: ConsoleMode,
  sim: ConsoleSimulationView
): ConsolePress {
  // 編集モードではクリックは選択になる（押さない。理由は出さない）
  if (mode === 'edit') return { operable: false, reason: null };
  if (!target) return { operable: false, reason: PRESS_REASON.dangling };
  if (sim.status === 'stopped') {
    return { operable: false, reason: PRESS_REASON.stopped };
  }
  const [x, y] = target.target;
  const state = sim.buttonStates.get(buttonKey(target.instance, x, y));
  // シミュレータにない・種類が違う（開始後にボタンの種類を置き換えた）ボタンは、古い種類の挙動で押さない
  if (!state || state.kind !== target.kind) {
    return { operable: false, reason: PRESS_REASON.stale };
  }
  return {
    operable: true,
    ref: { instance: target.instance, pos: { x, y } },
    pressed: state.value,
  };
}

/**
 * レイアウトの部品ごとの表示。ボタンの色は light があればそのライトの表示、なければ操作するボタンのセルの値
 */
export function consoleDisplays(
  project: CircuitJson,
  layout: ConsoleJson,
  problems: readonly ConsoleProblem[],
  mode: ConsoleMode,
  sim: ConsoleSimulationView
): ConsoleComponentDisplay[] {
  return (layout.components ?? []).map((c, index) => {
    const own = problems
      .filter((p) => p.componentIndex === index)
      .map((p) => p.message);
    if (c.type === 'window') return { type: 'window', problems: own };
    if (c.type === 'light') {
      const resolved = resolveTarget(
        project,
        'light',
        c.instance ?? '',
        c.target
      );
      const target = resolved.ok ? resolved.target : null;
      return {
        type: 'light',
        dangling: target === null,
        lamp: lampOf(target, sim.cells),
        problems: own,
      };
    }
    const resolved = resolveTarget(
      project,
      'button',
      c.instance ?? '',
      c.target
    );
    const target = resolved.ok ? resolved.target : null;
    let lamp = lampOf(target, sim.cells);
    if (c.light) {
      const light = resolveTarget(
        project,
        'light',
        c.light.instance ?? '',
        c.light.target
      );
      lamp = lampOf(light.ok ? light.target : null, sim.cells);
    }
    return {
      type: 'button',
      buttonKind: target ? (target.kind as ButtonKind) : null,
      lamp,
      press: pressOf(target, mode, sim),
      problems: own,
    };
  });
}
