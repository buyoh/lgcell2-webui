// @vitest-environment jsdom
// real プロジェクトの environment は node なので、localStorage のある jsdom を使う
import { afterEach, describe, it, expect } from 'vitest';
import { localProjectStorage } from './project-storage';

describe('localProjectStorage（実際の localStorage）', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('保存・一覧・読み込み・削除ができ、キーの形式は meta.<name> / data.<name>', () => {
    const storage = localProjectStorage();
    expect(
      storage.save('older', '{"wires":[]}', new Date('2026-12-27T00:00:00Z'))
    ).toEqual({ ok: true, value: undefined });
    expect(
      storage.save(' newer ', '{"wires":[1]}', new Date('2026-12-28T00:00:00Z'))
        .ok
    ).toBe(true);

    expect(window.localStorage.getItem('lgcell2.project.v1.data.newer')).toBe(
      '{"wires":[1]}'
    );
    expect(
      JSON.parse(window.localStorage.getItem('lgcell2.project.v1.meta.newer')!)
    ).toEqual({ savedAt: '2026-12-28T00:00:00.000Z', length: 13 });

    expect(storage.list()).toEqual({
      ok: true,
      value: [
        {
          name: 'newer',
          savedAt: new Date('2026-12-28T00:00:00Z'),
          length: 13,
        },
        {
          name: 'older',
          savedAt: new Date('2026-12-27T00:00:00Z'),
          length: 12,
        },
      ],
    });
    expect(storage.load('newer')).toEqual({ ok: true, value: '{"wires":[1]}' });

    expect(storage.remove('newer').ok).toBe(true);
    expect(
      window.localStorage.getItem('lgcell2.project.v1.meta.newer')
    ).toBeNull();
    expect(
      window.localStorage.getItem('lgcell2.project.v1.data.newer')
    ).toBeNull();
    expect(storage.load('newer')).toEqual({ ok: false, error: 'not-found' });
  });

  it('meta だけ壊れたスロットも一覧に出す（日時・大きさは不明）', () => {
    window.localStorage.setItem('lgcell2.project.v1.meta.broken', 'not json');
    window.localStorage.setItem(
      'lgcell2.project.v1.data.broken',
      '{"wires":[]}'
    );
    window.localStorage.setItem('unrelated', 'x');
    const storage = localProjectStorage();
    expect(storage.list()).toEqual({
      ok: true,
      value: [{ name: 'broken', savedAt: null, length: null }],
    });
    expect(storage.load('broken').ok).toBe(true);
  });

  it('前後に空白のあるキーのスロットも、一覧の名前のまま開け・消せる', () => {
    window.localStorage.setItem(
      'lgcell2.project.v1.meta. spaced ',
      '{"savedAt":"2026-12-28T00:00:00.000Z","length":12}'
    );
    window.localStorage.setItem(
      'lgcell2.project.v1.data. spaced ',
      '{"wires":[]}'
    );
    const storage = localProjectStorage();
    const listed = storage.list();
    expect(listed.ok && listed.value.map((m) => m.name)).toEqual([' spaced ']);
    expect(storage.load(' spaced ')).toEqual({
      ok: true,
      value: '{"wires":[]}',
    });
    expect(storage.remove(' spaced ').ok).toBe(true);
    expect(window.localStorage.length).toBe(0);
  });

  it('規則に反する名前（空・空白だけ）は保存しない', () => {
    const storage = localProjectStorage();
    expect(storage.save('   ', '{}', new Date())).toEqual({
      ok: false,
      error: 'invalid-name',
    });
    expect(window.localStorage.length).toBe(0);
  });

  it('参照自体が例外を投げる保存先では unavailable', () => {
    const storage = localProjectStorage(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(storage.list()).toEqual({ ok: false, error: 'unavailable' });
    expect(storage.load('a')).toEqual({ ok: false, error: 'unavailable' });
    expect(storage.save('a', '{}', new Date())).toEqual({
      ok: false,
      error: 'unavailable',
    });
    expect(storage.remove('a')).toEqual({ ok: false, error: 'unavailable' });
  });
});
