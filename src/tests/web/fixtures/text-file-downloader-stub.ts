import type { TextFileDownloader } from '../../../web/services/text-file-downloader';

/** download の呼び出しの記録 */
export interface DownloadCall {
  fileName: string;
  text: string;
}

/** テスト用のダウンロード。呼ばれたファイル名とテキストを記録する */
export class TextFileDownloaderStub implements TextFileDownloader {
  readonly downloads: DownloadCall[] = [];

  download(fileName: string, text: string): void {
    this.downloads.push({ fileName, text });
  }
}
