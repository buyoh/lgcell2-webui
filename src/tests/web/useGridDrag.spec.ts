import { act, renderHook } from '@testing-library/react';
import { useGridDrag } from '../../web/hooks/useGridDrag';

describe('useGridDrag', () => {
  it('初期状態では offset は 0,0 で dragging ではない', () => {
    const { result } = renderHook(() => useGridDrag());

    expect(result.current.offset).toEqual({ x: 0, y: 0 });
    expect(result.current.isDragging).toBe(false);
  });

  it('右クリック(button=2) の mousedown と mousemove で offset が更新される', () => {
    const { result } = renderHook(() => useGridDrag());
    const preventDefault = jest.fn();

    act(() => {
      result.current.handlers.onMouseDown({
        button: 2,
        clientX: 100,
        clientY: 120,
        preventDefault,
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 90 }));
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(result.current.offset).toEqual({ x: 20, y: 30 });
    expect(result.current.isDragging).toBe(true);
  });

  it('左クリック(button=0) の mousedown ではドラッグが開始されない', () => {
    const { result } = renderHook(() => useGridDrag());
    const preventDefault = jest.fn();

    act(() => {
      result.current.handlers.onMouseDown({
        button: 0,
        clientX: 100,
        clientY: 120,
        preventDefault,
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 90 }));
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(result.current.offset).toEqual({ x: 0, y: 0 });
    expect(result.current.isDragging).toBe(false);
  });

  it('mouseup 後は dragging が終了し、その後の mousemove で offset は変わらない', () => {
    const { result } = renderHook(() => useGridDrag());

    act(() => {
      result.current.handlers.onMouseDown({
        button: 2,
        clientX: 40,
        clientY: 50,
        preventDefault: jest.fn(),
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: 20 }));
    });

    expect(result.current.offset).toEqual({ x: 30, y: 30 });

    act(() => {
      window.dispatchEvent(new MouseEvent('mouseup'));
    });

    expect(result.current.isDragging).toBe(false);

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 0, clientY: 0 }));
    });

    expect(result.current.offset).toEqual({ x: 30, y: 30 });
  });
});
