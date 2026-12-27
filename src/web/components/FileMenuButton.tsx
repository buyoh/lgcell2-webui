import React, { useRef, useState } from 'react';
import { Button } from './ui/Button';
import { Menu, MenuItem, MenuSeparator } from './ui/Menu';

/** ファイルメニューの開く系の項目（新規作成を含む）。続けて破棄の確認・読み込みに進む */
export type FileOpenAction = 'new' | 'file' | 'browser' | 'sample';

/** ファイルメニューの保存系の項目 */
export type FileSaveAction = 'file' | 'browser';

export interface FileMenuButtonProps {
  /** 指定すると開く系の項目を無効にし、理由を title に出す（シミュレーション中） */
  openDisabledReason?: string;
  onOpen: (action: FileOpenAction) => void;
  onSave: (action: FileSaveAction) => void;
}

/** メニューの位置（ビューポート座標） */
interface MenuPosition {
  x: number;
  y: number;
}

/**
 * FileMenuButton — ヘッダーの「ファイル」ボタンと、その直下に開くメニュー。
 * 項目の選択を親に伝えるだけで、操作の流れは持たない
 */
export function FileMenuButton({
  openDisabledReason,
  onOpen,
  onSave,
}: FileMenuButtonProps): React.ReactNode {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<MenuPosition | null>(null);
  const openDisabled = openDisabledReason !== undefined;

  const toggle = () => {
    if (menu) {
      setMenu(null);
      return;
    }
    const rect = buttonRef.current!.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom });
  };

  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={toggle}
        // メニューの外側クリックで閉じる処理（mousedown）と、ボタンのクリックで開く処理がぶつからないようにする
        onMouseDown={(e) => menu && e.stopPropagation()}
      >
        ファイル ▾
      </Button>
      {menu && (
        <Menu
          x={menu.x}
          y={menu.y}
          ariaLabel="ファイル"
          onClose={() => setMenu(null)}
        >
          <MenuItem
            onSelect={() => onOpen('new')}
            disabled={openDisabled}
            title={openDisabledReason}
          >
            新規作成
          </MenuItem>
          <MenuItem
            onSelect={() => onOpen('file')}
            disabled={openDisabled}
            title={openDisabledReason}
          >
            ファイルを開く…
          </MenuItem>
          <MenuItem
            onSelect={() => onOpen('browser')}
            disabled={openDisabled}
            title={openDisabledReason}
          >
            ブラウザから開く…
          </MenuItem>
          <MenuItem
            onSelect={() => onOpen('sample')}
            disabled={openDisabled}
            title={openDisabledReason}
          >
            サンプルを開く…
          </MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => onSave('file')}>ファイルに保存</MenuItem>
          <MenuItem onSelect={() => onSave('browser')}>
            ブラウザに保存…
          </MenuItem>
        </Menu>
      )}
    </>
  );
}
