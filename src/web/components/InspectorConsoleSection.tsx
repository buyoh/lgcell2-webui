import React, { useEffect, useState } from 'react';
import type { ConsoleComponentJson, ConsoleJson } from 'lgcell2-core';
import type { ConsoleProblem, ConsoleTarget } from '../types/console';
import type { ReorderTarget } from '../services/console-operations';
import { withLabel } from '../services/console-operations';
import { describeComponent } from '../utils/console-kind-defs';
import type { TargetRole } from '../utils/console-targets';
import type { Vec2 } from '../utils/console-geometry';
import { ConsoleKindFields } from './console-kind-views';
import { InspectorHint, InspectorRow } from './InspectorPanel';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { InputDecimal } from './ui/InputDecimal';
import { InputText } from './ui/InputText';
import styles from './InspectorConsoleSection.module.scss';

export interface InspectorConsoleSectionProps {
  layout: ConsoleJson;
  problems: ConsoleProblem[];
  selectedIndex: number | null;
  targets: Record<TargetRole, ConsoleTarget[]>;
  /** 操作モード。値を表示するだけで編集しない */
  readOnly: boolean;
  onSelect: (index: number) => void;
  onSetTitle: (title: string) => void;
  onSetViewport: (size: Vec2) => string | null;
  onUpdate: (index: number, next: ConsoleComponentJson) => string | null;
  onReorder: (index: number, to: ReorderTarget) => void;
  onRemove: (index: number) => void;
}

const REORDER: { to: ReorderTarget; label: string }[] = [
  { to: 'front', label: '最前面へ' },
  { to: 'forward', label: '前へ' },
  { to: 'backward', label: '後ろへ' },
  { to: 'back', label: '最背面へ' },
];

/** 確定時に呼ぶ欄（InputText）。空なら空文字列を渡す（呼び出し側がキーを消す） */
function CommitText({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onCommit: (value: string) => void;
}): React.ReactNode {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <Field tone="dark" label={label}>
      {({ id }) => (
        <InputText
          id={id}
          tone="dark"
          value={draft}
          disabled={disabled}
          className={styles.input}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
        />
      )}
    </Field>
  );
}

/** 2 つの実数の欄（x / y、幅 / 高さ）。拒否の理由は欄の下に出す */
function DecimalPair({
  labels,
  values,
  disabled,
  onCommit,
}: {
  labels: [string, string];
  values: Vec2;
  disabled: boolean;
  onCommit: (next: Vec2) => string | null;
}): React.ReactNode {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <div className={styles.pair}>
        {([0, 1] as const).map((axis) => (
          <Field key={labels[axis]} tone="dark" label={labels[axis]}>
            {({ id }) => (
              <InputDecimal
                id={id}
                tone="dark"
                value={values[axis]}
                disabled={disabled}
                className={styles.input}
                onRejected={setError}
                onCommit={(v) => {
                  const next: Vec2 = [values[0], values[1]];
                  next[axis] = v;
                  const reason = onCommit(next);
                  setError(reason);
                  return reason;
                }}
              />
            )}
          </Field>
        ))}
      </div>
      {error && <InspectorHint tone="error">{error}</InspectorHint>}
    </>
  );
}

/** 選択中の部品のプロパティ */
function ComponentFields({
  index,
  component,
  targets,
  readOnly,
  onUpdate,
  onReorder,
  onRemove,
}: {
  index: number;
  component: ConsoleComponentJson;
  targets: Record<TargetRole, ConsoleTarget[]>;
  readOnly: boolean;
  onUpdate: (next: ConsoleComponentJson) => string | null;
  onReorder: (to: ReorderTarget) => void;
  onRemove: () => void;
}): React.ReactNode {
  return (
    <section aria-label="選択中の部品" className={styles.component}>
      <h3 className={styles.subheading}>
        {describeComponent(index, { type: component.type })}
      </h3>
      <div className={styles.row}>
        <CommitText
          label="ラベル"
          value={component.label ?? ''}
          disabled={readOnly}
          onCommit={(label) => onUpdate(withLabel(component, label))}
        />
      </div>
      <DecimalPair
        labels={['位置 x', '位置 y']}
        values={component.pos}
        disabled={readOnly}
        onCommit={(pos) => onUpdate({ ...component, pos })}
      />
      <DecimalPair
        labels={['幅', '高さ']}
        values={component.size}
        disabled={readOnly}
        onCommit={(size) => onUpdate({ ...component, size })}
      />
      <div className={styles.row}>
        <ConsoleKindFields
          component={component}
          targets={targets}
          readOnly={readOnly}
          onChange={onUpdate}
        />
      </div>
      {!readOnly && (
        <>
          <div role="group" aria-label="重なり順" className={styles.actions}>
            {REORDER.map(({ to, label }) => (
              <Button
                key={to}
                variant="ghost"
                size="sm"
                onClick={() => onReorder(to)}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className={styles.actions}>
            <Button variant="danger" size="sm" onClick={onRemove}>
              部品を削除
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * InspectorConsoleSection — Inspector のコンソールのセクション。
 * 表示名・ビューポート・部品の数・問題の一覧と、選択中の部品のプロパティ。操作モードでは読み取り専用
 */
export function InspectorConsoleSection({
  layout,
  problems,
  selectedIndex,
  targets,
  readOnly,
  onSelect,
  onSetTitle,
  onSetViewport,
  onUpdate,
  onReorder,
  onRemove,
}: InspectorConsoleSectionProps): React.ReactNode {
  const components = layout.components ?? [];
  const selected = selectedIndex !== null ? components[selectedIndex] : null;
  return (
    <>
      <InspectorRow label="コンソール名">{layout.name}</InspectorRow>
      <div className={styles.row}>
        <CommitText
          label="表示名"
          value={layout.title ?? ''}
          disabled={readOnly}
          onCommit={onSetTitle}
        />
      </div>
      <DecimalPair
        labels={['ビューポートの幅', 'ビューポートの高さ']}
        values={layout.viewport}
        disabled={readOnly}
        onCommit={onSetViewport}
      />
      <InspectorRow label="部品の数">{components.length}</InspectorRow>
      {problems.length > 0 && (
        <InspectorRow label="問題">
          <ul className={styles.problems}>
            {problems.map((p, i) => (
              <li key={i}>
                {p.componentIndex !== null ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className={styles.problem}
                    onClick={() => onSelect(p.componentIndex!)}
                  >
                    {p.message}
                  </Button>
                ) : (
                  <span className={styles.problemText}>{p.message}</span>
                )}
              </li>
            ))}
          </ul>
        </InspectorRow>
      )}
      {selected && selectedIndex !== null && (
        <ComponentFields
          key={selectedIndex}
          index={selectedIndex}
          component={selected}
          targets={targets}
          readOnly={readOnly}
          onUpdate={(next) => onUpdate(selectedIndex, next)}
          onReorder={(to) => onReorder(selectedIndex, to)}
          onRemove={() => onRemove(selectedIndex)}
        />
      )}
      {!selected && !readOnly && (
        <InspectorHint>
          部品をクリックすると、プロパティを編集できます
        </InspectorHint>
      )}
    </>
  );
}
