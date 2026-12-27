// @vitest-environment jsdom
// real プロジェクトの environment は node なので、document のある jsdom を使う
import { describe, it, expect } from 'vitest';
import { browserTextFileDownloader } from './text-file-downloader';

/** jsdom の Blob は text() を持たないので、FileReader で読む */
function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('browserTextFileDownloader（実際の Blob と <a download>）', () => {
  it('Blob の中身がテキストと一致し、download 属性がファイル名、クリックの後に要素が外れ、URL が revoke される', async () => {
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    const clicked: { download: string; href: string; attached: boolean }[] = [];
    // jsdom はリンクのナビゲーションを実装していないので、クリックを記録して既定の動作を止める
    const handleClick = (e: MouseEvent) => {
      const a = e.target as HTMLAnchorElement;
      clicked.push({
        download: a.download,
        href: a.getAttribute('href') ?? '',
        attached: document.body.contains(a),
      });
      e.preventDefault();
    };
    document.addEventListener('click', handleClick);
    try {
      const downloader = browserTextFileDownloader({
        // jsdom は createObjectURL を持たないので依存として注入する
        createObjectURL: (blob) => {
          blobs.push(blob);
          return 'blob:test/1';
        },
        revokeObjectURL: (url) => revoked.push(url),
      });
      const text = '{\n  "wires": []\n}\n日本語';
      downloader.download('half_adder.json', text);

      expect(clicked).toEqual([
        { download: 'half_adder.json', href: 'blob:test/1', attached: true },
      ]);
      expect(document.querySelector('a[download]')).toBeNull();
      expect(blobs[0].type).toBe('application/json');
      expect(await readBlob(blobs[0])).toBe(text);
      // revoke は setTimeout(0) の後
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(revoked).toEqual(['blob:test/1']);
    } finally {
      document.removeEventListener('click', handleClick);
    }
  });
});
