import type {
  KeyBinding,
  Keymap,
  KeymapPresetId,
  PointerBinding,
} from './keymap';

/**
 * キーマップのプリセット。全プリセット共通の部分（COMMON_*）と、プリセット固有の部分を連結して作る。
 * 現行の判定が一部の修飾キーしか見ていなかった操作（Escape・Delete・矢印・パン・矩形選択）は、
 * 挙動を変えないよう 'any' で書く
 */

const ARROWS: KeyBinding[] = [
  { key: 'ArrowUp', delta: { x: 0, y: -1 } },
  { key: 'ArrowDown', delta: { x: 0, y: 1 } },
  { key: 'ArrowLeft', delta: { x: -1, y: 0 } },
  { key: 'ArrowRight', delta: { x: 1, y: 0 } },
].map(({ key, delta }) => ({
  match: { key },
  modifiers: 'any',
  command: { kind: 'move-selection', delta },
}));

const COMMON_KEYS: KeyBinding[] = [
  { match: { key: 'Escape' }, modifiers: 'any', command: { kind: 'cancel' } },
  {
    match: { key: 'Delete' },
    modifiers: 'any',
    command: { kind: 'delete-selection' },
  },
  {
    match: { key: 'Backspace' },
    modifiers: 'any',
    command: { kind: 'delete-selection' },
  },
  ...ARROWS,
  { match: { key: 'Enter' }, modifiers: {}, command: { kind: 'confirm' } },
  {
    match: { letter: 'c' },
    modifiers: { mod: true },
    command: { kind: 'copy' },
  },
  {
    match: { letter: 'v' },
    modifiers: { mod: true },
    command: { kind: 'paste' },
  },
  {
    match: { letter: 'a' },
    modifiers: { mod: true },
    command: { kind: 'select-all' },
  },
  { match: { key: '?' }, modifiers: {}, command: { kind: 'open-help' } },
];

const COMMON_POINTERS: PointerBinding[] = [
  { button: 1, modifiers: 'any', gesture: 'pan' },
  {
    button: 0,
    modifiers: { mod: true, alt: 'any' },
    gesture: 'rect-select-add',
  },
  { button: 0, modifiers: { alt: 'any' }, gesture: 'rect-select' },
];

/** 標準（CAD 系: Unity / KiCad / FreeCAD）。現行の操作（ホイールでズーム・Shift+左ドラッグでパン）を含む */
export const STANDARD_KEYMAP: Keymap = {
  id: 'standard',
  keys: COMMON_KEYS,
  pointers: [
    // 現行は `button === 0 && shiftKey` だけを見る（Ctrl+Shift+左もパン）
    {
      button: 0,
      modifiers: { shift: true, mod: 'any', alt: 'any' },
      gesture: 'pan',
    },
    ...COMMON_POINTERS,
  ],
  wheels: [{ modifiers: 'any', gesture: 'zoom' }],
};

/** Figma / draw.io（トラックパッド向け）。ホイールでパン、Ctrl/⌘+ホイール（ピンチ）でズーム、Space+ドラッグでパン */
export const FIGMA_KEYMAP: Keymap = {
  id: 'figma',
  keys: COMMON_KEYS,
  pointers: [
    { button: 0, modifiers: 'any', whileSpace: true, gesture: 'pan' },
    {
      button: 0,
      modifiers: { shift: true, alt: 'any' },
      gesture: 'rect-select-add',
    },
    ...COMMON_POINTERS,
  ],
  wheels: [
    { modifiers: { mod: true, shift: 'any', alt: 'any' }, gesture: 'zoom' },
    { modifiers: { shift: 'any', alt: 'any' }, gesture: 'pan' },
  ],
};

/** Blender（ノードエディタ）。X で削除、A で全選択、Alt+A で選択の解除、Shift+左ドラッグで追加選択 */
export const BLENDER_KEYMAP: Keymap = {
  id: 'blender',
  keys: [
    ...COMMON_KEYS,
    {
      match: { letter: 'x' },
      modifiers: {},
      command: { kind: 'delete-selection' },
    },
    { match: { letter: 'a' }, modifiers: {}, command: { kind: 'select-all' } },
    {
      match: { letter: 'a' },
      modifiers: { alt: true },
      command: { kind: 'clear-selection' },
    },
  ],
  pointers: [
    {
      button: 0,
      modifiers: { shift: true, alt: 'any' },
      gesture: 'rect-select-add',
    },
    ...COMMON_POINTERS,
  ],
  wheels: [{ modifiers: 'any', gesture: 'zoom' }],
};

export const KEYMAP_PRESETS: Record<KeymapPresetId, Keymap> = {
  standard: STANDARD_KEYMAP,
  figma: FIGMA_KEYMAP,
  blender: BLENDER_KEYMAP,
};
