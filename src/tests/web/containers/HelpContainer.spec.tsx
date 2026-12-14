import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { HelpContainer } from '../../../web/containers/HelpContainer';
import { helpOpenAtom } from '../../../web/stores/help-atom';
import { keymapPresetIdAtom } from '../../../web/stores/keymap-atom';

function renderHelp(store = createStore()) {
  render(
    <Provider store={store}>
      <HelpContainer />
    </Provider>
  );
  return store;
}

/** 見出し（th）の行の入力（td） */
function inputsOf(label: string): string {
  const header = screen.getByRole('rowheader', { name: label });
  return within(header.closest('tr')!).getByRole('cell').textContent ?? '';
}

describe('HelpContainer', () => {
  it('ヘルプボタンで「操作方法」を開き、閉じるボタン・Escape で閉じる', () => {
    const store = renderHelp();
    fireEvent.click(screen.getByRole('button', { name: 'ヘルプ' }));
    expect(screen.getByRole('dialog', { name: '操作方法' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: '閉じる' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'ヘルプ' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.get(helpOpenAtom)).toBe(false);
  });

  it('標準のプリセットの操作を表で出す', () => {
    renderHelp();
    fireEvent.click(screen.getByRole('button', { name: 'ヘルプ' }));
    expect(inputsOf('パン')).toBe('Shift + 左ドラッグ、中ボタンドラッグ');
    expect(inputsOf('ズーム')).toBe('ホイール');
    expect(inputsOf('コピー')).toBe('Ctrl / ⌘ + C');
    expect(inputsOf('動かす')).toBe('枠の中をドラッグ、矢印キー');
  });

  it('プリセットを変えると表が変わる', () => {
    const store = renderHelp();
    fireEvent.click(screen.getByRole('button', { name: 'ヘルプ' }));
    fireEvent.change(screen.getByLabelText('キー割り当て'), {
      target: { value: 'figma' },
    });
    expect(store.get(keymapPresetIdAtom)).toBe('figma');
    expect(inputsOf('パン')).toBe(
      'ホイール、Space + 左ドラッグ、中ボタンドラッグ'
    );
    expect(inputsOf('ズーム')).toBe('Ctrl / ⌘ + ホイール（ピンチ）');
  });
});
