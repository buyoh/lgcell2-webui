// @vitest-environment jsdom
// real プロジェクトの environment は node なので、localStorage のある jsdom を使う
import { afterEach, describe, it, expect } from 'vitest';
import { localPreferenceStorage } from './preference-storage';

describe('localPreferenceStorage', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('localStorage に読み書きする', () => {
    const storage = localPreferenceStorage();
    expect(storage.get('lgcell2.test')).toBeNull();
    storage.set('lgcell2.test', 'figma');
    expect(storage.get('lgcell2.test')).toBe('figma');
    expect(window.localStorage.getItem('lgcell2.test')).toBe('figma');
  });

  it('保存先が例外を投げても続ける（プライベートモード・容量超過）', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage;
    const storage = localPreferenceStorage(() => throwing);
    expect(storage.get('k')).toBeNull();
    expect(() => storage.set('k', 'v')).not.toThrow();
  });

  it('localStorage の参照自体が例外を投げても続ける（Cookie の全面ブロック。起動しなかったバグの再現）', () => {
    const storage = localPreferenceStorage(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(storage.get('k')).toBeNull();
    expect(() => storage.set('k', 'v')).not.toThrow();
  });
});
