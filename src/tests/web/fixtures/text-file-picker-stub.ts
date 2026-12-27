import type {
  PickedTextFile,
  TextFilePicker,
} from '../../../web/services/text-file-picker';
import { deferred, type Deferred } from './deferred';

/** テスト用のファイル選択。次の pick が返す値（または reject）を設定でき、手で解決するまで止めることもできる */
export class TextFilePickerStub implements TextFilePicker {
  readonly accepts: string[] = [];
  private next: () => Promise<PickedTextFile | null> = () =>
    Promise.resolve(null);

  /** 次の pick で file を返す（null は取り消し） */
  willReturn(file: PickedTextFile | null): void {
    this.next = () => Promise.resolve(file);
  }

  /** 次の pick を reason で reject する */
  willReject(reason: unknown): void {
    this.next = () => Promise.reject(reason);
  }

  /** 次の pick を、返した Deferred を解決するまで止める */
  willWait(): Deferred<PickedTextFile | null> {
    const d = deferred<PickedTextFile | null>();
    this.next = () => d.promise;
    return d;
  }

  pick(accept: string): Promise<PickedTextFile | null> {
    this.accepts.push(accept);
    return this.next();
  }
}
