import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { InputNumber } from './InputNumber';

/** 親の state を持つ利用側を模した描画。onChange を受けて value を更新する */
function Harness({
  initial,
  min,
  max,
  onChange,
}: {
  initial: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}): React.ReactNode {
  const [value, setValue] = useState(initial);
  return (
    <InputNumber
      aria-label="値"
      value={value}
      min={min}
      max={max}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

function setup(initial = 60, min = 16, max = 256) {
  const onChange = vi.fn();
  render(<Harness initial={initial} min={min} max={max} onChange={onChange} />);
  const input = screen.getByLabelText('値') as HTMLInputElement;
  return { input, onChange };
}

describe('InputNumber', () => {
  it('範囲内の値を入力すると即時に onChange が呼ばれる', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '100' } });
    expect(onChange).toHaveBeenCalledWith(100);
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('「6」→「64」と入力しても途中で値が書き換わらず、onChange(64) が 1 回だけ呼ばれる', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '6' } });
    expect(input.value).toBe('6');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(input, { target: { value: '64' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(64);
    expect(input.value).toBe('64');
  });

  it('空にしても onChange が呼ばれず、blur で直前の値に戻る（NaN を外に出さない）', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe('60');
  });

  it('範囲外の値は blur でクランプされる', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '300' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(256);
    expect(input.value).toBe('256');
  });

  it('範囲外の値で Enter を押すとクランプされ、既定の動作（暗黙送信）が止められる', () => {
    const { input, onChange } = setup();
    fireEvent.change(input, { target: { value: '8' } });
    const notPrevented = fireEvent.keyDown(input, { key: 'Enter' });
    expect(notPrevented).toBe(false);
    expect(onChange).toHaveBeenCalledWith(16);
    expect(input.value).toBe('16');
  });

  it('範囲内の値で Enter を押しても既定の動作は止めない', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: '100' } });
    const notPrevented = fireEvent.keyDown(input, { key: 'Enter' });
    expect(notPrevented).toBe(true);
  });

  it('親が値を採用しなかった場合は、blur で表示を実際の値に戻す', () => {
    render(
      <InputNumber
        aria-label="固定"
        value={60}
        min={16}
        max={256}
        onChange={vi.fn()}
      />
    );
    const input = screen.getByLabelText('固定') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '100' } });
    fireEvent.blur(input);
    expect(input.value).toBe('60');
  });

  it('「060」のような表記は blur で正規化される', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: '060' } });
    fireEvent.blur(input);
    expect(input.value).toBe('60');
  });

  it('props の value が変わると表示が追従する', () => {
    const { rerender } = render(
      <InputNumber
        aria-label="外部"
        value={10}
        min={0}
        max={16}
        onChange={vi.fn()}
      />
    );
    rerender(
      <InputNumber
        aria-label="外部"
        value={12}
        min={0}
        max={16}
        onChange={vi.fn()}
      />
    );
    expect((screen.getByLabelText('外部') as HTMLInputElement).value).toBe(
      '12'
    );
  });

  describe("commitOn='blur'", () => {
    function setupBlur(initial = 3) {
      const onChange = vi.fn();
      render(
        <InputNumber
          aria-label="ポート数"
          value={initial}
          min={1}
          max={16}
          commitOn="blur"
          onChange={onChange}
        />
      );
      return { input: screen.getByLabelText('ポート数'), onChange };
    }

    it('入力の途中の値（3 → 12 の途中の 1）では onChange を呼ばず、blur で最後の値だけを出す', () => {
      const { input, onChange } = setupBlur();
      fireEvent.change(input, { target: { value: '1' } });
      fireEvent.change(input, { target: { value: '12' } });
      expect(onChange).not.toHaveBeenCalled();
      fireEvent.blur(input);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(12);
    });

    it('Enter でも確定し、親が採用しなければ元の値に戻る', () => {
      const { input, onChange } = setupBlur();
      fireEvent.change(input, { target: { value: '5' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onChange).toHaveBeenCalledWith(5);
      expect(input).toHaveValue(3);
    });
  });
});
