import React, { useEffect, useRef } from 'react';
import './styles/contextMenu.scss';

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
  const menuRef = useRef<HTMLDivElement>(null);

  // メニュー外クリックで閉じる
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  // Escape で閉じる
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  // 画面端に収まるように位置調整
  const adjustedStyle: React.CSSProperties = {
    position: 'fixed',
    left: x,
    top: y,
  };

  return (
    <div className="context-menu" ref={menuRef} style={adjustedStyle}>
      <button
        className="context-menu__item"
        disabled={!hasSelection}
        onClick={() => {
          onCopy();
          onClose();
        }}
      >
        Copy
      </button>
      <button
        className="context-menu__item"
        disabled={!hasClipboard}
        onClick={() => {
          onPaste();
          onClose();
        }}
      >
        Paste
      </button>
      <hr className="context-menu__separator" />
      <button
        className="context-menu__item"
        disabled={!hasSelection}
        onClick={() => {
          onDelete();
          onClose();
        }}
      >
        Delete
      </button>
      <button
        className="context-menu__item"
        disabled={!hasSelection}
        onClick={() => {
          onDeleteWithRelated();
          onClose();
        }}
      >
        Delete with Related Wires
      </button>
    </div>
  );
}
