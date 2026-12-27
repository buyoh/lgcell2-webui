import {
  MAX_PROJECT_TEXT_LENGTH,
  ProjectLoadError,
} from './project-file-parser';

/** 選んだファイルの名前と中身 */
export interface PickedTextFile {
  /** ファイル名（拡張子を含む） */
  name: string;
  text: string;
}

/** ファイル選択ダイアログでテキストファイルを 1 つ選ばせる。取り消したら null */
export interface TextFilePicker {
  pick(accept: string): Promise<PickedTextFile | null>;
}

/** プロジェクトファイルの選択に使う accept */
export const PROJECT_FILE_ACCEPT = '.json,application/json';

/**
 * File の中身を UTF-8 のテキストとして読む。
 * 大きさの上限を超えるファイルは読まずに ProjectLoadError（too-large）で reject する
 * （file.size はバイト数、上限は文字数なので、日本語の多いファイルは保守的な側に倒れる）
 */
export async function readTextFile(file: File): Promise<PickedTextFile> {
  if (file.size > MAX_PROJECT_TEXT_LENGTH) {
    throw new ProjectLoadError({ kind: 'too-large' });
  }
  return { name: file.name, text: await file.text() };
}

/**
 * 動的に作った <input type="file"> で選ばせる本番の実装。
 * 要素は非表示で body に一時的に足してから click() する（DOM に付けない要素は、Safari などで change が来ない・
 * ガベージコレクションで消える事例がある）。画面に出ない一時的な要素なので ui/ の部品は使わない。
 * change も cancel も来ない古いブラウザでは Promise が解決しないまま残る（呼び出し側は何もロックしない）
 */
export function browserTextFilePicker(
  doc: Document = document
): TextFilePicker {
  return {
    pick(accept) {
      return new Promise<PickedTextFile | null>((resolve, reject) => {
        const input = doc.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.hidden = true;
        const detach = () => {
          input.removeEventListener('change', handleChange);
          input.removeEventListener('cancel', handleCancel);
          input.remove();
        };
        function handleChange() {
          const file = input.files?.[0];
          detach();
          if (!file) {
            resolve(null);
            return;
          }
          readTextFile(file).then(resolve, reject);
        }
        function handleCancel() {
          detach();
          resolve(null);
        }
        input.addEventListener('change', handleChange);
        input.addEventListener('cancel', handleCancel);
        doc.body.appendChild(input);
        input.click();
      });
    },
  };
}
