import type {
  KeyBinding,
  KeyCommand,
  Keymap,
  KeymapPresetId,
  ModifierSpec,
  PointerBinding,
  WheelBinding,
} from '../utils/keymap';

/** キーマップのプリセットの表示名 */
export const KEYMAP_PRESET_LABEL: Record<KeymapPresetId, string> = {
  standard: '標準（CAD 系: Unity / KiCad / FreeCAD）',
  figma: 'Figma / draw.io（トラックパッド向け）',
  blender: 'Blender（ノードエディタ）',
};

/** ショートカットの表記の環境。mac は ⌘ などの記号で、それ以外は Ctrl+ で書く */
export type KeyLabelPlatform = 'mac' | 'other';

/** 実行環境の判定（メニューのショートカットの表記に使う） */
export function currentKeyLabelPlatform(
  userAgent: string = typeof navigator === 'undefined'
    ? ''
    : navigator.userAgent
): KeyLabelPlatform {
  return /Mac|iPhone|iPad/.test(userAgent) ? 'mac' : 'other';
}

/** KeyboardEvent.key の表示名（そのまま出すと分かりにくいもの） */
const KEY_LABEL: Record<string, string | undefined> = {
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ' ': 'Space',
};

function keyName(binding: KeyBinding): string {
  const { match } = binding;
  if ('letter' in match) return match.letter.toUpperCase();
  return KEY_LABEL[match.key] ?? match.key;
}

/** 押す必要のある修飾キー（'any' や「押さない」は書かない） */
function requiredModifiers(spec: ModifierSpec): {
  mod: boolean;
  shift: boolean;
  alt: boolean;
} {
  if (spec === 'any') return { mod: false, shift: false, alt: false };
  return {
    mod: spec.mod === true,
    shift: spec.shift === true,
    alt: spec.alt === true,
  };
}

function longModifierLabels(spec: ModifierSpec): string[] {
  const m = requiredModifiers(spec);
  return [
    ...(m.mod ? ['Ctrl / ⌘'] : []),
    ...(m.shift ? ['Shift'] : []),
    ...(m.alt ? ['Alt'] : []),
  ];
}

/**
 * キー割り当ての表記。
 * long（ヘルプ）: 'Ctrl / ⌘ + C'。short（メニュー）: mac は '⌘C'、それ以外は 'Ctrl+C'
 */
export function describeKey(
  binding: KeyBinding,
  style: 'long' | 'short' = 'long',
  platform: KeyLabelPlatform = 'other'
): string {
  const key = keyName(binding);
  if (style === 'long') {
    return [...longModifierLabels(binding.modifiers), key].join(' + ');
  }
  const m = requiredModifiers(binding.modifiers);
  if (platform === 'mac') {
    return `${m.alt ? '⌥' : ''}${m.shift ? '⇧' : ''}${m.mod ? '⌘' : ''}${key}`;
  }
  return [
    ...(m.mod ? ['Ctrl'] : []),
    ...(m.shift ? ['Shift'] : []),
    ...(m.alt ? ['Alt'] : []),
    key,
  ].join('+');
}

/** ポインタの割り当ての表記（'Shift + 左ドラッグ'、'Space + 左ドラッグ'、'中ボタンドラッグ'） */
export function describePointer(binding: PointerBinding): string {
  const button = binding.button === 0 ? '左ドラッグ' : '中ボタンドラッグ';
  return [
    ...(binding.whileSpace ? ['Space'] : []),
    ...longModifierLabels(binding.modifiers),
    button,
  ].join(' + ');
}

/** ホイールの割り当ての表記（'ホイール'、'Ctrl / ⌘ + ホイール（ピンチ）'） */
export function describeWheel(binding: WheelBinding): string {
  const modifiers = longModifierLabels(binding.modifiers);
  if (modifiers.length === 0) return 'ホイール';
  return [...modifiers, 'ホイール（ピンチ）'].join(' + ');
}

/** コマンドの種類に割り当てた最初のキーの短い表記（メニューのショートカット）。なければ undefined */
export function shortcutOf(
  keymap: Keymap,
  kind: KeyCommand['kind'],
  platform: KeyLabelPlatform = 'other'
): string | undefined {
  const binding = keymap.keys.find((b) => b.command.kind === kind);
  return binding ? describeKey(binding, 'short', platform) : undefined;
}
