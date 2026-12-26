import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import {
  INPUT_DECIMAL_TONE_CLASS,
  InputDecimal,
  NOT_A_NUMBER_REASON,
  NOT_AN_INTEGER_REASON,
} from './InputDecimal';

/** 親の state を持つ利用側。accept が理由を返せば拒否する */
function Harness({
  initial,
  accept,
  onRejected,
  integer,
}: {
  initial: number;
  accept: (value: number) => string | null;
  onRejected: (reason: string) => void;
  integer?: boolean;
}): React.ReactNode {
  const [value, setValue] = useState(initial);
  return (
    <InputDecimal
      aria-label="値"
      value={value}
      integer={integer}
      onRejected={onRejected}
      onCommit={(next) => {
        const reason = accept(next);
        if (reason === null) setValue(next);
        return reason;
      }}
    />
  );
}

function setup(
  initial: number,
  accept: (value: number) => string | null = () => null,
  integer = false
) {
  const onRejected = vi.fn();
  const commit = vi.fn(accept);
  render(
    <Harness
      initial={initial}
      accept={commit}
      onRejected={onRejected}
      integer={integer}
    />
  );
  const input = screen.getByLabelText('値') as HTMLInputElement;
  const type = (text: string) =>
    fireEvent.change(input, { target: { value: text } });
  return { input, type, commit, onRejected };
}

describe('InputDecimal', () => {
  it('実数を Enter で確定する（.5 のような表記も受け付ける）', () => {
    const { input, type, commit } = setup(1);
    type('.5');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(commit).toHaveBeenCalledWith(0.5);
    expect(input.value).toBe('0.5');
  });

  it('数でない入力は確定せず、元の値に戻して理由を伝える', () => {
    const { input, type, commit, onRejected } = setup(2);
    type('abc');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    fireEvent.blur(input);
    expect(commit).not.toHaveBeenCalled();
    expect(onRejected).toHaveBeenCalledWith(NOT_A_NUMBER_REASON);
    expect(input.value).toBe('2');
  });

  it('呼び出し側が拒否したら元の値に戻し、理由を伝える（丸めない）', () => {
    const { input, type, onRejected } = setup(2, (v) =>
      v > 10 ? '大きすぎます' : null
    );
    type('12.5');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRejected).toHaveBeenCalledWith('大きすぎます');
    expect(input.value).toBe('2');
  });

  it('Escape で元の値に戻す', () => {
    const { input, type, commit } = setup(3);
    type('4');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('3');
    fireEvent.blur(input);
    expect(commit).not.toHaveBeenCalled();
  });

  it('integer なら小数を拒否する', () => {
    const { input, type, onRejected } = setup(0, () => null, true);
    type('1.5');
    fireEvent.blur(input);
    expect(onRejected).toHaveBeenCalledWith(NOT_AN_INTEGER_REASON);
  });

  it('tone の配色クラスがすべて定義されている', () => {
    for (const className of Object.values(INPUT_DECIMAL_TONE_CLASS)) {
      expect(className).toEqual(expect.any(String));
    }
  });
});
