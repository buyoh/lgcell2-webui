import React from 'react';
import { cx } from '../../../lib/class-names';
import type { ControlTone } from './control-tone';
import { IconButton } from './IconButton';
import styles from './NavList.module.scss';

export type NavListVariant = 'tabs' | 'list';

/** variant → レイアウト・配色クラス */
export const NAV_LIST_VARIANT_CLASS: Record<
  NavListVariant,
  string | undefined
> = {
  tabs: styles.tabs,
  list: styles.list,
};

/** tone → 配色クラス（暗色面のサイドバー・タブか、明色面のパネルか） */
export const NAV_LIST_TONE_CLASS: Record<ControlTone, string | undefined> = {
  dark: styles.dark,
  light: styles.light,
};

export interface NavListItem {
  key: string;
  /** 選択ボタンの中身（MainBadge・名前・インジケータなど） */
  content: React.ReactNode;
  /** 削除ボタンのアクセシブルな名前に使う項目名 */
  name: string;
  current: boolean;
  onSelect: () => void;
  /** 指定すると削除ボタンを表示する */
  onRemove?: () => void;
  /** 指定すると削除ボタンを無効にし、理由を title に出す */
  removeDisabledReason?: string;
}

export interface NavListProps {
  ariaLabel: string;
  items: readonly NavListItem[];
  /** tabs: 横並びのタブバー / list: 縦並びの一覧 */
  variant: NavListVariant;
  /** 削除ボタンのラベル。`${name} を${removeLabel}` が aria-label になる */
  removeLabel: string;
  /** 削除ボタンを hover / focus 時だけ表示する */
  revealRemoveOnHover?: boolean;
  /** 配色。既定は暗色面（サイドバー・タブ） */
  tone?: ControlTone;
  className?: string;
}

/**
 * NavList — 選択できる項目の一覧。各項目は選択ボタンと、任意の削除ボタンからなる。
 * 選択ボタンと削除ボタンを兄弟に並べ、どちらもキーボードで到達できるようにする。
 * 選択中の項目は aria-current で表す（閉じるボタンを持つため ARIA の tab パターンは使わない）
 */
export function NavList({
  ariaLabel,
  items,
  variant,
  removeLabel,
  revealRemoveOnHover = false,
  tone = 'dark',
  className,
}: NavListProps): React.ReactNode {
  return (
    <nav
      aria-label={ariaLabel}
      className={cx(
        styles.nav,
        NAV_LIST_VARIANT_CLASS[variant],
        NAV_LIST_TONE_CLASS[tone],
        className
      )}
    >
      <ul className={styles.items}>
        {items.map((item) => (
          <li
            key={item.key}
            className={cx(styles.item, item.current && styles.current)}
          >
            <button
              type="button"
              className={styles.select}
              aria-current={item.current ? 'true' : undefined}
              onClick={item.onSelect}
            >
              {item.content}
            </button>
            {item.onRemove && (
              <IconButton
                label={`${item.name} を${removeLabel}`}
                icon="×"
                size="xs"
                revealOnParentHover={revealRemoveOnHover}
                onClick={item.onRemove}
                // 指定したときだけ渡す（無条件に title={undefined} を渡すと、IconButton の title（label）を消す）
                {...(item.removeDisabledReason !== undefined && {
                  disabled: true,
                  title: item.removeDisabledReason,
                })}
              />
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
