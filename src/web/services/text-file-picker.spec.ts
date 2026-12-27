import { describe, it, expect } from 'vitest';
import { browserTextFilePicker } from './text-file-picker';

/** pick が body に足した一時的な <input type="file"> */
function fileInput(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>('input[type="file"]');
}

/** jsdom の File は text() を持たないので、readTextFile が使う部分だけを持つ File のスタブを作る */
function fileStub(name: string, text: string): File {
  return { name, size: text.length, text: async () => text } as File;
}

describe('browserTextFilePicker', () => {
  it('非表示の input を body に足して accept を設定し、cancel で null を返して input を外す', async () => {
    const picked = browserTextFilePicker(document).pick('.json');
    const input = fileInput()!;
    expect(input.hidden).toBe(true);
    expect(input.accept).toBe('.json');
    input.dispatchEvent(new Event('cancel'));
    await expect(picked).resolves.toBeNull();
    expect(fileInput()).toBeNull();
  });

  it('ファイルのない change では null を返す', async () => {
    const picked = browserTextFilePicker(document).pick('.json');
    fileInput()!.dispatchEvent(new Event('change'));
    await expect(picked).resolves.toBeNull();
    expect(fileInput()).toBeNull();
  });

  it('ファイルのある change では名前と中身を返す', async () => {
    const picked = browserTextFilePicker(document).pick('.json');
    const input = fileInput()!;
    // jsdom では files を選ばせられないので、選んだ結果をテストデータとして与える
    Object.defineProperty(input, 'files', {
      value: [fileStub('half_adder.json', '{"wires":[]}')],
    });
    input.dispatchEvent(new Event('change'));
    await expect(picked).resolves.toEqual({
      name: 'half_adder.json',
      text: '{"wires":[]}',
    });
    expect(fileInput()).toBeNull();
  });
});
