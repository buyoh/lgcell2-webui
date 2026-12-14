import React from 'react';
import { Menu, MenuItem, MenuSeparator } from './ui/Menu';

/** メニューの項目 1 つ */
export interface ContextMenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  /** 無効な理由など（title） */
  title?: string;
  /** ショートカットの表記 */
  shortcut?: string;
}

export interface ContextMenuProps {
  /** メニュー表示位置（ビューポート座標） */
  x: number;
  y: number;
  ariaLabel: string;
  /** 項目の組。組の間に区切り線を入れる */
  groups: ContextMenuItem[][];
  onClose: () => void;
}

/** ContextMenu — 右クリックで表示されるコンテキストメニュー。項目の組（セル用・モジュール用）を受け取る */
export function ContextMenu({
  x,
  y,
  ariaLabel,
  groups,
  onClose,
}: ContextMenuProps): React.ReactNode {
  return (
    <Menu x={x} y={y} ariaLabel={ariaLabel} onClose={onClose}>
      {groups.map((group, g) => (
        <React.Fragment key={g}>
          {g > 0 && <MenuSeparator />}
          {group.map((item) => (
            <MenuItem
              key={item.label}
              disabled={item.disabled}
              title={item.title}
              shortcut={item.shortcut}
              onSelect={item.onSelect}
            >
              {item.label}
            </MenuItem>
          ))}
        </React.Fragment>
      ))}
    </Menu>
  );
}

/** セル用の項目の組 */
export function cellMenuGroups({
  hasSelection,
  canCopy = hasSelection,
  hasClipboard,
  readOnly = false,
  shortcuts = {},
  onCopy,
  onPaste,
  onDelete,
  onDeleteWithRelated,
}: {
  /** 項目に添えるショートカットの表記 */
  shortcuts?: { copy?: string; paste?: string; delete?: string };
  hasSelection: boolean;
  /** コピーできるワイヤ（両端が選択の中）があるか。省略時は hasSelection */
  canCopy?: boolean;
  hasClipboard: boolean;
  /** 読み取り専用のパネル（インスタンスタブ）なら編集の項目を無効にする */
  readOnly?: boolean;
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onDeleteWithRelated: () => void;
}): ContextMenuItem[][] {
  return [
    [
      {
        label: 'Copy',
        disabled: !canCopy,
        // 選択はあるがコピーできるワイヤがない（無反応に見えないよう理由を出す）
        title:
          hasSelection && !canCopy ? '選択の中にワイヤがありません' : undefined,
        shortcut: shortcuts.copy,
        onSelect: onCopy,
      },
      {
        label: 'Paste',
        disabled: !hasClipboard || readOnly,
        shortcut: shortcuts.paste,
        onSelect: onPaste,
      },
    ],
    [
      {
        label: 'Delete',
        disabled: !hasSelection || readOnly,
        shortcut: shortcuts.delete,
        onSelect: onDelete,
      },
      {
        label: 'Delete with Related Wires',
        disabled: !hasSelection || readOnly,
        onSelect: onDeleteWithRelated,
      },
    ],
  ];
}

/** モジュール用の項目の組 */
export function moduleMenuGroups({
  readOnly = false,
  deleteShortcut,
  openInstanceDisabledReason,
  onOpenDef,
  onOpenInstance,
  onRename,
  onRemove,
  onRemoveWithWires,
}: {
  readOnly?: boolean;
  /** 「削除」に添えるショートカットの表記 */
  deleteShortcut?: string;
  /** インスタンスを開けない理由。null なら開ける */
  openInstanceDisabledReason: string | null;
  onOpenDef: () => void;
  onOpenInstance: () => void;
  onRename: () => void;
  onRemove: () => void;
  onRemoveWithWires: () => void;
}): ContextMenuItem[][] {
  return [
    [
      { label: '定義を開く', onSelect: onOpenDef },
      {
        label: 'インスタンスを開く',
        disabled: openInstanceDisabledReason !== null,
        title: openInstanceDisabledReason ?? undefined,
        onSelect: onOpenInstance,
      },
    ],
    [
      { label: '名前を変更', disabled: readOnly, onSelect: onRename },
      {
        label: '削除',
        disabled: readOnly,
        shortcut: deleteShortcut,
        onSelect: onRemove,
      },
      {
        label: 'ワイヤごと削除',
        disabled: readOnly,
        onSelect: onRemoveWithWires,
      },
    ],
  ];
}
