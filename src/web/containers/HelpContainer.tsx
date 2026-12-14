import React from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { IconButton } from '../components/ui/IconButton';
import { HelpDialog } from '../components/HelpDialog';
import { helpOpenAtom } from '../stores/help-atom';
import { keymapAtom, keymapPresetIdAtom } from '../stores/keymap-atom';
import { KEYMAP_PRESET_IDS } from '../utils/keymap';

/**
 * HelpContainer — ヘッダーのヘルプボタンと、操作方法のダイアログ。
 * 開閉（グリッドの `?` キーと共有）とプリセットの変更を担う。設定の保存・読み込みは useKeymapPreference が担う
 */
export function HelpContainer(): React.ReactNode {
  const [isOpen, setIsOpen] = useAtom(helpOpenAtom);
  const keymap = useAtomValue(keymapAtom);
  const [, setPresetId] = useAtom(keymapPresetIdAtom);
  return (
    <>
      <IconButton
        label="ヘルプ"
        icon="?"
        size="sm"
        tone="on-header"
        onClick={() => setIsOpen(true)}
      />
      <HelpDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        keymap={keymap}
        presetIds={KEYMAP_PRESET_IDS}
        onPresetChange={setPresetId}
      />
    </>
  );
}
