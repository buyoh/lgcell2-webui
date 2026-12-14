import { describe, it, expect } from 'vitest';
import {
  resolveKeyCommand,
  resolvePointerGesture,
  resolveWheelGesture,
  toInputModifiers,
  type Keymap,
} from './keymap';

const NONE = { mod: false, shift: false, alt: false };

const keymap: Keymap = {
  id: 'standard',
  keys: [
    {
      match: { letter: 'c' },
      modifiers: { mod: true },
      command: { kind: 'copy' },
    },
    {
      match: { letter: 'a' },
      modifiers: { alt: true },
      command: { kind: 'clear-selection' },
    },
    { match: { key: 'Escape' }, modifiers: 'any', command: { kind: 'cancel' } },
    { match: { key: '?' }, modifiers: {}, command: { kind: 'open-help' } },
    { match: { key: 'Enter' }, modifiers: {}, command: { kind: 'confirm' } },
  ],
  pointers: [
    { button: 0, modifiers: 'any', whileSpace: true, gesture: 'pan' },
    { button: 0, modifiers: { shift: true, mod: 'any' }, gesture: 'pan' },
    { button: 0, modifiers: { mod: true }, gesture: 'rect-select-add' },
    { button: 0, modifiers: {}, gesture: 'rect-select' },
    { button: 1, modifiers: 'any', gesture: 'pan' },
  ],
  wheels: [
    { modifiers: { mod: true }, gesture: 'zoom' },
    { modifiers: { shift: 'any' }, gesture: 'pan' },
  ],
};

describe('toInputModifiers', () => {
  it('Ctrl と Cmd（meta）はどちらも mod', () => {
    const base = {
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      altKey: false,
    };
    expect(toInputModifiers({ ...base, ctrlKey: true }).mod).toBe(true);
    expect(toInputModifiers({ ...base, metaKey: true }).mod).toBe(true);
    expect(toInputModifiers(base)).toEqual(NONE);
  });
});

describe('resolveKeyCommand', () => {
  const key = (k: string, code = '') => ({ key: k, code });

  it('修飾キーは完全一致（書いていない修飾キーは押されていないこと）', () => {
    expect(
      resolveKeyCommand(keymap, key('c', 'KeyC'), { ...NONE, mod: true })
    ).toEqual({ kind: 'copy' });
    expect(resolveKeyCommand(keymap, key('c', 'KeyC'), NONE)).toBeNull();
    expect(
      resolveKeyCommand(keymap, key('C', 'KeyC'), {
        ...NONE,
        mod: true,
        shift: true,
      })
    ).toBeNull();
  });

  it("'any' は修飾キーを問わない", () => {
    expect(
      resolveKeyCommand(keymap, key('Escape'), {
        mod: true,
        shift: true,
        alt: true,
      })
    ).toEqual({ kind: 'cancel' });
  });

  it('英字は刻印（key）で照合する。AZERTY・Dvorak でも刻印どおりに効く', () => {
    // Dvorak の刻印 C は code が KeyI
    expect(
      resolveKeyCommand(keymap, key('c', 'KeyI'), { ...NONE, mod: true })
    ).toEqual({ kind: 'copy' });
    // 刻印が C 以外のキーの code が KeyC でも当てない（AZERTY の A / Q の入れ替えと同じ）
    expect(
      resolveKeyCommand(keymap, key('j', 'KeyC'), { ...NONE, mod: true })
    ).toBeNull();
    // Shift で大文字になっても当たる（Shift は修飾キーとして比べる）
    expect(
      resolveKeyCommand(keymap, key('C', 'KeyC'), { ...NONE, mod: true })
    ).toEqual({ kind: 'copy' });
  });

  it('Alt を押しているときだけ code でも照合する（macOS の Option+A は key が å になる）', () => {
    expect(
      resolveKeyCommand(keymap, key('å', 'KeyA'), { ...NONE, alt: true })
    ).toEqual({ kind: 'clear-selection' });
  });

  it('記号のキー（?）は shift を比べない。名前のあるキー（Enter）は比べる', () => {
    expect(resolveKeyCommand(keymap, key('?'), NONE)).toEqual({
      kind: 'open-help',
    });
    expect(
      resolveKeyCommand(keymap, key('?'), { ...NONE, shift: true })
    ).toEqual({
      kind: 'open-help',
    });
    expect(
      resolveKeyCommand(keymap, key('?'), { ...NONE, mod: true })
    ).toBeNull();
    expect(
      resolveKeyCommand(keymap, key('Enter'), { ...NONE, shift: true })
    ).toBeNull();
  });

  it('IME の変換中は解決しない', () => {
    expect(
      resolveKeyCommand(
        keymap,
        { key: 'Enter', code: 'Enter', isComposing: true },
        NONE
      )
    ).toBeNull();
  });
});

describe('resolvePointerGesture', () => {
  it('Space 条件付きの割り当てを先に照合する', () => {
    expect(resolvePointerGesture(keymap, 0, NONE, true)).toBe('pan');
    expect(resolvePointerGesture(keymap, 0, NONE, false)).toBe('rect-select');
  });

  it('修飾キーごとの any と完全一致', () => {
    expect(
      resolvePointerGesture(keymap, 0, { ...NONE, shift: true }, false)
    ).toBe('pan');
    expect(
      resolvePointerGesture(
        keymap,
        0,
        { ...NONE, shift: true, mod: true },
        false
      )
    ).toBe('pan');
    expect(
      resolvePointerGesture(keymap, 0, { ...NONE, mod: true }, false)
    ).toBe('rect-select-add');
    expect(
      resolvePointerGesture(keymap, 0, { ...NONE, alt: true }, false)
    ).toBeNull();
    expect(
      resolvePointerGesture(keymap, 1, { ...NONE, alt: true }, false)
    ).toBe('pan');
    expect(resolvePointerGesture(keymap, 2, NONE, false)).toBeNull();
  });
});

describe('resolveWheelGesture', () => {
  it('一致する最初の割り当て。なければ null', () => {
    expect(resolveWheelGesture(keymap, { ...NONE, mod: true })).toBe('zoom');
    expect(resolveWheelGesture(keymap, { ...NONE, shift: true })).toBe('pan');
    expect(resolveWheelGesture(keymap, NONE)).toBe('pan');
    expect(resolveWheelGesture(keymap, { ...NONE, alt: true })).toBeNull();
  });
});
