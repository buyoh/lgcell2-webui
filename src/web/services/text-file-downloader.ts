/** テキストをファイルとしてダウンロードさせる */
export interface TextFileDownloader {
  download(fileName: string, text: string): void;
}

/** browserTextFileDownloader が使うブラウザの API */
export interface BrowserDownloaderDeps {
  doc: Document;
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
}

/**
 * Blob と <a download> でダウンロードさせる本番の実装。依存は注入できる（既定はブラウザの値）。
 * object URL は click の直後ではなく setTimeout(0) の後に revoke する（直後だと Firefox でダウンロードが失敗することがある）
 */
export function browserTextFileDownloader(
  deps: Partial<BrowserDownloaderDeps> = {}
): TextFileDownloader {
  return {
    download(fileName, text) {
      const doc = deps.doc ?? document;
      const createObjectURL =
        deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
      const revokeObjectURL =
        deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));
      const url = createObjectURL(
        new Blob([text], { type: 'application/json' })
      );
      const anchor = doc.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.hidden = true;
      doc.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => revokeObjectURL(url), 0);
    },
  };
}

/** ファイル名に使えない文字（\ / : * ? " < > | と制御文字） */
// eslint-disable-next-line no-control-regex
const INVALID_FILE_NAME_CHARS = /[\\/:*?"<>|\u0000-\u001f\u007f]/g;

/** 保存名からファイル名を作る。ファイル名に使えない文字を _ にし、空なら untitled、末尾に .json */
export function toJsonFileName(name: string): string {
  const safe = name.trim().replace(INVALID_FILE_NAME_CHARS, '_');
  return `${safe === '' ? 'untitled' : safe}.json`;
}
