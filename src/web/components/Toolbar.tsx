import React from 'react';
import type { EditorMode, UiPartKind } from '../types/circuit';
import { UI_PART_KINDS } from '../services/ui-part-operations';
import { UI_PART_LABEL } from './ui-part-labels';
import type { PlacementCandidate } from '../utils/circuitDefs';
import { MAX_CELL_SIZE, MIN_CELL_SIZE } from '../utils/gridGeometry';
import { Field } from './ui/Field';
import { InputNumber } from './ui/InputNumber';
import { Select } from './ui/Select';
import { ToggleGroup } from './ui/ToggleGroup';
import styles from './Toolbar.module.scss';

/** 配置の幅の上限 */
export const MAX_PLACEMENT_WIDTH = 16;

export interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  cellSize: number;
  onCellSizeChange: (size: number) => void;
  /** 配置対象の候補（置けないものは理由付きで disabled にする） */
  placementCandidates: PlacementCandidate[];
  placementTarget: string | null;
  onPlacementTargetChange: (name: string | null) => void;
  isSubCircuit: boolean;
  partKind: UiPartKind;
  onPartKindChange: (kind: UiPartKind) => void;
  placementWidth: number;
  onPlacementWidthChange: (width: number) => void;
  /** 読み取り専用のタブ（インスタンスタブ）。編集モードを無効にし、モードを View として扱う */
  readOnly?: boolean;
  /**
   * グリッドの編集グループ全体を無効にする理由（コンソールタブがアクティブなとき）。title で示す。
   * 編集モード（mode）は保ち、グリッドのタブに戻ったときに同じモードで続けられる
   */
  disabledReason?: string;
}

/** コンソールタブがアクティブなときにツールバーを無効にする理由 */
export const CONSOLE_TAB_REASON =
  'コンソールの編集はタブの中のツールで行います';

/** 読み取り専用のタブで無効にした編集モードの理由 */
export const READ_ONLY_REASON = 'インスタンスは読み取り専用です';

/**
 * モード → 配色クラス（--button-bg / --button-fg を設定するクラス）。
 * バグ修正: 旧実装は `toolbar__btn--${value}` とクラス名を文字列で組み立てており、
 * place-input-port / place-output-port の SCSS 定義漏れに気付けず、ボタンに背景色が当たっていなかった。
 * 対応表を明示し、全モードのクラスが SCSS に定義されていることを Toolbar.spec.tsx で検証する。
 */
export const MODE_CLASS: Record<EditorMode, string | undefined> = {
  view: styles.modeView,
  positive: styles.modePositive,
  negative: styles.modeNegative,
  delete: styles.modeDelete,
  'place-sub': styles.modePlaceSub,
  'place-part': styles.modePlacePart,
  'place-input-port': styles.modeInputPort,
  'place-output-port': styles.modeOutputPort,
};

const MODES: { value: EditorMode; label: string }[] = [
  { value: 'view', label: 'View' },
  { value: 'positive', label: 'Positive' },
  { value: 'negative', label: 'Negative' },
  { value: 'delete', label: 'Delete' },
  { value: 'place-sub', label: 'Place' },
  { value: 'place-part', label: 'UI Part' },
];

const PORT_MODES: { value: EditorMode; label: string }[] = [
  { value: 'place-input-port', label: 'Input Port' },
  { value: 'place-output-port', label: 'Output Port' },
];

/** Toolbar — エディタモード選択UI */
export function Toolbar({
  mode,
  onModeChange,
  cellSize,
  onCellSizeChange,
  placementCandidates,
  placementTarget,
  onPlacementTargetChange,
  isSubCircuit,
  partKind,
  onPartKindChange,
  placementWidth,
  onPlacementWidthChange,
  readOnly = false,
  disabledReason,
}: ToolbarProps): React.ReactNode {
  const allDisabled = disabledReason !== undefined;
  const effectiveMode: EditorMode = readOnly ? 'view' : mode;
  const noPlaceable = !placementCandidates.some((c) => c.placeable);

  return (
    <div className={styles.toolbar}>
      <ToggleGroup
        label="Mode:"
        value={effectiveMode}
        options={MODES.map((m) => ({
          ...m,
          className: MODE_CLASS[m.value],
          disabled:
            allDisabled ||
            (readOnly && m.value !== 'view') ||
            (m.value === 'place-sub' && noPlaceable) ||
            // UI パーツは Main 回路にだけ置ける（定義の中への配置は範囲外）
            (m.value === 'place-part' && isSubCircuit),
          title: allDisabled
            ? disabledReason
            : readOnly && m.value !== 'view'
              ? READ_ONLY_REASON
              : undefined,
        }))}
        onChange={onModeChange}
      />
      {effectiveMode === 'place-sub' && !allDisabled && (
        <>
          <Field inline tone="dark" label="Sub:">
            {({ id }) => (
              <Select
                id={id}
                tone="dark"
                value={placementTarget ?? ''}
                options={placementCandidates.map((c) => ({
                  value: c.name,
                  label: c.reason ? `${c.name}（${c.reason}）` : c.name,
                  disabled: !c.placeable,
                }))}
                onChange={(name) => onPlacementTargetChange(name || null)}
              />
            )}
          </Field>
          <Field inline tone="dark" label="幅:">
            {({ id }) => (
              <InputNumber
                id={id}
                tone="dark"
                min={1}
                max={MAX_PLACEMENT_WIDTH}
                value={placementWidth}
                onChange={onPlacementWidthChange}
                className={styles.sizeInput}
              />
            )}
          </Field>
        </>
      )}
      {effectiveMode === 'place-part' && !allDisabled && (
        <Field inline tone="dark" label="Part:">
          {({ id }) => (
            <Select
              id={id}
              tone="dark"
              value={partKind}
              options={UI_PART_KINDS.map((kind) => ({
                value: kind,
                label: UI_PART_LABEL[kind],
              }))}
              onChange={onPartKindChange}
            />
          )}
        </Field>
      )}
      {isSubCircuit && !readOnly && !allDisabled && (
        <ToggleGroup
          ariaLabel="Port"
          value={mode}
          options={PORT_MODES.map((m) => ({
            ...m,
            className: MODE_CLASS[m.value],
          }))}
          onChange={onModeChange}
        />
      )}
      <Field inline tone="dark" label="Size:" className={styles.size}>
        {({ id }) => (
          <InputNumber
            id={id}
            tone="dark"
            min={MIN_CELL_SIZE}
            max={MAX_CELL_SIZE}
            value={cellSize}
            onChange={onCellSizeChange}
            disabled={allDisabled}
            title={disabledReason}
            className={styles.sizeInput}
          />
        )}
      </Field>
    </div>
  );
}
