import React, { useId } from 'react';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';
import { Select } from './ui/Select';
import type { Keymap, KeymapPresetId } from '../utils/keymap';
import { buildHelpSections } from './help-sections';
import { KEYMAP_PRESET_LABEL } from './keymap-labels';
import styles from './HelpDialog.module.scss';

export interface HelpDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** 表示するキーマップ（選んでいるプリセット） */
  keymap: Keymap;
  /** 選べるプリセット。1 つ以下なら選択欄を出さない */
  presetIds: readonly KeymapPresetId[];
  onPresetChange: (id: KeymapPresetId) => void;
}

/** HelpDialog — 操作方法の一覧。表はキーマップから組み立てるので、プリセットを変えると表も変わる */
export function HelpDialog({
  isOpen,
  onClose,
  keymap,
  presetIds,
  onPresetChange,
}: HelpDialogProps): React.ReactNode {
  const idPrefix = useId();
  const sections = buildHelpSections(keymap);
  return (
    <Dialog
      isOpen={isOpen}
      title="操作方法"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          閉じる
        </Button>
      }
    >
      <div className={styles.body}>
        {presetIds.length > 1 && (
          <Field label="キー割り当て">
            {({ id }) => (
              <Select
                id={id}
                value={keymap.id}
                options={presetIds.map((presetId) => ({
                  value: presetId,
                  label: KEYMAP_PRESET_LABEL[presetId],
                }))}
                onChange={onPresetChange}
              />
            )}
          </Field>
        )}
        {sections.map((section, i) => {
          const titleId = `${idPrefix}-section-${i}`;
          return (
            <section key={section.title} aria-labelledby={titleId}>
              <h3 id={titleId} className={styles.sectionTitle}>
                {section.title}
              </h3>
              <table className={styles.table} aria-labelledby={titleId}>
                <tbody>
                  {section.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{row.inputs}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })}
        <ul className={styles.notes}>
          <li>
            キー操作は、グリッドをクリックしてフォーカスしてから使えます。
          </li>
          <li>インスタンスタブ（読み取り専用）では編集できません。</li>
          <li>
            UI パーツのボタンの上では、Space+ドラッグのパンは始まりません。
          </li>
        </ul>
      </div>
    </Dialog>
  );
}
