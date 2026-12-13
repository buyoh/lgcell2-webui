import { describe, it, expect } from 'vitest';
import {
  BUTTON_SIZE_CLASS,
  BUTTON_VARIANT_CLASS,
} from '../../../../web/components/ui/Button';
import {
  ICON_BUTTON_SIZE_CLASS,
  ICON_BUTTON_TONE_CLASS,
} from '../../../../web/components/ui/IconButton';
import { INPUT_TEXT_TONE_CLASS } from '../../../../web/components/ui/InputText';
import { INPUT_NUMBER_TONE_CLASS } from '../../../../web/components/ui/InputNumber';
import { SELECT_TONE_CLASS } from '../../../../web/components/ui/Select';
import { FIELD_TONE_CLASS } from '../../../../web/components/ui/Field';
import { TOAST_TONE_CLASS } from '../../../../web/components/ui/Toast';
import {
  NAV_LIST_TONE_CLASS,
  NAV_LIST_VARIANT_CLASS,
} from '../../../../web/components/ui/NavList';

/**
 * 基本部品の props → クラスの対応表が、すべて SCSS に定義されたクラスを指していることを確認する。
 * テストでは CSS Modules を実際にコンパイルするため（vitest.config.ts）、未定義のクラスは undefined になる。
 */
const CLASS_MAPS: Record<string, Record<string, string | undefined>> = {
  BUTTON_VARIANT_CLASS,
  BUTTON_SIZE_CLASS,
  ICON_BUTTON_SIZE_CLASS,
  ICON_BUTTON_TONE_CLASS,
  INPUT_TEXT_TONE_CLASS,
  INPUT_NUMBER_TONE_CLASS,
  SELECT_TONE_CLASS,
  FIELD_TONE_CLASS,
  TOAST_TONE_CLASS,
  NAV_LIST_VARIANT_CLASS,
  NAV_LIST_TONE_CLASS,
};

describe('基本部品のクラス対応表', () => {
  for (const [mapName, classMap] of Object.entries(CLASS_MAPS)) {
    it(`${mapName} のすべての値が定義されている`, () => {
      for (const [key, className] of Object.entries(classMap)) {
        expect(className, `${mapName}.${key}`).toEqual(expect.any(String));
      }
    });
  }
});
