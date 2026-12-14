import type { Pos } from '../types/circuit';

/**
 * キーマップ（どの入力がどの操作か）のデータと、入力を操作に変換する純粋関数。
 * 「その操作がいまできるか」（モード・読み取り専用・選択）は判断しない（フック・コンテナが判断する）。
 * 表示用の文字列は持たない（components/keymap-labels.ts）
 */

/** 修飾キーごとの条件。true: 押している、false / 省略: 押していない、'any': 問わない */
export type ModifierCondition = boolean | 'any';

/**
 * 修飾キーの条件。mod は Ctrl または Cmd（`ctrlKey || metaKey`）。
 * 全体を 'any' にすると修飾キーを問わない（標準のホイール・中ボタンドラッグなど）
 */
export type ModifierSpec =
  | {
      mod?: ModifierCondition;
      shift?: ModifierCondition;
      alt?: ModifierCondition;
    }
  | 'any';

/** イベントから取り出した修飾キーの状態 */
export interface InputModifiers {
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/** キーで起こす操作 */
export type KeyCommand =
  /** 編集モードなら View に戻す。View なら選択（セル・モジュール）を解除する */
  | { kind: 'cancel' }
  /** 選択中のモジュール、なければ選択中のセルを削除する */
  | { kind: 'delete-selection' }
  | { kind: 'move-selection'; delta: Pos }
  | { kind: 'copy' }
  /**
   * 貼り付けを始める。anchor はキーマップでは持たず、useGridInteraction が最後にポインタがあったセルで埋める。
   * centered はポインタがグリッドの外だったので、anchor（表示範囲の中央）にクリップボードの中央を合わせる
   */
  | { kind: 'paste'; anchor?: Pos; centered?: boolean }
  | { kind: 'select-all' }
  /** 選択を解除する。cancel と違い、編集モードでも View に戻さない */
  | { kind: 'clear-selection' }
  /** 浮かせた貼り付けを確定する */
  | { kind: 'confirm' }
  | { kind: 'open-help' };

/**
 * キーの照合方法。
 * - letter: 英字（小文字の 'a'）。刻印（KeyboardEvent.key）で照合し、AZERTY・Dvorak でも刻印どおりに効く
 *   （ブラウザ・OS のショートカットと同じ）。Alt を押しているときだけ KeyboardEvent.code（'KeyA'）でも当てる
 *   （macOS の Option+A は key が 'å' になるため）
 * - key: それ以外（'?'・'Escape'・'Delete'・'ArrowUp' など）
 */
export type KeyMatch = { letter: string } | { key: string };

export interface KeyBinding {
  match: KeyMatch;
  modifiers: ModifierSpec;
  command: KeyCommand;
}

/** ポインタのドラッグで起こすジェスチャ */
export type PointerGesture = 'pan' | 'rect-select' | 'rect-select-add';

export interface PointerBinding {
  /** MouseEvent.button（0: 左, 1: 中） */
  button: 0 | 1;
  modifiers: ModifierSpec;
  /** Space を押している間だけ有効（Figma 型のパン） */
  whileSpace?: boolean;
  gesture: PointerGesture;
}

export type WheelGesture = 'zoom' | 'pan';

export interface WheelBinding {
  modifiers: ModifierSpec;
  gesture: WheelGesture;
}

export const KEYMAP_PRESET_IDS = ['standard', 'figma', 'blender'] as const;
export type KeymapPresetId = (typeof KEYMAP_PRESET_IDS)[number];

/** キーマップのプリセット。表示名は keymap-labels.ts の対応表で引く */
export interface Keymap {
  id: KeymapPresetId;
  keys: KeyBinding[];
  pointers: PointerBinding[];
  wheels: WheelBinding[];
}

export function isKeymapPresetId(value: unknown): value is KeymapPresetId {
  return (KEYMAP_PRESET_IDS as readonly unknown[]).includes(value);
}

/** イベントの修飾キーを取り出す（mod = ctrlKey || metaKey） */
export function toInputModifiers(e: {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): InputModifiers {
  return { mod: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey };
}

function matchCondition(
  condition: ModifierCondition | undefined,
  pressed: boolean
): boolean {
  if (condition === 'any') return true;
  return (condition ?? false) === pressed;
}

function matchModifiers(
  spec: ModifierSpec,
  m: InputModifiers,
  ignoreShift = false
): boolean {
  if (spec === 'any') return true;
  return (
    matchCondition(spec.mod, m.mod) &&
    (ignoreShift || matchCondition(spec.shift, m.shift)) &&
    matchCondition(spec.alt, m.alt)
  );
}

/** 英字・数字以外の 1 文字の印字キー（'?' など）。配列によって Shift の要否が異なるので shift を比べない */
function isSymbolKey(key: string): boolean {
  return key.length === 1 && !/[a-zA-Z0-9 ]/.test(key);
}

/** キー入力を操作に変換する。IME 変換中・割り当てがなければ null。複数当たれば先頭 */
export function resolveKeyCommand(
  keymap: Keymap,
  e: { key: string; code: string; isComposing?: boolean },
  m: InputModifiers
): KeyCommand | null {
  if (e.isComposing) return null;
  for (const binding of keymap.keys) {
    const { match } = binding;
    if ('letter' in match) {
      const byKey = e.key.toLowerCase() === match.letter;
      const byCode = m.alt && e.code === `Key${match.letter.toUpperCase()}`;
      if (!byKey && !byCode) continue;
      if (!matchModifiers(binding.modifiers, m)) continue;
    } else {
      if (match.key !== e.key) continue;
      if (!matchModifiers(binding.modifiers, m, isSymbolKey(match.key))) {
        continue;
      }
    }
    return binding.command;
  }
  return null;
}

/**
 * ボタンを押したときのジェスチャ。Space 条件付きの割り当てを先に照合する
 * （Space+左ドラッグを、ただの左ドラッグの矩形選択より優先する）
 */
export function resolvePointerGesture(
  keymap: Keymap,
  button: number,
  m: InputModifiers,
  spaceHeld: boolean
): PointerGesture | null {
  const candidates = [
    ...(spaceHeld ? keymap.pointers.filter((b) => b.whileSpace) : []),
    ...keymap.pointers.filter((b) => !b.whileSpace),
  ];
  const found = candidates.find(
    (b) => b.button === button && matchModifiers(b.modifiers, m)
  );
  return found?.gesture ?? null;
}

/** ホイールのジェスチャ。一致する割り当てがなければ null（ホイールを何にも使わない） */
export function resolveWheelGesture(
  keymap: Keymap,
  m: InputModifiers
): WheelGesture | null {
  return (
    keymap.wheels.find((b) => matchModifiers(b.modifiers, m))?.gesture ?? null
  );
}

/** Space+ドラッグの割り当てがあるか（Space の押下を追う必要があるか） */
export function usesSpaceDrag(keymap: Keymap): boolean {
  return keymap.pointers.some((b) => b.whileSpace);
}
