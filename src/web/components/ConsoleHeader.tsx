import React from 'react';
import type { ConsoleMode } from '../types/circuit';
import type { ConsoleComponentType } from '../types/console';
import {
  CONSOLE_COMPONENT_TYPES,
  CONSOLE_KIND_DEFS,
} from '../utils/console-kind-defs';
import { SNAP_STEPS, type SnapStep } from '../utils/console-geometry';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Select } from './ui/Select';
import { ToggleGroup } from './ui/ToggleGroup';
import styles from './ConsoleHeader.module.scss';

/** モード → 配色クラス（--button-bg / --button-fg を設定するクラス） */
export const CONSOLE_MODE_CLASS: Record<ConsoleMode, string | undefined> = {
  edit: styles.modeEdit,
  operate: styles.modeOperate,
};

const MODES: { value: ConsoleMode; label: string }[] = [
  { value: 'edit', label: '編集' },
  { value: 'operate', label: '操作' },
];

/** スナップの選択肢の値（Select は文字列を扱う） */
function snapValue(step: SnapStep): string {
  return step === null ? 'none' : String(step);
}

export interface ConsoleHeaderProps {
  mode: ConsoleMode;
  onModeChange: (mode: ConsoleMode) => void;
  /** パレットの種類ごとの、足せない理由（足せるなら null） */
  addDisabledReasons: Record<ConsoleComponentType, string | null>;
  onAdd: (type: ConsoleComponentType) => void;
  snapStep: SnapStep;
  onSnapStepChange: (step: SnapStep) => void;
}

/** ConsoleHeader — コンソールタブのヘッダー（モード切り替え・部品のパレット・スナップ） */
export function ConsoleHeader({
  mode,
  onModeChange,
  addDisabledReasons,
  onAdd,
  snapStep,
  onSnapStepChange,
}: ConsoleHeaderProps): React.ReactNode {
  return (
    <div className={styles.header}>
      <ToggleGroup
        ariaLabel="コンソールのモード"
        value={mode}
        options={MODES.map((m) => ({
          ...m,
          className: CONSOLE_MODE_CLASS[m.value],
        }))}
        onChange={onModeChange}
      />
      <div role="group" aria-label="部品を追加" className={styles.palette}>
        {CONSOLE_COMPONENT_TYPES.map((type) => {
          const reason = addDisabledReasons[type];
          return (
            <Button
              key={type}
              variant="subtle"
              size="sm"
              disabled={reason !== null}
              title={reason ?? undefined}
              onClick={() => onAdd(type)}
            >
              + {CONSOLE_KIND_DEFS[type].label}
            </Button>
          );
        })}
      </div>
      <Field inline label="スナップ" className={styles.snap}>
        {({ id }) => (
          <Select
            id={id}
            value={snapValue(snapStep)}
            options={SNAP_STEPS.map((step) => ({
              value: snapValue(step),
              label: step === null ? 'なし' : String(step),
            }))}
            onChange={(value) =>
              onSnapStepChange(
                SNAP_STEPS.find((step) => snapValue(step) === value) ?? null
              )
            }
          />
        )}
      </Field>
    </div>
  );
}
