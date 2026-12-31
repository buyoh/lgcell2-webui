import React from 'react';
import {
  render,
  screen,
  fireEvent,
  act,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import { ProjectSession } from '../../web/containers/ProjectSession';
import {
  ProjectFileContainer,
  PROJECT_FILE_MESSAGES,
} from '../../web/containers/ProjectFileContainer';
import { CircuitContainer } from '../../web/containers/CircuitContainer';
import { localProjectStorage } from '../../web/services/project-storage';
import { sampleSources } from '../../web/services/sample-sources';
import { toLoaders } from '../../web/services/sample-catalog-impl';
import { formatProjectJson } from '../../web/utils/format-project-json';
import { projectAtom } from '../../web/stores/projectAtom';
import {
  activePanelIdAtom,
  openCircuitTab,
  openConsoleTab,
  openInstanceTab,
  panelsAtom,
} from '../../web/stores/panelAtom';
import {
  clipboardAtom,
  selectedModuleAtom,
  viewSelectedCellsAtom,
} from '../../web/stores/selectionAtom';
import { consoleSelectionAtom } from '../../web/stores/console-selection-atom';
import { pasteSessionAtom } from '../../web/stores/paste-atom';
import { editorModeAtom } from '../../web/stores/editorAtom';
import { keymapPresetIdAtom } from '../../web/stores/keymap-atom';
import { isCircuitPanel, MAIN_CIRCUIT_REF } from '../../web/types/circuit';
import type { ClipboardData, CircuitProblem } from '../../web/types/circuit';
import { installFixedSizeResizeObserver } from './fixtures/fixed-size-resize-observer';
import { SimulatorFactoryStub } from './fixtures/simulator-stub';
import { CircuitValidatorStub } from './fixtures/circuit-validator-stub';
import { memoryPreferenceStorage } from './fixtures/memory-preference-storage';
import { memoryStorage, type MemoryStorage } from './fixtures/memory-storage';
import { TextFilePickerStub } from './fixtures/text-file-picker-stub';
import {
  TextFileDownloaderStub,
  type DownloadCall,
} from './fixtures/text-file-downloader-stub';
import { ProjectFileParserStub } from './fixtures/project-file-parser-stub';
import { createStoreProbe } from './fixtures/store-probe';
import { controlledSampleCatalog } from './fixtures/sample-catalog';
import { fireGridPointer } from './fixtures/grid-pointer';
import { EDIT_LOCK_MESSAGES } from '../../web/services/edit-lock-messages';

installFixedSizeResizeObserver();

/** 起動時のプロジェクト。定義 inv とコンソール panel を持つ */
const INITIAL_PROJECT: CircuitJson = {
  wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
  modules: [{ name: 'inv0', def: 'inv', in: [[3, 0]], out: [[4, 0]] }],
  defs: {
    inv: {
      wires: [{ s: [0, 0], d: [1, 0], k: 'n' }],
      in: [[0, 0]],
      out: [[1, 0]],
    },
  },
  consoles: [{ name: 'panel', viewport: [16, 9], components: [] }],
};

const FULL_ADDER_TEXT = '{"wires":[{"s":[0,0],"d":[1,0],"k":"p"}]}';

interface RenderOptions {
  storage?: MemoryStorage;
  getStorage?: () => Storage;
}

/** ページと同じ組み立て（ProjectSession の中にファイル操作とエディタ）。外界はすべてスタブ */
function renderApp(options: RenderOptions = {}) {
  const storageArea = options.storage ?? memoryStorage();
  const picker = new TextFilePickerStub();
  const downloader = new TextFileDownloaderStub();
  const parser = new ProjectFileParserStub();
  const samples = controlledSampleCatalog(sampleSources);
  const validator = new CircuitValidatorStub();
  const probe = createStoreProbe();
  const savedAt = new Date('2026-12-28T09:00:00.000Z');
  render(
    <ProjectSession
      initialProject={INITIAL_PROJECT}
      preferenceStorage={memoryPreferenceStorage()}
    >
      <probe.StoreProbe />
      <ProjectFileContainer
        picker={picker}
        downloader={downloader}
        storage={localProjectStorage(options.getStorage ?? (() => storageArea))}
        parser={parser}
        catalog={samples.catalog}
        now={() => savedAt}
      />
      <CircuitContainer
        simulatorFactory={new SimulatorFactoryStub()}
        circuitValidator={validator}
      />
    </ProjectSession>
  );
  return { storageArea, picker, downloader, parser, samples, validator, probe };
}

/** 非同期の読み込み（Promise の連鎖）を最後まで進める */
async function flush(): Promise<void> {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

function chooseMenu(item: string): void {
  fireEvent.click(screen.getByRole('button', { name: /ファイル/ }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
}

function expectProjectName(name: string, dirty = false): void {
  expect(
    screen.getByRole('group', {
      name: dirty ? `${name}（未保存の変更あり）` : name,
    })
  ).toBeInTheDocument();
}

function expectError(message: string): void {
  expect(
    screen
      .getAllByRole('alert')
      .some((el) => el.textContent?.includes(message)),
    `alert: ${message}`
  ).toBe(true);
}

/** プロジェクトを編集する（未保存の変更を作る） */
function edit(probe: ReturnType<typeof createStoreProbe>): void {
  act(() => {
    const project = probe.store.get(projectAtom);
    probe.store.set(projectAtom, {
      ...project,
      wires: [...project.wires, { s: [7, 7], d: [8, 7], k: 'n' }],
    });
  });
}

async function openFile(
  picker: TextFilePickerStub,
  name: string,
  text: string
): Promise<void> {
  picker.willReturn({ name, text });
  chooseMenu('ファイルを開く…');
  await flush();
}

/** サンプルを開き、ダイアログが閉じる（差し替わる）まで待つ。本体のチャンクの読み込みは大きいほど時間がかかる */
async function openSample(title: string, waitTimeout = 5000): Promise<void> {
  chooseMenu('サンプルを開く…');
  await flush();
  fireEvent.click(screen.getByRole('button', { name: new RegExp(title) }));
  await waitFor(
    () =>
      expect(
        screen.queryByRole('dialog', { name: 'サンプルを開く' })
      ).not.toBeInTheDocument(),
    { timeout: waitTimeout }
  );
}

/** ブラウザ保存の一覧の、name の行の選択ボタン（削除ボタンを除く） */
function browserEntry(list: HTMLElement, name: string): HTMLElement {
  return within(list).getByRole('button', {
    name: (accessible) =>
      accessible.startsWith(name) && !accessible.endsWith('を削除'),
  });
}

function saveToBrowser(name: string): void {
  chooseMenu('ブラウザに保存…');
  fireEvent.change(screen.getByLabelText('名前'), { target: { value: name } });
  const dialog = screen.getByRole('dialog', { name: 'ブラウザに保存' });
  fireEvent.click(within(dialog).getByRole('button', { name: /保存/ }));
}

function openFromBrowser(name: string): void {
  chooseMenu('ブラウザから開く…');
  const list = screen.getByRole('navigation', {
    name: 'ブラウザに保存したプロジェクト',
  });
  fireEvent.click(browserEntry(list, name));
}

async function startAndPauseSimulation(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'play' }));
  fireEvent.click(screen.getByRole('button', { name: 'pause' }));
  await flush();
}

/**
 * 本体が大きく、開いて描画するのに時間がかかるサンプル。
 * 全サンプルを 1 つのテストで開いていたときは、単体で約 3 秒・全体の並列実行で 5 秒（既定のタイムアウト）を超えて
 * 失敗し、止まらずに走り続けた本体が後続のテストの DOM に触って連鎖的に失敗していた。
 * サンプルごとにテストを分け、重いものだけタイムアウトを延ばす
 */
const HEAVY_SAMPLE_IDS: ReadonlySet<string> = new Set([
  'calculator',
  'life_game',
]);
const HEAVY_SAMPLE_TIMEOUT_MS = 30_000;
/** 重いサンプルの差し替えを待つ上限。テストのタイムアウトより短くし、待ちの失敗として先に止める */
const HEAVY_SAMPLE_WAIT_MS = 20_000;

type SampleEntry = (typeof sampleSources.manifest.samples)[number];

/** サンプルを開いて描画し、ファイルに保存する。保存したものと元のテキストを返す */
async function openAndSaveSample(
  entry: SampleEntry,
  waitTimeout?: number
): Promise<{ saved: DownloadCall; original: string }> {
  const { downloader } = renderApp();
  await openSample(entry.title, waitTimeout);
  expectProjectName(entry.title);
  chooseMenu('ファイルに保存');
  expect(downloader.downloads).toHaveLength(1);
  return {
    saved: downloader.downloads[0],
    original: await toLoaders(sampleSources.globbed)[entry.id](),
  };
}

describe('サンプルを開いて保存する', () => {
  const samples = sampleSources.manifest.samples;

  it('重いサンプルの指定は目録に存在する', () => {
    expect(
      [...HEAVY_SAMPLE_IDS].filter(
        (id) => !samples.some((entry) => entry.id === id)
      )
    ).toEqual([]);
  });

  it.each(samples.filter((entry) => !HEAVY_SAMPLE_IDS.has(entry.id)))(
    '$id: 開いて描画してもクラッシュせず、保存すると元の JSON と一致する',
    async (entry) => {
      const { saved, original } = await openAndSaveSample(entry);
      expect(saved.fileName).toBe(`${entry.id}.json`);
      expect(JSON.parse(saved.text)).toEqual(JSON.parse(original));
    }
  );

  it.each(samples.filter((entry) => HEAVY_SAMPLE_IDS.has(entry.id)))(
    '$id（重い）: 開いて描画してもクラッシュせず、保存すると元の JSON と一致する',
    async (entry) => {
      const { saved, original } = await openAndSaveSample(
        entry,
        HEAVY_SAMPLE_WAIT_MS
      );
      expect(saved.fileName).toBe(`${entry.id}.json`);
      expect(JSON.parse(saved.text)).toEqual(JSON.parse(original));
    },
    HEAVY_SAMPLE_TIMEOUT_MS
  );

  // 上の一致の確認が、webui が描かない部品も保存に残ることを含むための前提
  it('life_game の元の JSON は webui が描かない rand_in を含む', async () => {
    expect(await toLoaders(sampleSources.globbed).life_game()).toContain(
      'rand_in'
    );
  });
});

describe('プロジェクトの差し替え', () => {
  it('新規作成で空の回路になり、タブが Main 1 つに戻る', () => {
    const { probe } = renderApp();
    act(() => {
      const store = probe.store;
      let panels = openCircuitTab(store.get(panelsAtom), {
        main: false,
        id: 'inv',
      }).panels;
      panels = openConsoleTab(panels, { name: 'panel' }, 'edit').panels;
      const opened = openInstanceTab(panels, 'inv', ['inv0']);
      store.set(panelsAtom, opened.panels);
      store.set(activePanelIdAtom, opened.panelId);
    });
    expect(probe.store.get(panelsAtom)).toHaveLength(4);

    chooseMenu('新規作成');

    expect(probe.store.get(projectAtom)).toEqual({ wires: [] });
    const panels = probe.store.get(panelsAtom);
    expect(panels).toHaveLength(1);
    expect(isCircuitPanel(panels[0]) && panels[0].circuitRef).toEqual(
      MAIN_CIRCUIT_REF
    );
    expectProjectName('無題');
  });

  it('差し替えで、選択・浮かせた貼り付け・編集モード・コンテキストメニューが消える', async () => {
    const { probe, picker } = renderApp();
    const clipboard: ClipboardData = { cells: [{ x: 0, y: 0 }], wires: [] };
    act(() => {
      const store = probe.store;
      const panelId = store.get(activePanelIdAtom)!;
      store.set(viewSelectedCellsAtom, [{ x: 0, y: 0 }]);
      store.set(selectedModuleAtom, {
        panelId,
        index: 0,
        module: store.get(projectAtom).modules![0],
      });
      store.set(consoleSelectionAtom, { panelId, index: 0 });
    });
    fireGridPointer('contextMenu', document, 1, 0);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    act(() => {
      probe.store.set(pasteSessionAtom, {
        panelId: probe.store.get(activePanelIdAtom)!,
        clipboard,
        anchor: { x: 5, y: 5 },
        startId: 1,
      });
      probe.store.set(editorModeAtom, 'delete');
    });

    await openFile(picker, 'full_adder.json', FULL_ADDER_TEXT);

    const store = probe.store;
    expect(store.get(projectAtom)).toEqual(JSON.parse(FULL_ADDER_TEXT));
    expect(store.get(viewSelectedCellsAtom)).toEqual([]);
    expect(store.get(selectedModuleAtom)).toBeNull();
    expect(store.get(consoleSelectionAtom)).toBeNull();
    expect(store.get(pasteSessionAtom)).toBeNull();
    expect(store.get(editorModeAtom)).toBe('view');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('差し替えでクリップボードとキーマップのプリセットは残る', () => {
    const { probe } = renderApp();
    const clipboard: ClipboardData = {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
    };
    const before = probe.store;
    act(() => {
      before.set(clipboardAtom, clipboard);
      before.set(keymapPresetIdAtom, 'figma');
    });

    chooseMenu('新規作成');

    expect(probe.store).not.toBe(before);
    expect(probe.store.get(clipboardAtom)).toEqual(clipboard);
    expect(probe.store.get(keymapPresetIdAtom)).toBe('figma');
  });

  it('シミュレーション中はメニューの新規作成・開く項目が無効で、理由が title に出る。保存の項目は有効', async () => {
    renderApp();
    await startAndPauseSimulation();

    fireEvent.click(screen.getByRole('button', { name: /ファイル/ }));
    for (const item of [
      '新規作成',
      'ファイルを開く…',
      'ブラウザから開く…',
      'サンプルを開く…',
    ]) {
      const el = screen.getByRole('menuitem', { name: item });
      expect(el).toBeDisabled();
      expect(el).toHaveAttribute('title', EDIT_LOCK_MESSAGES.simulationOpen);
    }
    expect(
      screen.getByRole('menuitem', { name: 'ファイルに保存' })
    ).toBeEnabled();
    expect(
      screen.getByRole('menuitem', { name: 'ブラウザに保存…' })
    ).toBeEnabled();
  });

  it('非同期の読み込みの間にシミュレーションを開始したら、差し替えずにエラーを出す', async () => {
    const { probe, picker } = renderApp();
    const pending = picker.willWait();
    chooseMenu('ファイルを開く…');
    await startAndPauseSimulation();
    const before = probe.store;

    pending.resolve({ name: 'full_adder.json', text: FULL_ADDER_TEXT });
    await flush();

    expect(probe.store).toBe(before);
    expect(probe.store.get(projectAtom)).toBe(INITIAL_PROJECT);
    expectError(EDIT_LOCK_MESSAGES.simulationOpen);
  });

  it('ファイルの読み込み中に新規作成して編集したら、届いた古い読み込みで差し替わらない', async () => {
    // バグの再現: 新規作成で作り直された古いコンテナの読み込みが「最新」のまま残り、新しいプロジェクトを確認なしに差し替えていた
    const { probe, picker } = renderApp();
    const pending = picker.willWait();
    chooseMenu('ファイルを開く…');
    chooseMenu('新規作成');
    edit(probe);
    const edited = probe.store.get(projectAtom);

    pending.resolve({ name: 'full_adder.json', text: FULL_ADDER_TEXT });
    await flush();

    expect(probe.store.get(projectAtom)).toBe(edited);
    expectProjectName('無題', true);
  });

  it('非同期の読み込みの間に回路を編集したら、差し替えずに中止の旨を出す', async () => {
    const { probe, picker } = renderApp();
    const pending = picker.willWait();
    chooseMenu('ファイルを開く…');
    edit(probe);
    const edited = probe.store.get(projectAtom);

    pending.resolve({ name: 'full_adder.json', text: FULL_ADDER_TEXT });
    await flush();

    expect(probe.store.get(projectAtom)).toBe(edited);
    expectError(PROJECT_FILE_MESSAGES.editedDuringLoad);
  });

  it('サンプルの読み込み中にダイアログを閉じたら、届いた結果で差し替わらない', async () => {
    const { probe, samples } = renderApp();
    const body = samples.holdBody('half_adder');
    chooseMenu('サンプルを開く…');
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /半加算器/ }));
    expect(screen.getByRole('button', { name: /半加算器/ })).toHaveTextContent(
      '読み込み中…'
    );
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));

    body.resolve();
    await flush();

    expect(probe.store.get(projectAtom)).toBe(INITIAL_PROJECT);
    expectProjectName('無題');
  });
});

describe('ファイル', () => {
  it('ファイルを開くと、スタブの返したテキストで差し替わり、名前が拡張子を除いたファイル名になる', async () => {
    const { probe, picker } = renderApp();
    await openFile(picker, 'full_adder.json', FULL_ADDER_TEXT);
    expect(picker.accepts).toEqual(['.json,application/json']);
    expect(probe.store.get(projectAtom)).toEqual(JSON.parse(FULL_ADDER_TEXT));
    expectProjectName('full_adder');
  });

  it('取り消し（null）では何も変わらない', async () => {
    const { probe, picker } = renderApp();
    const before = probe.store;
    picker.willReturn(null);
    chooseMenu('ファイルを開く…');
    await flush();
    expect(probe.store).toBe(before);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('構文エラーのテキストでは、プロジェクトが変わらず、行番号つきのエラーが出る', async () => {
    const { probe, picker, parser } = renderApp();
    parser.rejectText('{"wires": [', {
      kind: 'json',
      message: 'EOF while parsing a list',
      line: 3,
    });
    await openFile(picker, 'broken.json', '{"wires": [');
    expect(probe.store.get(projectAtom)).toBe(INITIAL_PROJECT);
    expectError(
      'プロジェクトを読み込めません（3 行目）: EOF while parsing a list'
    );
  });

  it('ファイルの読み込みに失敗したらエラーが出る', async () => {
    const { probe, picker } = renderApp();
    picker.willReject(new Error('NotReadableError'));
    chooseMenu('ファイルを開く…');
    await flush();
    expect(probe.store.get(projectAtom)).toBe(INITIAL_PROJECT);
    expectError(PROJECT_FILE_MESSAGES.fileReadFailed);
  });

  it('回路の問題（json 以外）のある回路は開け、問題パネルに出る', async () => {
    const { probe, picker, validator } = renderApp();
    const problems: CircuitProblem[] = [
      {
        circuit: MAIN_CIRCUIT_REF,
        code: 'self-loop',
        message: '自己ループ',
        pos: { x: 0, y: 0 },
      },
    ];
    validator.setProblems(problems);
    const text = '{"wires":[{"s":[0,0],"d":[0,0],"k":"p"}]}';
    await openFile(picker, 'loop.json', text);
    expect(probe.store.get(projectAtom)).toEqual(JSON.parse(text));
    expect(
      await screen.findByRole('button', { name: /問題 \(1\)/ })
    ).toBeInTheDocument();
  });

  it('ファイルに保存: <名前>.json と整形済みのテキストが渡り、未保存の印が消える。新規のときは untitled.json（名前は無題のまま）', async () => {
    const { probe, picker, downloader } = renderApp();
    edit(probe);
    expectProjectName('無題', true);
    chooseMenu('ファイルに保存');
    expect(downloader.downloads).toEqual([
      {
        fileName: 'untitled.json',
        text: formatProjectJson(probe.store.get(projectAtom)),
      },
    ]);
    expectProjectName('無題');

    await openFile(picker, 'full_adder.json', FULL_ADDER_TEXT);
    chooseMenu('ファイルに保存');
    expect(downloader.downloads.at(-1)?.fileName).toBe('full_adder.json');
  });

  it('ファイルに保存しても出どころは変わらない（ファイル名に使えない文字の置き換えはダウンロードのファイル名だけ）', () => {
    const { downloader } = renderApp();
    saveToBrowser('a/b');
    chooseMenu('ファイルに保存');
    expect(downloader.downloads.at(-1)?.fileName).toBe('a_b.json');
    expectProjectName('a/b');
    chooseMenu('ブラウザに保存…');
    expect(screen.getByLabelText('名前')).toHaveValue('a/b');
  });

  it('未知のフィールドを含む JSON を開いて保存すると、そのフィールドが残る', async () => {
    const { picker, downloader } = renderApp();
    const text = '{"wires":[],"x-note":{"author":"me"}}';
    await openFile(picker, 'note.json', text);
    chooseMenu('ファイルに保存');
    expect(JSON.parse(downloader.downloads[0].text)).toEqual(JSON.parse(text));
  });
});

describe('ブラウザ保存', () => {
  it('保存 → 一覧に出る → 開く で同じ回路になる', () => {
    const { probe } = renderApp();
    edit(probe);
    const saved = probe.store.get(projectAtom);
    saveToBrowser('mine');
    expectProjectName('mine');

    chooseMenu('新規作成');
    expect(probe.store.get(projectAtom)).toEqual({ wires: [] });

    chooseMenu('ブラウザから開く…');
    const list = screen.getByRole('navigation', {
      name: 'ブラウザに保存したプロジェクト',
    });
    expect(browserEntry(list, 'mine')).toHaveTextContent(
      /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/
    );
    fireEvent.click(browserEntry(list, 'mine'));
    expect(probe.store.get(projectAtom)).toEqual(saved);
    expectProjectName('mine');
  });

  it('同じ名前では上書きの警告と「上書き保存」の文言が出て、保存すると内容が置き換わる', () => {
    const { probe } = renderApp();
    saveToBrowser('mine');
    edit(probe);

    chooseMenu('ブラウザに保存…');
    const dialog = screen.getByRole('dialog', { name: 'ブラウザに保存' });
    // 既定名は出どころの名前
    expect(screen.getByLabelText('名前')).toHaveValue('mine');
    expect(dialog).toHaveTextContent('同じ名前のプロジェクトを上書きします');
    // 前後の空白を除いた名前で比べる
    fireEvent.change(screen.getByLabelText('名前'), {
      target: { value: ' mine ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '上書き保存' }));

    const edited = probe.store.get(projectAtom);
    chooseMenu('新規作成');
    openFromBrowser('mine');
    expect(probe.store.get(projectAtom)).toEqual(edited);
  });

  it('名前が空ならボタンが無効で、理由が出る', () => {
    renderApp();
    chooseMenu('ブラウザに保存…');
    fireEvent.change(screen.getByLabelText('名前'), {
      target: { value: '  ' },
    });
    const dialog = screen.getByRole('dialog', { name: 'ブラウザに保存' });
    expect(within(dialog).getByRole('button', { name: '保存' })).toBeDisabled();
    expectError('名前を入力してください');
  });

  it('容量超過（data の書き込み）ではダイアログが開いたままエラーが出て、元の保存は壊れない', () => {
    const { probe, storageArea } = renderApp();
    saveToBrowser('mine');
    const original = probe.store.get(projectAtom);
    edit(probe);
    storageArea.quota = storageArea.usage();

    saveToBrowser('mine');

    expect(
      screen.getByRole('dialog', { name: 'ブラウザに保存' })
    ).toBeInTheDocument();
    expectError(PROJECT_FILE_MESSAGES.storageQuota);
    // 名前を変えると前の失敗の表示が消える
    fireEvent.change(screen.getByLabelText('名前'), {
      target: { value: 'mine2' },
    });
    expect(
      screen.queryByText(PROJECT_FILE_MESSAGES.storageQuota)
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    storageArea.quota = undefined;
    chooseMenu('新規作成');
    // 未保存の変更があるので確認が出る
    fireEvent.click(screen.getByRole('button', { name: '破棄して続ける' }));
    openFromBrowser('mine');
    expect(probe.store.get(projectAtom)).toEqual(original);
  });

  it('容量超過（上書きの meta の書き込みだけ）では元の data が書き戻され、元の内容で開ける', () => {
    const { probe, storageArea } = renderApp();
    act(() => probe.store.set(projectAtom, { wires: [] }));
    saveToBrowser('mine');
    const original = probe.store.get(projectAtom);
    const originalText = JSON.stringify(original);
    expect(originalText.length).toBeLessThan(100);
    // 長さの桁が増える（meta が 1 文字長くなる）ほど編集する
    act(() =>
      probe.store.set(projectAtom, {
        wires: Array.from({ length: 5 }, (_, i) => ({
          s: [i, 0] as [number, number],
          d: [i, 1] as [number, number],
          k: 'p' as const,
        })),
      })
    );
    const nextText = JSON.stringify(probe.store.get(projectAtom));
    expect(nextText.length).toBeGreaterThanOrEqual(100);
    expect(nextText.length).toBeLessThan(1000);
    // data の書き込みはちょうど収まり、meta の書き込みで超える
    storageArea.quota =
      storageArea.usage() + (nextText.length - originalText.length);

    saveToBrowser('mine');

    expectError(PROJECT_FILE_MESSAGES.storageQuota);
    expect(
      storageArea.getItem('lgcell2.project.v1.data.mine'),
      '元の data が書き戻される'
    ).toBe(originalText);
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    storageArea.quota = undefined;
    chooseMenu('新規作成');
    fireEvent.click(screen.getByRole('button', { name: '破棄して続ける' }));
    openFromBrowser('mine');
    expect(probe.store.get(projectAtom)).toEqual(original);
  });

  it('ブラウザ保存のテキストは整形されていない（JSON.stringify の結果）', () => {
    const { probe, storageArea } = renderApp();
    saveToBrowser('mine');
    expect(storageArea.getItem('lgcell2.project.v1.data.mine')).toBe(
      JSON.stringify(probe.store.get(projectAtom))
    );
  });

  it('削除は行の中の確認の後にだけ消える', () => {
    const { storageArea } = renderApp();
    saveToBrowser('mine');
    saveToBrowser('other');

    chooseMenu('ブラウザから開く…');
    fireEvent.click(screen.getByRole('button', { name: 'mine を削除' }));
    expect(storageArea.getItem('lgcell2.project.v1.meta.mine')).not.toBeNull();
    const confirm = screen.getByRole('group', { name: '削除の確認' });
    expect(confirm).toHaveTextContent('mine を削除しますか？');
    fireEvent.click(within(confirm).getByRole('button', { name: 'やめる' }));
    expect(
      screen.queryByRole('group', { name: '削除の確認' })
    ).not.toBeInTheDocument();
    expect(storageArea.getItem('lgcell2.project.v1.meta.mine')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'mine を削除' }));
    fireEvent.click(screen.getByRole('button', { name: '削除する' }));
    expect(storageArea.getItem('lgcell2.project.v1.meta.mine')).toBeNull();
    expect(storageArea.getItem('lgcell2.project.v1.data.mine')).toBeNull();
    const list = screen.getByRole('navigation', {
      name: 'ブラウザに保存したプロジェクト',
    });
    expect(() => browserEntry(list, 'mine')).toThrow();
    expect(browserEntry(list, 'other')).toBeInTheDocument();
  });

  it('別のタブで消された（data がない）スロットを開くとエラーが出て、一覧から消える', () => {
    const { storageArea } = renderApp();
    saveToBrowser('mine');
    chooseMenu('ブラウザから開く…');
    // 一覧を開いた後で、別のタブが消した
    storageArea.removeItem('lgcell2.project.v1.meta.mine');
    storageArea.removeItem('lgcell2.project.v1.data.mine');
    const list = screen.getByRole('navigation', {
      name: 'ブラウザに保存したプロジェクト',
    });
    fireEvent.click(browserEntry(list, 'mine'));
    expectError(PROJECT_FILE_MESSAGES.storageNotFound);
    expect(
      screen.getByText('ブラウザに保存したプロジェクトはありません')
    ).toBeInTheDocument();
  });

  it('保存がなければ一覧の代わりにその旨が出る', () => {
    renderApp();
    chooseMenu('ブラウザから開く…');
    expect(
      screen.getByText('ブラウザに保存したプロジェクトはありません')
    ).toBeInTheDocument();
  });

  it('保存先が使えない（getStorage が例外）ときの一覧・保存の表示', () => {
    renderApp({
      getStorage: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    chooseMenu('ブラウザから開く…');
    expectError('このブラウザでは保存できません（プライベートモードなど）');
    fireEvent.click(screen.getByRole('button', { name: '閉じる' }));

    chooseMenu('ブラウザに保存…');
    const dialog = screen.getByRole('dialog', { name: 'ブラウザに保存' });
    expectError('このブラウザでは保存できません');
    expect(within(dialog).getByRole('button', { name: '保存' })).toBeDisabled();
  });
});

describe('サンプル', () => {
  it('目録の読み込み中は「読み込み中…」が出て、解決すると一覧が目録の順に出る。選ぶと差し替わり、名前が題名になる', async () => {
    const { probe, samples } = renderApp();
    const manifest = samples.holdManifest();
    chooseMenu('サンプルを開く…');
    const dialog = screen.getByRole('dialog', { name: 'サンプルを開く' });
    expect(dialog).toHaveTextContent('読み込み中…');

    manifest.resolve();
    await flush();
    const list = within(dialog).getByRole('navigation', { name: 'サンプル' });
    const titles = within(list)
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(titles).toEqual(
      sampleSources.manifest.samples.map((s) => `${s.title}${s.description}`)
    );

    fireEvent.click(within(list).getByRole('button', { name: /全加算器/ }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'サンプルを開く' })
      ).not.toBeInTheDocument()
    );
    const text = await toLoaders(sampleSources.globbed).full_adder();
    expect(probe.store.get(projectAtom)).toEqual(JSON.parse(text));
    expectProjectName('全加算器');
    expect(
      screen.queryByRole('dialog', { name: 'サンプルを開く' })
    ).not.toBeInTheDocument();
  });

  it('目録の読み込みが reject したら、ダイアログ内に一覧を読み込めない旨が出る。閉じて開き直すと読み込み直す', async () => {
    const { samples } = renderApp();
    samples.failNextManifest();
    chooseMenu('サンプルを開く…');
    await flush();
    expectError(
      'サンプルの一覧を読み込めませんでした。ページを再読み込みしてください'
    );
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));

    chooseMenu('サンプルを開く…');
    await flush();
    expect(samples.manifestLoads).toBe(2);
    expect(
      screen.getByRole('navigation', { name: 'サンプル' })
    ).toBeInTheDocument();
  });

  it('本体のローダーが reject したらエラーが出て、ダイアログが開いたまま・プロジェクトが変わらない', async () => {
    const { probe, samples } = renderApp();
    samples.failNextBody('half_adder');
    chooseMenu('サンプルを開く…');
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /半加算器/ }));
    await flush();
    expectError(PROJECT_FILE_MESSAGES.sampleLoadFailed);
    expect(
      screen.getByRole('dialog', { name: 'サンプルを開く' })
    ).toBeInTheDocument();
    expect(probe.store.get(projectAtom)).toBe(INITIAL_PROJECT);
    // 読み込み中の表示が戻り、選び直せる
    expect(
      screen.getByRole('button', { name: /半加算器/ })
    ).not.toHaveTextContent('読み込み中…');
  });
});

describe('未保存の変更', () => {
  it('編集すると未保存の印が出る。保存・開く・新規作成の直後は出ない', async () => {
    const { probe, picker } = renderApp();
    expectProjectName('無題');
    edit(probe);
    expectProjectName('無題', true);
    saveToBrowser('mine');
    expectProjectName('mine');

    edit(probe);
    chooseMenu('新規作成');
    fireEvent.click(screen.getByRole('button', { name: '破棄して続ける' }));
    expectProjectName('無題');

    edit(probe);
    chooseMenu('ファイルを開く…');
    picker.willReturn({ name: 'full_adder.json', text: FULL_ADDER_TEXT });
    fireEvent.click(screen.getByRole('button', { name: '破棄して続ける' }));
    await flush();
    expectProjectName('full_adder');
    expect(
      screen.queryByRole('group', { name: 'full_adder（未保存の変更あり）' })
    ).not.toBeInTheDocument();
  });

  it('未保存の変更があると、新規作成・開く（3 経路）の前に確認が出る。キャンセルで何も変わらない', async () => {
    const { probe, picker } = renderApp();
    edit(probe);
    const edited = probe.store.get(projectAtom);
    for (const item of [
      '新規作成',
      'ファイルを開く…',
      'ブラウザから開く…',
      'サンプルを開く…',
    ]) {
      chooseMenu(item);
      const dialog = screen.getByRole('dialog', { name: '未保存の変更' });
      expect(dialog).toHaveTextContent(
        '保存していない変更があります。破棄して続けますか？'
      );
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'キャンセル' })
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }
    await flush();
    expect(picker.accepts).toEqual([]);
    expect(probe.store.get(projectAtom)).toBe(edited);
  });

  it('確認で「破棄して続ける」を選び、続く読み込みが失敗したら、プロジェクトは変わらない', async () => {
    const { probe, picker, parser } = renderApp();
    edit(probe);
    const edited = probe.store.get(projectAtom);
    parser.rejectText('broken', { kind: 'json', message: 'bad', line: null });
    picker.willReturn({ name: 'broken.json', text: 'broken' });
    chooseMenu('ファイルを開く…');
    fireEvent.click(screen.getByRole('button', { name: '破棄して続ける' }));
    await flush();
    expect(probe.store.get(projectAtom)).toBe(edited);
    expectError('プロジェクトを読み込めません: bad');
    expectProjectName('無題', true);
  });

  it('beforeunload は未保存の変更があるときだけ defaultPrevented になる', () => {
    const { probe } = renderApp();
    const fire = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(fire()).toBe(false);
    edit(probe);
    expect(fire()).toBe(true);
    chooseMenu('ファイルに保存');
    expect(fire()).toBe(false);
  });
});

describe('読み込んだプロジェクトの重複したコンソール名（I-1）', () => {
  /** consoles の名前だけを変えた回路 JSON のテキスト */
  function consolesText(names: string[]): string {
    return JSON.stringify({
      wires: [],
      consoles: names.map((name) => ({ name, viewport: [16, 9] })),
    });
  }

  /** サイドバーのコンソール一覧の項目名（選択ボタンの名前。削除ボタンを除く） */
  function consoleListNames(): string[] {
    const list = screen.getByRole('navigation', { name: 'コンソール一覧' });
    return within(list)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '')
      .filter((name) => !name.endsWith(' を削除'));
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('重複・空の名前を元の名前と重ならない名前に付け直し、通知（時間で閉じない）を出して未保存の状態で開く', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { probe, picker } = renderApp();
    await openFile(
      picker,
      'dup.json',
      consolesText(['a', 'a', 'a-2', '', 'console'])
    );
    expect(probe.store.get(projectAtom).consoles!.map((c) => c.name)).toEqual([
      'a',
      'a-3',
      'a-2',
      'console-2',
      'console',
    ]);
    expect(consoleListNames()).toEqual([
      'a',
      'a-3',
      'a-2',
      'console-2',
      'console',
    ]);
    expectError(
      '重複・空のコンソール名を付け直しました: a → a-3、（空） → console-2'
    );
    expectProjectName('dup', true);

    // ErrorPopup（3 秒）より長く待っても閉じない。閉じるボタンで閉じる
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    const notice = screen.getByRole('alert');
    expect(notice).toHaveTextContent('a → a-3');
    fireEvent.click(within(notice).getByRole('button', { name: '閉じる' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expectProjectName('dup', true);
  });

  it('付け直した 2 つ目のコンソールを開いて編集すると、2 つ目だけが変わる', async () => {
    const { probe, picker } = renderApp();
    await openFile(picker, 'dup.json', consolesText(['a', 'a']));
    const list = screen.getByRole('navigation', { name: 'コンソール一覧' });
    fireEvent.click(within(list).getByRole('button', { name: 'a-2' }));
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });
    const title = within(inspector).getByLabelText('表示名');
    fireEvent.change(title, { target: { value: '2 つ目' } });
    fireEvent.blur(title);
    expect(probe.store.get(projectAtom).consoles).toEqual([
      { name: 'a', viewport: [16, 9] },
      { name: 'a-2', title: '2 つ目', viewport: [16, 9], components: [] },
    ]);
  });

  it('重複のないファイルでは通知を出さず、未保存にならない', async () => {
    const { probe, picker } = renderApp();
    const text = consolesText(['a', 'b']);
    await openFile(picker, 'ok.json', text);
    expect(probe.store.get(projectAtom)).toEqual(JSON.parse(text));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expectProjectName('ok');
  });
});
