import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useLatest } from '../../hooks/useLatest';
import { isRestorableFocusTarget } from './focusable';
import styles from './Menu.module.scss';

/** メニューを画面端から離す距離（px）。tokens.scss の $space-1 と同じ値 */
const VIEWPORT_MARGIN = 4;

const ENABLED_ITEM_SELECTOR = '[role="menuitem"]:not(:disabled)';

/** ビューポート座標上の点 */
interface Point {
  x: number;
  y: number;
}

/** 要素・ビューポートの大きさ */
interface Size {
  width: number;
  height: number;
}

/** 希望する位置に置いたメニューが画面からはみ出さないよう、左上の座標を補正する */
export function clampMenuPosition(
  desired: Point,
  menu: Size,
  viewport: Size,
  margin: number
): { left: number; top: number } {
  const clamp = (value: number, size: number, limit: number) =>
    Math.max(margin, Math.min(value, limit - size - margin));
  return {
    left: clamp(desired.x, menu.width, viewport.width),
    top: clamp(desired.y, menu.height, viewport.height),
  };
}

/** MenuItem から Menu を閉じるためのコンテキスト */
const MenuCloseContext = createContext<(() => void) | null>(null);

export interface MenuProps {
  /** 表示を希望する位置（ビューポート座標） */
  x: number;
  y: number;
  ariaLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Menu — 指定座標に表示するポップアップメニュー。
 * 画面内への位置補正・キーボード操作・外側クリック / Escape での close・閉じた後のフォーカス復帰を担う。
 */
export function Menu({
  x,
  y,
  ariaLabel,
  onClose,
  children,
}: MenuProps): React.ReactNode {
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useLatest(onClose);
  const [position, setPosition] = useState({ left: x, top: y });

  // 描画後にメニューの大きさを測り、画面内に収める
  useLayoutEffect(() => {
    const rect = menuRef.current!.getBoundingClientRect();
    setPosition(
      clampMenuPosition(
        { x, y },
        { width: rect.width, height: rect.height },
        { width: window.innerWidth, height: window.innerHeight },
        VIEWPORT_MARGIN
      )
    );
  }, [x, y]);

  // 表示時に最初の有効な項目へフォーカスし、閉じたら元の要素へ戻す（マウント時に 1 回）
  useEffect(() => {
    const previous = document.activeElement;
    menuRef.current!.querySelector<HTMLElement>(ENABLED_ITEM_SELECTOR)?.focus();
    return () => {
      if (isRestorableFocusTarget(previous)) previous.focus();
    };
  }, []);

  // 外側クリックと Escape で閉じる
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) onCloseRef.current();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // 項目間の移動（Escape は document のリスナーだけで扱う）
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      onCloseRef.current();
      return;
    }
    const items = Array.from(
      menuRef.current!.querySelectorAll<HTMLElement>(ENABLED_ITEM_SELECTOR)
    );
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    switch (e.key) {
      case 'ArrowDown':
        next = items[(index + 1) % items.length];
        break;
      case 'ArrowUp':
        next = items[index <= 0 ? items.length - 1 : index - 1];
        break;
      case 'Home':
        next = items[0];
        break;
      case 'End':
        next = items[items.length - 1];
        break;
      default:
        return;
    }
    e.preventDefault();
    next.focus();
  };

  return createPortal(
    <MenuCloseContext.Provider value={() => onCloseRef.current()}>
      <div
        ref={menuRef}
        role="menu"
        aria-label={ariaLabel}
        className={styles.menu}
        style={{ left: position.left, top: position.top }}
        onKeyDown={handleKeyDown}
      >
        {children}
      </div>
    </MenuCloseContext.Provider>,
    document.body
  );
}

export interface MenuItemProps {
  onSelect: () => void;
  disabled?: boolean;
  /** 補足（無効な理由など） */
  title?: string;
  /** ショートカットの表記（'Ctrl+C' など）。右端に CSS で描く */
  shortcut?: string;
  /** 文字列を直接の子として描画する（テストの getByText が button を返すようにするため） */
  children: React.ReactNode;
}

/** MenuItem — メニュー項目。選択すると onSelect を呼んでからメニューを閉じる */
export function MenuItem({
  onSelect,
  disabled,
  title,
  shortcut,
  children,
}: MenuItemProps): React.ReactNode {
  const close = useContext(MenuCloseContext);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      title={title}
      data-shortcut={shortcut}
      className={styles.item}
      onClick={() => {
        onSelect();
        close?.();
      }}
    >
      {children}
    </button>
  );
}

/** MenuSeparator — 項目の区切り線 */
export function MenuSeparator(): React.ReactNode {
  return <hr className={styles.separator} />;
}
