/** フォーカス可能な要素のセレクタ（無効な要素と tabindex="-1" を除く） */
const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** root 内のフォーカス可能な要素を DOM 順に返す */
export function getFocusableElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

/** フォーカスを戻す先として有効か（document 内にあり、body ではない） */
export function isRestorableFocusTarget(
  element: Element | null
): element is HTMLElement {
  return (
    element instanceof HTMLElement &&
    element !== document.body &&
    document.contains(element)
  );
}
