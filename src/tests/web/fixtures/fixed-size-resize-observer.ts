/**
 * 観測開始時に固定サイズを通知する ResizeObserver スタブ。
 * jsdom には ResizeObserver がなく、要素のサイズも 0 になる。observe の中で同期的にコールバックを呼ぶ
 * （render の act 内で状態更新が完了し、描画直後に操作できる）
 */
export class FixedSizeResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element): void {
    const entry = {
      target,
      contentRect: { width: 2000, height: 1000 },
    } as unknown as ResizeObserverEntry;
    this.callback([entry], this as unknown as ResizeObserver);
  }
  unobserve(): void {}
  disconnect(): void {}
}

/** グローバルの ResizeObserver を固定サイズのスタブにする（テストファイルの先頭で呼ぶ） */
export function installFixedSizeResizeObserver(): void {
  globalThis.ResizeObserver =
    FixedSizeResizeObserver as unknown as typeof ResizeObserver;
}
