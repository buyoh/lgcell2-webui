import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Menu, MenuItem, MenuSeparator, clampMenuPosition } from './Menu';

function renderMenu() {
  render(
    <Menu x={10} y={10} ariaLabel="テスト" onClose={vi.fn()}>
      <MenuItem disabled onSelect={vi.fn()}>
        A
      </MenuItem>
      <MenuItem onSelect={vi.fn()}>B</MenuItem>
      <MenuSeparator />
      <MenuItem onSelect={vi.fn()}>C</MenuItem>
      <MenuItem onSelect={vi.fn()}>D</MenuItem>
    </Menu>
  );
  return screen.getByRole('menu');
}

describe('Menu', () => {
  it('表示時に最初の有効な項目にフォーカスがある（無効な項目は飛ばす）', () => {
    renderMenu();
    expect(screen.getByRole('menuitem', { name: 'B' })).toHaveFocus();
  });

  it('↑ / ↓ で有効な項目間を循環し、Home / End で先頭 / 末尾へ移る', () => {
    const menu = renderMenu();
    const b = screen.getByRole('menuitem', { name: 'B' });
    const d = screen.getByRole('menuitem', { name: 'D' });

    fireEvent.keyDown(menu, { key: 'End' });
    expect(d).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(b).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(d).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(b).toHaveFocus();
  });

  it('項目を選択すると onSelect の後に onClose が呼ばれる', () => {
    const calls: string[] = [];
    render(
      <Menu x={0} y={0} ariaLabel="テスト" onClose={() => calls.push('close')}>
        <MenuItem onSelect={() => calls.push('select')}>A</MenuItem>
      </Menu>
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'A' }));
    expect(calls).toEqual(['select', 'close']);
  });
});

describe('clampMenuPosition', () => {
  const viewport = { width: 800, height: 600 };
  const menu = { width: 200, height: 100 };

  it('画面内に収まる位置はそのまま返す', () => {
    expect(clampMenuPosition({ x: 100, y: 50 }, menu, viewport, 4)).toEqual({
      left: 100,
      top: 50,
    });
  });

  it('右下端を超える位置は画面内に収める', () => {
    expect(clampMenuPosition({ x: 790, y: 590 }, menu, viewport, 4)).toEqual({
      left: 596,
      top: 496,
    });
  });

  it('メニューが画面より大きい場合は左上の余白に合わせる', () => {
    expect(
      clampMenuPosition(
        { x: 100, y: 100 },
        { width: 900, height: 700 },
        viewport,
        4
      )
    ).toEqual({ left: 4, top: 4 });
  });
});
