// node 環境で動かす（Node の File は text() を持つ。jsdom の File は持たない）
import { describe, it, expect } from 'vitest';
import { readTextFile } from './text-file-picker';
import {
  MAX_PROJECT_TEXT_LENGTH,
  ProjectLoadError,
} from './project-file-parser';

describe('readTextFile（実際の File）', () => {
  it('UTF-8 の日本語を含むファイルを読む', async () => {
    const text = '{"wires": [], "note": "半加算器"}';
    const file = new File([new TextEncoder().encode(text)], 'note.json', {
      type: 'application/json',
    });
    await expect(readTextFile(file)).resolves.toEqual({
      name: 'note.json',
      text,
    });
  });

  it('上限を超える大きさのファイルは読まずに too-large で拒否する', async () => {
    const file = new File(
      [new Uint8Array(MAX_PROJECT_TEXT_LENGTH + 1)],
      'big.json'
    );
    const error = await readTextFile(file).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProjectLoadError);
    expect((error as ProjectLoadError).error).toEqual({ kind: 'too-large' });
  });
});
