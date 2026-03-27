import { createStore } from 'jotai';
import {
  viewportOffsetAtom,
} from '../../web/stores/viewportAtom';

describe('viewportAtom', () => {
  it('初期値として viewport offset は 0,0 を持つ', () => {
    const store = createStore();

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
  });

  it('viewport offset に任意の値をセットできる', () => {
    const store = createStore();

    store.set(viewportOffsetAtom, { x: 120, y: 60 });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 120, y: 60 });
  });
});