import { describe, it, expect } from 'vitest';
import {
  KEY_COMMAND_LABEL,
  POINTER_GESTURE_LABEL,
  WHEEL_GESTURE_LABEL,
  buildHelpSections,
} from './help-sections';
import { KEYMAP_PRESETS } from '../utils/keymap-presets';
import { KEYMAP_PRESET_LABEL } from './keymap-labels';

describe('ヘルプの見出しの対応表', () => {
  it.each([
    ['KEY_COMMAND_LABEL', KEY_COMMAND_LABEL],
    ['POINTER_GESTURE_LABEL', POINTER_GESTURE_LABEL],
    ['WHEEL_GESTURE_LABEL', WHEEL_GESTURE_LABEL],
    ['KEYMAP_PRESET_LABEL', KEYMAP_PRESET_LABEL],
  ])('%s のすべての値が空でない', (_, map) => {
    for (const [key, label] of Object.entries(map)) {
      expect(label, key).toMatch(/\S/);
    }
  });
});

describe('buildHelpSections', () => {
  it('同じ操作の複数の入力を 1 行にまとめ、移動は「矢印キー」の 1 行にする', () => {
    const rows = buildHelpSections(KEYMAP_PRESETS.standard).flatMap(
      (s) => s.rows
    );
    expect(rows.find((r) => r.label === 'パン')?.inputs).toBe(
      'Shift + 左ドラッグ、中ボタンドラッグ'
    );
    expect(
      rows.filter((r) => r.label === KEY_COMMAND_LABEL['move-selection'])
    ).toEqual([
      { label: KEY_COMMAND_LABEL['move-selection'], inputs: '矢印キー' },
    ]);
    expect(rows.find((r) => r.label === 'コピー')?.inputs).toBe('Ctrl / ⌘ + C');
  });

  it('貼り付けの取り消しのキーはキーマップから作る（Blender の X を含む）', () => {
    const row = buildHelpSections(KEYMAP_PRESETS.blender)
      .flatMap((s) => s.rows)
      .find((r) => r.label === '貼り付けの取り消し');
    expect(row?.inputs).toBe(
      'Esc、Delete、Backspace、X、右クリック、モード・タブの切り替え'
    );
  });

  it('プリセットに割り当てのない操作の行は出さない', () => {
    const labels = (id: keyof typeof KEYMAP_PRESETS) =>
      buildHelpSections(KEYMAP_PRESETS[id])
        .flatMap((s) => s.rows)
        .map((r) => r.label);
    expect(labels('standard')).not.toContain(
      KEY_COMMAND_LABEL['clear-selection']
    );
    expect(labels('blender')).toContain(KEY_COMMAND_LABEL['clear-selection']);
  });
});
