import { createStore } from 'jotai';
import {
  layoutAtom,
  splitPane,
  closePane,
  updateRatio,
  collectPanelIds,
  isSinglePane,
  removePanelFromLayout,
} from '../../web/stores/layoutAtom';
import { panelsAtom, activePanelIdAtom, createPanel } from '../../web/stores/panelAtom';
import type { LayoutNode, PaneNode, SplitNode } from '../../web/types/circuit';

describe('layoutAtom', () => {
  describe('初期値', () => {
    it('最初のパネルIDでペインが1つだけ存在する', () => {
      const store = createStore();
      const layout = store.get(layoutAtom);
      expect(layout.type).toBe('pane');
      const pane = layout as PaneNode;
      const panels = store.get(panelsAtom);
      expect(pane.panelId).toBe(panels[0].id);
    });
  });

  describe('set', () => {
    it('レイアウトを直接上書きできる', () => {
      const store = createStore();
      const newLayout: LayoutNode = {
        type: 'split',
        direction: 'horizontal',
        ratio: 0.5,
        first: { type: 'pane', panelId: 'a' },
        second: { type: 'pane', panelId: 'b' },
      };
      store.set(layoutAtom, newLayout);
      expect(store.get(layoutAtom)).toEqual(newLayout);
    });
  });
});

describe('splitPane', () => {
  it('対象ペインを SplitNode に置き換える', () => {
    const root: PaneNode = { type: 'pane', panelId: 'p1' };
    const result = splitPane(root, 'p1', 'p2', 'horizontal');
    expect(result.type).toBe('split');
    const split = result as SplitNode;
    expect(split.direction).toBe('horizontal');
    expect(split.ratio).toBe(0.5);
    expect(split.first).toEqual({ type: 'pane', panelId: 'p1' });
    expect(split.second).toEqual({ type: 'pane', panelId: 'p2' });
  });

  it('ネストされたツリーで対象ペインのみ分割する', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    const result = splitPane(root, 'p2', 'p3', 'vertical') as SplitNode;
    expect(result.first).toEqual({ type: 'pane', panelId: 'p1' });
    expect(result.second.type).toBe('split');
    const nested = result.second as SplitNode;
    expect(nested.direction).toBe('vertical');
    expect(nested.first).toEqual({ type: 'pane', panelId: 'p2' });
    expect(nested.second).toEqual({ type: 'pane', panelId: 'p3' });
  });

  it('対象が見つからない場合はツリーを変更しない', () => {
    const root: PaneNode = { type: 'pane', panelId: 'p1' };
    const result = splitPane(root, 'nonexistent', 'p2', 'horizontal');
    expect(result).toEqual(root);
  });
});

describe('closePane', () => {
  it('ルートペインを閉じると null を返す', () => {
    const root: PaneNode = { type: 'pane', panelId: 'p1' };
    expect(closePane(root, 'p1')).toBeNull();
  });

  it('SplitNode の first を閉じると second が返る', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    expect(closePane(root, 'p1')).toEqual({ type: 'pane', panelId: 'p2' });
  });

  it('SplitNode の second を閉じると first が返る', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    expect(closePane(root, 'p2')).toEqual({ type: 'pane', panelId: 'p1' });
  });

  it('ネストされたツリーでペインを閉じる', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: {
        type: 'split',
        direction: 'vertical',
        ratio: 0.3,
        first: { type: 'pane', panelId: 'p2' },
        second: { type: 'pane', panelId: 'p3' },
      },
    };
    const result = closePane(root, 'p2') as SplitNode;
    expect(result.first).toEqual({ type: 'pane', panelId: 'p1' });
    expect(result.second).toEqual({ type: 'pane', panelId: 'p3' });
  });

  it('対象が見つからない場合はツリーを変更しない', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    expect(closePane(root, 'nonexistent')).toEqual(root);
  });
});

describe('updateRatio', () => {
  it('対象ペインを含む SplitNode の ratio を更新する', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    const result = updateRatio(root, 'p1', 0.7) as SplitNode;
    expect(result.ratio).toBe(0.7);
  });

  it('ratio は 0.1 未満にならない', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    const result = updateRatio(root, 'p1', 0.01) as SplitNode;
    expect(result.ratio).toBe(0.1);
  });

  it('ratio は 0.9 を超えない', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    const result = updateRatio(root, 'p1', 0.99) as SplitNode;
    expect(result.ratio).toBe(0.9);
  });

  it('PaneNode に対しては何もしない', () => {
    const root: PaneNode = { type: 'pane', panelId: 'p1' };
    expect(updateRatio(root, 'p1', 0.7)).toEqual(root);
  });
});

describe('collectPanelIds', () => {
  it('単一ペインから1つのIDを収集する', () => {
    const root: PaneNode = { type: 'pane', panelId: 'p1' };
    expect(collectPanelIds(root)).toEqual(['p1']);
  });

  it('ネストされたツリーからすべてのIDを収集する', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: {
        type: 'split',
        direction: 'vertical',
        ratio: 0.5,
        first: { type: 'pane', panelId: 'p2' },
        second: { type: 'pane', panelId: 'p3' },
      },
    };
    expect(collectPanelIds(root)).toEqual(['p1', 'p2', 'p3']);
  });
});

describe('isSinglePane', () => {
  it('PaneNode の場合 true を返す', () => {
    expect(isSinglePane({ type: 'pane', panelId: 'p1' })).toBe(true);
  });

  it('SplitNode の場合 false を返す', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    expect(isSinglePane(root)).toBe(false);
  });
});

describe('removePanelFromLayout', () => {
  it('closePane と同じ動作をする', () => {
    const root: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    expect(removePanelFromLayout(root, 'p1')).toEqual({ type: 'pane', panelId: 'p2' });
  });
});
