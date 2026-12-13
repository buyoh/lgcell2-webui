import React, { useEffect, useRef, useState } from 'react';
import type { Pos } from '../types/circuit';
import type { ModuleLayout } from '../utils/module-geometry';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { InputNumber } from './ui/InputNumber';
import { InputText } from './ui/InputText';
import { InspectorHint, InspectorRow } from './InspectorPanel';
import styles from './InspectorModuleSection.module.scss';

/** 幅・出力列のずれの範囲 */
export const MAX_MODULE_WIDTH = 16;
export const MAX_MODULE_OFFSET = 16;

export interface InspectorModuleSectionProps {
  def: string;
  name: string | null;
  inputPorts: Pos[];
  outputPorts: Pos[];
  /** 今の形。片側が空のモジュールは null（移動・幅・ずれを編集できない） */
  layout: ModuleLayout | null;
  onOpenDef: () => void;
  /** 名前の変更。拒否したら理由を返す */
  onRename: (name: string) => string | null;
  /** 形の変更。拒否したら理由を返す */
  onReshape: (layout: ModuleLayout) => string | null;
  onRemove: () => void;
  /** インスタンスを開く。開けないときは理由（disabled の title） */
  onOpenInstance?: () => void;
  openInstanceDisabledReason?: string | null;
  /** インスタンス名の欄にフォーカスする要求。消費したら onFocusRequestConsumed を呼ぶ */
  focusNameRequested?: boolean;
  onFocusRequestConsumed?: () => void;
}

/** InspectorModuleSection — 選択中のモジュールのプロパティ（名前・位置・幅・ずれ・ポート・操作） */
export function InspectorModuleSection({
  def,
  name,
  inputPorts,
  outputPorts,
  layout,
  onOpenDef,
  onRename,
  onReshape,
  onRemove,
  onOpenInstance,
  openInstanceDisabledReason = null,
  focusNameRequested = false,
  onFocusRequestConsumed,
}: InspectorModuleSectionProps): React.ReactNode {
  const [draft, setDraft] = useState(name ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [shapeError, setShapeError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  // 別のモジュールを選んだ・外部で名前が変わったら、下書きを同期する
  useEffect(() => {
    setDraft(name ?? '');
    setNameError(null);
  }, [name, def]);
  useEffect(() => setShapeError(null), [layout?.inTop.x, layout?.inTop.y]);

  useEffect(() => {
    if (!focusNameRequested) return;
    nameRef.current!.focus();
    nameRef.current!.select();
    onFocusRequestConsumed?.();
  }, [focusNameRequested, onFocusRequestConsumed]);

  const commitName = () => {
    if (draft === (name ?? '')) return;
    setNameError(onRename(draft));
  };

  const width = layout ? layout.outTop.x - layout.inTop.x : null;
  const offset = layout ? layout.outTop.y - layout.inTop.y : null;
  const reshape = (nextWidth: number, nextOffset: number) => {
    if (!layout) return;
    setShapeError(
      onReshape({
        inTop: layout.inTop,
        outTop: {
          x: layout.inTop.x + nextWidth,
          y: layout.inTop.y + nextOffset,
        },
      })
    );
  };

  const rows = Math.max(inputPorts.length, outputPorts.length);

  return (
    <>
      <InspectorRow label="定義">
        <div className={styles.line}>
          <span className={styles.value}>{def}</span>
          <Button variant="ghost" size="sm" onClick={onOpenDef}>
            定義を開く
          </Button>
        </div>
      </InspectorRow>
      <div className={styles.row}>
        <Field tone="dark" label="インスタンス名" error={nameError}>
          {({ id, describedBy }) => (
            <InputText
              ref={nameRef}
              id={id}
              tone="dark"
              aria-describedby={describedBy}
              invalid={nameError !== null}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setNameError(null);
              }}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName();
              }}
              className={styles.input}
            />
          )}
        </Field>
        {name === null && nameError === null && (
          <InspectorHint>名前がないとインスタンスを開けません</InspectorHint>
        )}
      </div>
      <InspectorRow label="位置">
        {inputPorts.length > 0
          ? `入力列 (${inputPorts[0].x}, ${inputPorts[0].y})`
          : outputPorts.length > 0
            ? `出力列 (${outputPorts[0].x}, ${outputPorts[0].y})`
            : '—'}
      </InspectorRow>
      <div className={styles.pair}>
        <Field tone="dark" label="幅">
          {({ id }) => (
            <InputNumber
              id={id}
              tone="dark"
              commitOn="blur"
              min={1}
              max={MAX_MODULE_WIDTH}
              value={width ?? 1}
              disabled={layout === null}
              onChange={(w) => reshape(w, offset ?? 0)}
              className={styles.input}
            />
          )}
        </Field>
        <Field tone="dark" label="出力列のずれ">
          {({ id }) => (
            <InputNumber
              id={id}
              tone="dark"
              commitOn="blur"
              min={-MAX_MODULE_OFFSET}
              max={MAX_MODULE_OFFSET}
              value={offset ?? 0}
              disabled={layout === null}
              onChange={(dy) => reshape(width ?? 1, dy)}
              className={styles.input}
            />
          )}
        </Field>
      </div>
      {layout === null && (
        <InspectorHint>ポートを追加すると編集できます</InspectorHint>
      )}
      {shapeError && <InspectorHint tone="error">{shapeError}</InspectorHint>}
      <InspectorRow label="ポート">
        <table className={styles.ports}>
          <tbody>
            {Array.from({ length: rows }, (_, i) => (
              <tr key={i}>
                <td className={styles.in}>
                  {i < inputPorts.length && `in${i}`}
                </td>
                <td>
                  {i < inputPorts.length &&
                    `(${inputPorts[i].x}, ${inputPorts[i].y})`}
                </td>
                <td className={styles.out}>
                  {i < outputPorts.length && `out${i}`}
                </td>
                <td>
                  {i < outputPorts.length &&
                    `(${outputPorts[i].x}, ${outputPorts[i].y})`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </InspectorRow>
      <div className={styles.actions}>
        {onOpenInstance && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenInstance}
            disabled={openInstanceDisabledReason !== null}
            title={openInstanceDisabledReason ?? undefined}
          >
            インスタンスを開く
          </Button>
        )}
        <Button variant="danger" size="sm" onClick={onRemove}>
          削除
        </Button>
      </div>
    </>
  );
}
