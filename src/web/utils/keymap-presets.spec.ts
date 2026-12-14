import { describe, it, expect } from 'vitest';
import { KEYMAP_PRESETS } from './keymap-presets';
import {
  KEYMAP_PRESET_IDS,
  type InputModifiers,
  type Keymap,
  type ModifierSpec,
} from './keymap';

/** 修飾キーの全組み合わせ */
const ALL_MODIFIERS: InputModifiers[] = [false, true].flatMap((mod) =>
  [false, true].flatMap((shift) =>
    [false, true].map((alt) => ({ mod, shift, alt }))
  )
);

function matches(spec: ModifierSpec, m: InputModifiers): boolean {
  if (spec === 'any') return true;
  return (['mod', 'shift', 'alt'] as const).every((k) => {
    const c = spec[k];
    return c === 'any' || (c ?? false) === m[k];
  });
}

function matchKey(b: Keymap['keys'][number]): string {
  return 'letter' in b.match
    ? `letter:${b.match.letter}`
    : `key:${b.match.key}`;
}

describe.each(KEYMAP_PRESET_IDS)('プリセット %s', (id) => {
  const keymap = KEYMAP_PRESETS[id];

  it('id が対応表のキーと一致する', () => {
    expect(keymap.id).toBe(id);
  });

  it('同じキー入力に 2 つの割り当てがない', () => {
    for (const m of ALL_MODIFIERS) {
      const seen = new Set<string>();
      for (const b of keymap.keys) {
        if (!matches(b.modifiers, m)) continue;
        const k = matchKey(b);
        expect(seen.has(k), `${k} ${JSON.stringify(m)}`).toBe(false);
        seen.add(k);
      }
    }
  });

  it('同じポインタ入力（Space の有無を含む）に 2 つの割り当てがない', () => {
    for (const m of ALL_MODIFIERS) {
      for (const space of [false, true]) {
        for (const button of [0, 1]) {
          const hits = keymap.pointers.filter(
            (b) =>
              b.button === button &&
              (b.whileSpace ?? false) === space &&
              matches(b.modifiers, m)
          );
          expect(
            hits.length,
            `${button} ${space} ${JSON.stringify(m)}`
          ).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('ホイールとパンの割り当てがある（ヘルプに必ず出す）', () => {
    expect(keymap.wheels.length).toBeGreaterThan(0);
    expect(keymap.pointers.some((b) => b.gesture === 'pan')).toBe(true);
  });
});
