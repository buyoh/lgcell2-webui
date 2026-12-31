import React, { useState } from 'react';
import type { ConsoleComponentJson } from 'lgcell2-core';
import type { ButtonRef, CellStateMap, Circuit } from '../types/circuit';
import type {
  ConsoleLightShape,
  ConsoleTarget,
  ConsoleTargetKind,
} from '../types/console';
import type { ConsoleComponentDisplay } from '../services/console-display';
import { withShape } from '../services/console-operations';
import {
  CONSOLE_LIGHT_SHAPES,
  lightShapeOf,
  targetFields,
} from '../utils/console-kind-defs';
import type { TargetRole } from '../utils/console-targets';
import { ConsoleButton } from './ConsoleButton';
import { ConsoleLight } from './ConsoleLight';
import { ConsoleWindow } from './ConsoleWindow';
import { Field } from './ui/Field';
import { InputDecimal } from './ui/InputDecimal';
import { Select } from './ui/Select';
import styles from './console-kind-views.module.scss';

/*
 * コンソール部品の種類ごとの描画・Inspector の項目への振り分け。
 * 網羅的な switch で振り分け、各分岐で型を絞る（相関のある共用体を表で引くとキャストが要るため）。
 * core が種類を足すと default の never への代入が型エラーになり、不足に気付ける
 */

export interface ConsoleComponentViewProps {
  component: ConsoleComponentJson;
  display: ConsoleComponentDisplay;
  operate: boolean;
  scale: number;
  hatchId: string;
  frameProps: React.SVGProps<SVGGElement>;
  /** アクセシブルな名前（「#0 ボタン A」） */
  name: string;
  rootCircuit: Circuit;
  rootCells: CellStateMap;
  onPress?: (ref: ButtonRef) => void;
  onRelease?: (ref: ButtonRef) => void;
}

/** 部品の種類ごとの描画 */
export function ConsoleComponentView(
  props: ConsoleComponentViewProps
): React.ReactNode {
  const { component, display } = props;
  switch (component.type) {
    case 'button':
      if (display.type !== 'button') return null;
      return (
        <ConsoleButton
          component={component}
          display={display}
          operate={props.operate}
          scale={props.scale}
          hatchId={props.hatchId}
          frameProps={props.frameProps}
          name={props.name}
          onPress={props.onPress}
          onRelease={props.onRelease}
        />
      );
    case 'light':
      if (display.type !== 'light') return null;
      return (
        <ConsoleLight
          component={component}
          display={display}
          scale={props.scale}
          hatchId={props.hatchId}
          frameProps={props.frameProps}
          name={props.name}
        />
      );
    case 'window':
      if (display.type !== 'window') return null;
      return (
        <ConsoleWindow
          component={component}
          display={display}
          scale={props.scale}
          frameProps={props.frameProps}
          name={props.name}
          rootCircuit={props.rootCircuit}
          rootCells={props.rootCells}
        />
      );
    default: {
      const exhaustive: never = component;
      return exhaustive;
    }
  }
}

/** 参照先の種類の表示名 */
export const TARGET_KIND_LABEL: Record<ConsoleTargetKind, string> = {
  toggle_btn: 'Toggle',
  pulse_btn: 'Pulse',
  push_btn: 'Push',
  cell_light: 'Light',
  cell_color3_light: 'Color3 Light',
};

/** ライトの形の表示名（選択肢の順は CONSOLE_LIGHT_SHAPES） */
export const LIGHT_SHAPE_LABEL: Record<ConsoleLightShape, string> = {
  circle: '円',
  rect: '長方形',
};

const LIGHT_SHAPE_OPTIONS = CONSOLE_LIGHT_SHAPES.map((shape) => ({
  value: shape,
  label: LIGHT_SHAPE_LABEL[shape],
}));

/** 参照先の選択肢の値（instance と座標を 1 つの文字列にする） */
function targetValue(
  instance: string,
  target: readonly [number, number]
): string {
  return JSON.stringify([instance, target[0], target[1]]);
}

/** 参照先の選択肢の表示（「adder0/ha1 · Push (2, 1)」。ルートはパスを省く） */
export function describeTarget(t: ConsoleTarget): string {
  const base = `${TARGET_KIND_LABEL[t.kind]} (${t.target[0]}, ${t.target[1]})`;
  return t.instance === '' ? base : `${t.instance} · ${base}`;
}

const NONE = '';

interface TargetSelectProps {
  id: string;
  describedBy: string | undefined;
  candidates: ConsoleTarget[];
  instance: string;
  target: readonly [number, number];
  disabled: boolean;
  /** 「なし」の選択肢の表示。省略すると「なし」を出さない */
  noneLabel?: string;
  /** なしを選んでいるか（noneLabel があるときだけ） */
  isNone?: boolean;
  onChange: (next: ConsoleTarget | null) => void;
}

/** 参照先の選択。今の参照先が候補にない（宙に浮いた）ときは、先頭に「（見つかりません）」を disabled で出す */
function TargetSelect({
  id,
  describedBy,
  candidates,
  instance,
  target,
  disabled,
  noneLabel,
  isNone = false,
  onChange,
}: TargetSelectProps): React.ReactNode {
  const current = targetValue(instance, target);
  const found = candidates.some(
    (c) => targetValue(c.instance, c.target) === current
  );
  const options = [
    ...(noneLabel !== undefined ? [{ value: NONE, label: noneLabel }] : []),
    ...(!isNone && !found
      ? [
          {
            value: current,
            label: `（見つかりません）${instance === '' ? '' : `${instance} `}(${target[0]}, ${target[1]})`,
            disabled: true,
          },
        ]
      : []),
    ...candidates.map((c) => ({
      value: targetValue(c.instance, c.target),
      label: describeTarget(c),
    })),
  ];
  return (
    <Select
      id={id}
      aria-describedby={describedBy}
      value={isNone ? NONE : current}
      options={options}
      disabled={disabled}
      onChange={(value) => {
        if (value === NONE) {
          onChange(null);
          return;
        }
        const next = candidates.find(
          (c) => targetValue(c.instance, c.target) === value
        );
        if (next) onChange(next);
      }}
    />
  );
}

export interface ConsoleKindFieldsProps {
  component: ConsoleComponentJson;
  targets: Record<TargetRole, ConsoleTarget[]>;
  readOnly: boolean;
  /** 部品を置き換える。拒否なら理由 */
  onChange: (next: ConsoleComponentJson) => string | null;
}

type Region = { min: [number, number]; max: [number, number] };

/** ウィンドウの領域の 4 つの欄。min > max は拒否して理由を出す */
function RegionFields({
  region,
  readOnly,
  onChange,
}: {
  region: Region;
  readOnly: boolean;
  onChange: (next: Region) => string | null;
}): React.ReactNode {
  const [error, setError] = useState<string | null>(null);
  const fields: { label: string; end: 'min' | 'max'; axis: 0 | 1 }[] = [
    { label: '領域 min x', end: 'min', axis: 0 },
    { label: '領域 min y', end: 'min', axis: 1 },
    { label: '領域 max x', end: 'max', axis: 0 },
    { label: '領域 max y', end: 'max', axis: 1 },
  ];
  return (
    <>
      {fields.map(({ label, end, axis }) => (
        <Field key={label} label={label} tone="dark" inline>
          {({ id }) => (
            <InputDecimal
              id={id}
              tone="dark"
              integer
              disabled={readOnly}
              value={region[end][axis]}
              onRejected={setError}
              onCommit={(v) => {
                const next: Region = {
                  min: [...region.min],
                  max: [...region.max],
                };
                next[end][axis] = v;
                if (next.min[0] > next.max[0] || next.min[1] > next.max[1]) {
                  return '領域の min は max 以下にしてください';
                }
                const reason = onChange(next);
                setError(reason);
                return reason;
              }}
            />
          )}
        </Field>
      ))}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </>
  );
}

/** 参照先の欄。選び直しを拒否されたら理由を欄のエラーに出す */
function TargetField({
  label,
  candidates,
  instance,
  target,
  readOnly,
  noneLabel,
  isNone,
  onChange,
}: {
  label: string;
  candidates: ConsoleTarget[];
  instance: string;
  target: readonly [number, number];
  readOnly: boolean;
  noneLabel?: string;
  isNone?: boolean;
  onChange: (next: ConsoleTarget | null) => string | null;
}): React.ReactNode {
  const [error, setError] = useState<string | null>(null);
  return (
    <Field label={label} tone="dark" error={error}>
      {({ id, describedBy }) => (
        <TargetSelect
          id={id}
          describedBy={describedBy}
          candidates={candidates}
          instance={instance}
          target={target}
          disabled={readOnly}
          noneLabel={noneLabel}
          isNone={isNone}
          onChange={(t) => setError(onChange(t))}
        />
      )}
    </Field>
  );
}

/** ライトの形の欄。変更を拒否されたら理由を欄のエラーに出す */
function ShapeField({
  shape,
  readOnly,
  onChange,
}: {
  shape: ConsoleLightShape;
  readOnly: boolean;
  onChange: (next: ConsoleLightShape) => string | null;
}): React.ReactNode {
  const [error, setError] = useState<string | null>(null);
  return (
    <Field label="形" tone="dark" error={error}>
      {({ id, describedBy }) => (
        <Select<ConsoleLightShape>
          id={id}
          aria-describedby={describedBy}
          value={shape}
          options={LIGHT_SHAPE_OPTIONS}
          disabled={readOnly}
          onChange={(next) => setError(onChange(next))}
        />
      )}
    </Field>
  );
}

/** 参照先を t に変えた部品（instance が空ならキーを消す） */
function withTarget<T extends { target: [number, number]; instance?: string }>(
  component: T,
  t: ConsoleTarget
): T {
  const next = { ...component, ...targetFields(t) };
  if (t.instance === '') delete next.instance;
  return next;
}

/** Inspector の種類固有の項目（参照先・表示に使うライト・ライトの形・領域） */
export function ConsoleKindFields({
  component,
  targets,
  readOnly,
  onChange,
}: ConsoleKindFieldsProps): React.ReactNode {
  switch (component.type) {
    case 'button':
      return (
        <>
          <TargetField
            label="参照先"
            candidates={targets.button}
            instance={component.instance ?? ''}
            target={component.target}
            readOnly={readOnly}
            onChange={(t) => (t ? onChange(withTarget(component, t)) : null)}
          />
          <TargetField
            label="表示に使うライト"
            candidates={targets.light}
            instance={component.light?.instance ?? ''}
            target={component.light?.target ?? [0, 0]}
            readOnly={readOnly}
            noneLabel="なし（ボタンの値で表示）"
            isNone={!component.light}
            onChange={(t) => {
              const next = { ...component };
              if (t) next.light = targetFields(t);
              else delete next.light;
              return onChange(next);
            }}
          />
        </>
      );
    case 'light':
      return (
        <>
          <TargetField
            label="参照先"
            candidates={targets.light}
            instance={component.instance ?? ''}
            target={component.target}
            readOnly={readOnly}
            onChange={(t) => (t ? onChange(withTarget(component, t)) : null)}
          />
          <ShapeField
            shape={lightShapeOf(component)}
            readOnly={readOnly}
            onChange={(shape) => onChange(withShape(component, shape))}
          />
        </>
      );
    case 'window':
      return (
        <RegionFields
          region={component.region}
          readOnly={readOnly}
          onChange={(region) => onChange({ ...component, region })}
        />
      );
    default: {
      const exhaustive: never = component;
      return exhaustive;
    }
  }
}
