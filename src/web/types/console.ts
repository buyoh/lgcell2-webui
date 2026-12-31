import type {
  ConsoleComponentJson,
  ConsoleJson,
  ConsoleLightShapeJson,
} from 'lgcell2-core';
import type { ButtonKind } from './circuit';

/**
 * コンソールを指す webui の識別子。core のコンソール名（`consoles[].name`。回路の中で一意）そのもの。
 * project の `consoles` を読み書きするのは utils/console-store.ts だけにし、ほかのモジュールはこの参照で指す
 */
export interface ConsoleRef {
  name: string;
}

/** 2 つの ConsoleRef が同じコンソールを指すか */
export function consoleRefEquals(a: ConsoleRef, b: ConsoleRef): boolean {
  return a.name === b.name;
}

/** コンソール部品の種類。JSON の type と同じ文字列。core が種類を足すと、登録表の写像型が型エラーになる */
export type ConsoleComponentType = ConsoleComponentJson['type'];

/** 種類ごとの部品の JSON */
export type ConsoleComponentOf<T extends ConsoleComponentType> = Extract<
  ConsoleComponentJson,
  { type: T }
>;

/**
 * コンソールライトの形。JSON の shape と同じ文字列。core が形を足すと、表示名の表（Record）と図形の switch が型エラーになる。
 * 一覧（CONSOLE_LIGHT_SHAPES）は型で網羅を確かめないので、合わせて手で足す
 */
export type ConsoleLightShape = ConsoleLightShapeJson;

/** 一覧に出すコンソール */
export interface ConsoleEntry {
  ref: ConsoleRef;
  /** 表示名。title があればそれ（空なら name）。core の仕様の推奨どおり */
  displayName: string;
  layout: ConsoleJson;
}

/** 参照先の表示コンポーネントの種類 */
export type ConsoleLightKind = 'cell_light' | 'cell_color3_light';

/** 参照先の種類。light は core の WasmOutputKind のうち tester を除いたもの */
export type ConsoleTargetKind = ButtonKind | ConsoleLightKind;

/** 参照先（回路のボタン・表示コンポーネント）。K で種類を絞れる（ボタンの参照先は ButtonKind） */
export interface ConsoleTarget<
  K extends ConsoleTargetKind = ConsoleTargetKind,
> {
  /** インスタンスパス（'/' 区切り）。空文字列はルート */
  instance: string;
  /** 定義のローカル座標（cell_color3_light は左上 = R 端子） */
  target: [number, number];
  kind: K;
}

/** コンソールの問題 1 件 */
export interface ConsoleProblem {
  console: ConsoleRef;
  /** components の添字。コンソール全体（名前・ビューポート）の問題なら null */
  componentIndex: number | null;
  /** core のエラーコード（invalid-console-viewport など） */
  code: string;
  /** 表示用の日本語メッセージ（部品の種類と添字を含む） */
  message: string;
}
