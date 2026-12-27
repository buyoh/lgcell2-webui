import type {
  KeyCommand,
  Keymap,
  PointerGesture,
  WheelGesture,
} from '../utils/keymap';
import { describeKey, describePointer, describeWheel } from './keymap-labels';

/** ヘルプの表の 1 行（操作と入力） */
export interface HelpRow {
  label: string;
  inputs: string;
}

/** ヘルプの表 1 つ */
export interface HelpSection {
  title: string;
  rows: HelpRow[];
}

/** キーで起こす操作の見出し */
export const KEY_COMMAND_LABEL: Record<KeyCommand['kind'], string> = {
  cancel: '取り消し（編集モード → View、View では選択の解除）',
  'delete-selection': '選択の削除（モジュール、なければセル）',
  'move-selection': 'モジュールを 1 セル動かす',
  copy: 'コピー',
  paste: '貼り付け（ポインタの位置に浮かせる）',
  'select-all': '全セルを選択',
  'clear-selection': '選択の解除',
  confirm: '貼り付けの確定',
  'open-help': 'このヘルプを開く',
};

/** ポインタのジェスチャの見出し */
export const POINTER_GESTURE_LABEL: Record<PointerGesture, string> = {
  pan: 'パン',
  'rect-select': '矩形選択（View）',
  'rect-select-add': '選択に追加（View）',
};

/** ホイールのジェスチャの見出し */
export const WHEEL_GESTURE_LABEL: Record<WheelGesture, string> = {
  zoom: 'ズーム',
  pan: 'パン',
};

/** 入力どうしの区切り。修飾キーの表記（'Ctrl / ⌘'）の ' / ' と紛れないよう読点にする */
const SEPARATOR = '、';

/** 同じ見出しの入力を 1 行にまとめる（順序は最初に現れた順） */
function groupRows(entries: { label: string; input: string }[]): HelpRow[] {
  const map = new Map<string, string[]>();
  for (const { label, input } of entries) {
    const inputs = map.get(label) ?? [];
    if (!inputs.includes(input)) inputs.push(input);
    map.set(label, inputs);
  }
  return [...map].map(([label, inputs]) => ({
    label,
    inputs: inputs.join(SEPARATOR),
  }));
}

/** キーの割り当ての行。移動は 4 方向を「矢印キー」の 1 行にまとめる */
function keyRows(keymap: Keymap, kinds: KeyCommand['kind'][]): HelpRow[] {
  return groupRows(
    keymap.keys
      .filter((b) => kinds.includes(b.command.kind))
      .sort(
        (a, b) => kinds.indexOf(a.command.kind) - kinds.indexOf(b.command.kind)
      )
      .map((b) => ({
        label: KEY_COMMAND_LABEL[b.command.kind],
        input:
          b.command.kind === 'move-selection' ? '矢印キー' : describeKey(b),
      }))
  );
}

/**
 * キーマップからヘルプの表を組み立てる。キーマップ由来の行と、キーマップで変えない操作の固定の説明を並べる。
 * プリセットに割り当てのない操作の行は出さない
 */
export function buildHelpSections(keymap: Keymap): HelpSection[] {
  const view: HelpRow[] = groupRows([
    ...keymap.wheels.map((b) => ({
      label: WHEEL_GESTURE_LABEL[b.gesture],
      input: describeWheel(b),
    })),
    ...keymap.pointers
      .filter((b) => b.gesture === 'pan')
      .map((b) => ({
        label: POINTER_GESTURE_LABEL[b.gesture],
        input: describePointer(b),
      })),
  ]);

  const select: HelpRow[] = [
    ...groupRows(
      keymap.pointers
        .filter((b) => b.gesture !== 'pan')
        .map((b) => ({
          label: POINTER_GESTURE_LABEL[b.gesture],
          input: describePointer(b),
        }))
    ),
    ...keyRows(keymap, [
      'select-all',
      'clear-selection',
      'copy',
      'paste',
      'delete-selection',
      'cancel',
    ]),
    {
      label: 'マスの選択・解除（View）',
      inputs: 'マスをクリック（選択中のマスをもう一度クリックで解除）',
    },
    { label: 'UI パーツの移動（View）', inputs: 'UI パーツをドラッグ' },
    { label: 'セルのメニュー', inputs: '右クリック（View）' },
  ];

  // 浮かせている間に取り消しになるキー（cancel・delete-selection の割り当て）。固定で書くのはマウスとモード・タブだけ
  const pasteCancelKeys = keymap.keys
    .filter(
      (b) =>
        b.command.kind === 'cancel' || b.command.kind === 'delete-selection'
    )
    .map((b) => describeKey(b));
  const paste: HelpRow[] = [
    {
      label: '動かす',
      inputs: ['枠の中をドラッグ', '矢印キー'].join(SEPARATOR),
    },
    ...keyRows(keymap, ['confirm']),
    { label: '貼り付けの確定（クリック）', inputs: '枠の外をクリック' },
    {
      label: '貼り付けの取り消し',
      inputs: [...pasteCancelKeys, '右クリック', 'モード・タブの切り替え'].join(
        SEPARATOR
      ),
    },
  ];

  const modules: HelpRow[] = [
    { label: '選択', inputs: '枠線・ラベルをクリック（View・Delete）' },
    { label: '移動', inputs: '枠線・ラベルをドラッグ（View）' },
    ...keyRows(keymap, ['move-selection']),
    { label: '定義・インスタンスを開く', inputs: 'ダブルクリック' },
    { label: 'モジュールのメニュー', inputs: '右クリック' },
  ];

  const modes: HelpRow[] = [
    { label: 'モードの切り替え', inputs: 'ツールバー' },
    {
      label: 'ワイヤの追加・削除（Positive / Negative / Delete）',
      inputs: '始点のセル → 終点のセルをクリック',
    },
    {
      label: '配置（Place / UI Part / Port）',
      inputs: 'セルをクリック',
    },
  ];

  const simulation: HelpRow[] = [
    {
      label: '実行中・一時停止中は回路を編集できない',
      inputs: 'stop で停止すると編集できる',
    },
    {
      label: 'UI パーツのボタンを押す（View）',
      inputs: 'クリック（push は押している間）、フォーカスして Enter・Space',
    },
  ];

  // コンソール（タブの中の編集・操作）。キーの表示はキーマップから作る
  const consoleKeys = (kinds: KeyCommand['kind'][]) =>
    keymap.keys
      .filter((b) => kinds.includes(b.command.kind))
      .map((b) =>
        b.command.kind === 'move-selection' ? '矢印キー' : describeKey(b)
      )
      .filter((input, i, all) => all.indexOf(input) === i)
      .join(SEPARATOR);
  const consoleRows: HelpRow[] = [
    { label: 'コンソールの追加・削除', inputs: 'サイドバーの Consoles' },
    {
      label: 'モードの切り替え（編集 / 操作）',
      inputs: 'コンソールタブのヘッダー',
    },
    {
      label: '部品の追加（編集）',
      inputs: 'ヘッダーの + ボタン・+ ライト・+ ウィンドウ',
    },
    { label: '部品の選択（編集）', inputs: '部品をクリック' },
    {
      label: '部品の移動（編集）',
      inputs: ['ドラッグ', consoleKeys(['move-selection'])]
        .filter(Boolean)
        .join(SEPARATOR),
    },
    { label: '部品のリサイズ（編集）', inputs: '選択枠のハンドルをドラッグ' },
    { label: 'スナップを一時的に外す', inputs: 'Alt を押しながらドラッグ' },
    {
      label: '部品の削除（編集）',
      inputs: consoleKeys(['delete-selection']),
    },
    {
      label: '選択の解除（編集）',
      inputs: [
        consoleKeys(['cancel', 'clear-selection']),
        '何もない所をクリック',
      ]
        .filter(Boolean)
        .join(SEPARATOR),
    },
    {
      label: 'コンソールボタンを押す（操作・実行中）',
      inputs: 'クリック（push は押している間）、フォーカスして Enter・Space',
    },
  ].filter((row) => row.inputs !== '');

  const other = keyRows(keymap, ['open-help']);

  return [
    { title: '表示', rows: view },
    { title: 'モード', rows: modes },
    { title: '選択・編集', rows: select },
    { title: '貼り付け（浮かせている間）', rows: paste },
    { title: 'モジュール', rows: modules },
    { title: 'シミュレーション', rows: simulation },
    { title: 'コンソール', rows: consoleRows },
    { title: 'その他', rows: other },
  ].filter((section) => section.rows.length > 0);
}
