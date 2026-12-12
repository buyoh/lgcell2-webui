import React from 'react';
import { Menu, MenuItem, MenuSeparator } from './ui/Menu';

export interface ContextMenuProps {
  /** メニュー表示位置（ビューポート座標） */
  x: number;
  y: number;
  /** 選択セルが存在するか */
  hasSelection: boolean;
  /** クリップボードにデータがあるか */
  hasClipboard: boolean;
  /** 操作コールバック */
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onDeleteWithRelated: () => void;
  onClose: () => void;
}

/** ContextMenu — 右クリックで表示されるコンテキストメニューコンポーネント */
export function ContextMenu({
  x,
  y,
  hasSelection,
  hasClipboard,
  onCopy,
  onPaste,
  onDelete,
  onDeleteWithRelated,
  onClose,
}: ContextMenuProps): React.ReactNode {
  return (
    <Menu x={x} y={y} ariaLabel="セル操作" onClose={onClose}>
      <MenuItem disabled={!hasSelection} onSelect={onCopy}>
        Copy
      </MenuItem>
      <MenuItem disabled={!hasClipboard} onSelect={onPaste}>
        Paste
      </MenuItem>
      <MenuSeparator />
      <MenuItem disabled={!hasSelection} onSelect={onDelete}>
        Delete
      </MenuItem>
      <MenuItem disabled={!hasSelection} onSelect={onDeleteWithRelated}>
        Delete with Related Wires
      </MenuItem>
    </Menu>
  );
}
