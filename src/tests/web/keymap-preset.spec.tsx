import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { asCircuitPanel } from './fixtures/panels';
import { CircuitContainer } from '../../web/containers/CircuitContainer';
import { HelpContainer } from '../../web/containers/HelpContainer';
import { PreferenceSync } from '../../web/containers/PreferenceSync';
import {
  KEYMAP_PREFERENCE_KEY,
  loadKeymapPreference,
} from '../../web/hooks/use-keymap-preference';
import { keymapPresetIdAtom } from '../../web/stores/keymap-atom';
import { panelsAtom } from '../../web/stores/panelAtom';
import { failingSimulatorFactory } from './fixtures/simulator-stub';
import { CircuitValidatorStub } from './fixtures/circuit-validator-stub';
import { memoryPreferenceStorage } from './fixtures/memory-preference-storage';
import { gridHit } from './fixtures/grid-pointer';

/** jsdom には ResizeObserver がない。グリッドの大きさは 0 のまま（原点付近のセルは描かれる） */
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver =
  NoopResizeObserver as unknown as typeof ResizeObserver;

/** ページと同じ組み立て（設定の読み込みと保存・ヘルプ・エディタ） */
function renderApp(
  storage: ReturnType<typeof memoryPreferenceStorage>,
  store = createStore()
) {
  loadKeymapPreference(store, storage);
  const result = render(
    <Provider store={store}>
      <PreferenceSync storage={storage} />
      <HelpContainer />
      <CircuitContainer
        simulatorFactory={failingSimulatorFactory()}
        circuitValidator={new CircuitValidatorStub()}
      />
    </Provider>
  );
  return { store, ...result };
}

/** グリッドのコンテナ（ホイールを受ける要素） */
function grid(): Element {
  return gridHit(document).closest('[tabindex="0"]')!;
}

function wheel(init: WheelEventInit): void {
  act(() => {
    grid().dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init })
    );
  });
}

/** アクティブなパネルのセルサイズ・オフセット */
function view(store: ReturnType<typeof createStore>) {
  const [panel] = store.get(panelsAtom);
  const circuit = asCircuitPanel(panel);
  return { cellSize: circuit.cellSize, offset: circuit.viewportOffset };
}

describe('キーマップのプリセット', () => {
  it('ヘルプで Figma に変えると、ホイールでズームせずパンする。設定が保存される', () => {
    const storage = memoryPreferenceStorage();
    const { store } = renderApp(storage);
    const before = view(store);

    fireEvent.click(screen.getByRole('button', { name: 'ヘルプ' }));
    fireEvent.change(screen.getByLabelText('キー割り当て'), {
      target: { value: 'figma' },
    });
    fireEvent.click(screen.getByRole('button', { name: '閉じる' }));
    expect(storage.entries.get(KEYMAP_PREFERENCE_KEY)).toBe('figma');

    wheel({ deltaY: 40 });
    expect(view(store).cellSize).toBe(before.cellSize);
    expect(view(store).offset).toEqual({
      x: before.offset.x,
      y: before.offset.y + 40,
    });
  });

  it('保存済みのプリセットで始まる', () => {
    const storage = memoryPreferenceStorage({
      [KEYMAP_PREFERENCE_KEY]: 'blender',
    });
    const { store } = renderApp(storage);
    expect(store.get(keymapPresetIdAtom)).toBe('blender');
    // 読み込みで保存済みの値を既定値で上書きしない
    expect(storage.entries.get(KEYMAP_PREFERENCE_KEY)).toBe('blender');
  });

  it('不正な保存値なら標準になる', () => {
    const storage = memoryPreferenceStorage({
      [KEYMAP_PREFERENCE_KEY]: 'unknown',
    });
    const { store } = renderApp(storage);
    expect(store.get(keymapPresetIdAtom)).toBe('standard');
    wheel({ deltaY: -100 });
    expect(view(store).cellSize).toBe(66);
  });
});
