import { describe, it, expect } from 'vitest';
import {
  CONSOLE_BUTTON_KIND_CLASS,
  CONSOLE_BUTTON_LAMP_CLASSES,
} from '../../../web/components/ConsoleButton';
import { CONSOLE_LIGHT_LAMP_CLASSES } from '../../../web/components/ConsoleLight';
import { CONSOLE_MODE_CLASS } from '../../../web/components/ConsoleHeader';
import { HANDLE_CURSOR_CLASS } from '../../../web/components/ConsoleView';
import type { LampClasses } from '../../../web/components/console-lamp';

/** 対応表のうち、SCSS に定義されていない（undefined の）キー */
function undefinedKeys(table: Record<string, string | undefined>): string[] {
  return Object.entries(table).flatMap(([key, className]) =>
    typeof className === 'string' ? [] : [key]
  );
}

function lampTable(classes: LampClasses): Record<string, string | undefined> {
  return {
    off: classes.off,
    on: classes.on,
    ...Object.fromEntries(
      Object.entries(classes.color3).map(([i, c]) => [`color3-${i}`, c])
    ),
  };
}

describe('コンソールの配色の対応表', () => {
  it('ボタンの種類・灯りのクラスがすべて定義されている', () => {
    expect(undefinedKeys(CONSOLE_BUTTON_KIND_CLASS)).toEqual([]);
    expect(undefinedKeys(lampTable(CONSOLE_BUTTON_LAMP_CLASSES))).toEqual([]);
  });

  it('ライトの灯りのクラスがすべて定義されている（color3 の 8 色を含む）', () => {
    expect(Object.keys(CONSOLE_LIGHT_LAMP_CLASSES.color3)).toHaveLength(8);
    expect(undefinedKeys(lampTable(CONSOLE_LIGHT_LAMP_CLASSES))).toEqual([]);
  });

  it('モード・ハンドルのカーソルのクラスがすべて定義されている', () => {
    expect(undefinedKeys(CONSOLE_MODE_CLASS)).toEqual([]);
    expect(undefinedKeys(HANDLE_CURSOR_CLASS)).toEqual([]);
  });
});
