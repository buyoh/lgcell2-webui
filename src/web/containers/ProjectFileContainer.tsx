import React, { useEffect, useRef, useState } from 'react';
import { useAtomValue, useSetAtom, useStore } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import {
  FileMenuButton,
  type FileOpenAction,
  type FileSaveAction,
} from '../components/FileMenuButton';
import { OpenSampleDialog } from '../components/OpenSampleDialog';
import { BrowserProjectsDialog } from '../components/BrowserProjectsDialog';
import { SaveToBrowserDialog } from '../components/SaveToBrowserDialog';
import { DiscardChangesDialog } from '../components/DiscardChangesDialog';
import { ErrorPopup } from '../components/ErrorPopup';
import { Toast } from '../components/ui/Toast';
import { useOpenProject } from '../hooks/ProjectSessionContext';
import { useBeforeUnload } from '../hooks/use-before-unload';
import {
  ProjectLoadError,
  projectLoadErrorMessage,
  type ProjectFileParser,
} from '../services/project-file-parser';
import {
  PROJECT_FILE_ACCEPT,
  type TextFilePicker,
} from '../services/text-file-picker';
import {
  toJsonFileName,
  type TextFileDownloader,
} from '../services/text-file-downloader';
import {
  normalizeProjectName,
  type ProjectStorage,
  type ProjectStorageError,
  type ProjectStorageResult,
  type StoredProjectMeta,
} from '../services/project-storage';
import type { SampleCatalog, SampleEntry } from '../services/sample-catalog';
import { projectAtom } from '../stores/projectAtom';
import {
  defaultSaveName,
  isDirtyAtom,
  markSavedAtom,
  projectDisplayName,
  projectOpenNoticeAtom,
  projectSourceAtom,
  type ProjectSource,
} from '../stores/project-file-atom';
import { editLockedAtom } from '../stores/simulation-atom';
import { formatProjectJson } from '../utils/format-project-json';
import {
  normalizeConsoleNames,
  type ConsoleRename,
} from '../utils/console-store';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';
import styles from './ProjectFileContainer.module.scss';

/** 失敗の文言（ParseProjectError の文言は projectLoadErrorMessage が作る） */
export const PROJECT_FILE_MESSAGES = {
  fileReadFailed: 'ファイルを読み込めませんでした',
  storageNotFound:
    '保存したプロジェクトが見つかりません。別のタブで削除された可能性があります',
  storageUnavailable:
    'このブラウザでは保存・読み込みができません（プライベートモードなど）',
  storageQuota: '容量が足りません。不要な保存を削除してください',
  storageSaveUnavailable: 'このブラウザでは保存できません',
  storageListUnavailable:
    'このブラウザでは保存できません（プライベートモードなど）',
  storageInvalidName: '名前が正しくありません',
  sampleListFailed:
    'サンプルの一覧を読み込めませんでした。ページを再読み込みしてください',
  sampleLoadFailed:
    'サンプルを読み込めませんでした。ページを再読み込みしてください',
  editedDuringLoad: '読み込み中に回路が変更されたため、開くのを中止しました',
} as const;

/** 読み込み時にコンソール名を付け直したことの通知。空の名前は「（空）」と書く */
export function consoleRenameNotice(renamed: readonly ConsoleRename[]): string {
  const list = renamed
    .map((r) => `${r.from === '' ? '（空）' : r.from} → ${r.to}`)
    .join('、');
  return `重複・空のコンソール名を付け直しました: ${list}`;
}

/** 新規作成で開く空の回路 */
const EMPTY_PROJECT: CircuitJson = { wires: [] };

/** 破棄の確認の後に続ける操作 */
type PendingOpen = FileOpenAction;

/** 開いているダイアログ。2 つのダイアログが同時に開かないよう、1 つの判別共用体で持つ */
type DialogState =
  | { kind: 'none' }
  | { kind: 'sample'; loadingId: string | null }
  | { kind: 'browser-open'; list: ProjectStorageResult<StoredProjectMeta[]> }
  | {
      kind: 'browser-save';
      /** 開いたときに 1 回だけ取った既存の名前。null なら保存先が使えない */
      existingNames: string[] | null;
      error: string | null;
    }
  | { kind: 'discard'; then: PendingOpen };

/** ファイル名から拡張子を除く（full_adder.json → full_adder） */
function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/** 読み込み・削除の失敗の文言 */
function storageErrorMessage(error: ProjectStorageError): string {
  switch (error) {
    case 'not-found':
      return PROJECT_FILE_MESSAGES.storageNotFound;
    case 'quota':
      return PROJECT_FILE_MESSAGES.storageQuota;
    case 'invalid-name':
      return PROJECT_FILE_MESSAGES.storageInvalidName;
    case 'unavailable':
      return PROJECT_FILE_MESSAGES.storageUnavailable;
  }
}

/** ブラウザ保存の保存の失敗の文言（ダイアログ内に出す） */
function storageSaveErrorMessage(error: ProjectStorageError): string {
  switch (error) {
    case 'quota':
      return PROJECT_FILE_MESSAGES.storageQuota;
    case 'invalid-name':
      return PROJECT_FILE_MESSAGES.storageInvalidName;
    default:
      return PROJECT_FILE_MESSAGES.storageSaveUnavailable;
  }
}

export interface ProjectFileContainerProps {
  picker: TextFilePicker;
  downloader: TextFileDownloader;
  storage: ProjectStorage;
  parser: ProjectFileParser;
  catalog: SampleCatalog;
  /** 保存日時（テストで固定する） */
  now?: () => Date;
}

/**
 * ProjectFileContainer — ヘッダーのファイルメニューとプロジェクト名、各ダイアログ、操作の流れ（破棄の確認 → 読み込み → 検証 → 差し替え）を担う。
 * 読み書きの実体は注入されたサービス、差し替えは ProjectSession（useOpenProject）が行う。
 * 差し替えに成功するとこのコンポーネント自身も作り直されるので、その後は setState しない
 */
export function ProjectFileContainer({
  picker,
  downloader,
  storage,
  parser,
  catalog,
  now = () => new Date(),
}: ProjectFileContainerProps): React.ReactNode {
  const store = useStore();
  const openProject = useOpenProject();
  const source = useAtomValue(projectSourceAtom);
  const isDirty = useAtomValue(isDirtyAtom);
  const editLocked = useAtomValue(editLockedAtom);
  const markSaved = useSetAtom(markSavedAtom);
  // 開いた直後の通知は局所の state に写さず atom を直接読む（useState の初期化や描画の中で atom を消すと、
  // StrictMode の 2 回目の呼び出しが null を読んで通知が消える）
  const openNotice = useAtomValue(projectOpenNoticeAtom);
  const setOpenNotice = useSetAtom(projectOpenNoticeAtom);
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useBeforeUnload(isDirty);

  // 非同期の読み込みの要求の番号。読み込みを始めるたび・ダイアログを閉じるたびに進め、結果が届いたときに最新でなければ捨てる
  const requestRef = useRef(0);
  // 読み込みを始めた時点（破棄の確認に同意した時点、または確認が要らなかった時点）のプロジェクト。
  // 差し替えの直前に変わっていたら、読み込み中の編集を確認なしに捨てないよう中止する
  const baseProjectRef = useRef<CircuitJson | null>(null);

  const nextRequest = () => ++requestRef.current;
  const isLatest = (token: number) => token === requestRef.current;

  // バグ修正: 差し替え（新規作成など）でこのコンテナが作り直されても、古いコンテナで始めたファイルの読み込みの
  // Promise は生きていて、古い requestRef の番号のままなので「最新」と判定され、古い store で未保存の変更を確かめて
  // 新しいプロジェクトを確認なしに差し替えていた。アンマウントで番号を進めて、届いた結果を捨てる
  // （startOpen でもすべての操作で番号を進め、ProjectSession の openProject も古い世代からの呼び出しを拒否する）
  useEffect(
    () => () => {
      requestRef.current++;
    },
    []
  );

  const closeDialog = () => {
    nextRequest();
    setDialog({ kind: 'none' });
  };

  /** テキストを検証して差し替える。差し替えたら true（以後 setState しない） */
  const completeOpen = (text: string, nextSource: ProjectSource): boolean => {
    const result = parser.parse(text);
    if (!result.ok) {
      setErrorMessage(projectLoadErrorMessage(result.error));
      return false;
    }
    if (store.get(projectAtom) !== baseProjectRef.current) {
      setErrorMessage(PROJECT_FILE_MESSAGES.editedDuringLoad);
      return false;
    }
    // 重複・空のコンソール名は ConsoleRef { name } で指せないので、読み込み時に付け直す（I-1）。
    // 読み込みの直後はコンソールを指すもの（タブ・選択）がないので、参照の追従は要らない
    const normalized = normalizeConsoleNames(result.project);
    const opened = openProject(normalized.project, nextSource, {
      // 付け直したら、ファイルの内容と違うので「変更あり」で開く（付け直さなければ同じ参照で「変更なし」）
      savedProject: result.project,
      notice:
        normalized.renamed.length > 0
          ? consoleRenameNotice(normalized.renamed)
          : null,
    });
    if (!opened) {
      setErrorMessage(EDIT_LOCK_MESSAGES.simulationOpen);
      return false;
    }
    return true;
  };

  /** 破棄の確認の後（または確認が要らないとき）に、選んだ操作を始める */
  const startOpen = (action: PendingOpen) => {
    // どの操作を始めても、それより前に始めた読み込みの結果は捨てる
    const token = nextRequest();
    baseProjectRef.current = store.get(projectAtom);
    switch (action) {
      case 'new':
        if (!openProject(EMPTY_PROJECT, { kind: 'new' })) {
          setDialog({ kind: 'none' });
          setErrorMessage(EDIT_LOCK_MESSAGES.simulationOpen);
        }
        return;
      case 'file': {
        setDialog({ kind: 'none' });
        // ユーザー操作（メニュー・確認のボタンのクリック）の中で呼ぶ
        picker.pick(PROJECT_FILE_ACCEPT).then(
          (file) => {
            if (!file || !isLatest(token)) return;
            completeOpen(file.text, {
              kind: 'file',
              name: stripExtension(file.name),
            });
          },
          (e: unknown) => {
            if (!isLatest(token)) return;
            setErrorMessage(
              e instanceof ProjectLoadError
                ? projectLoadErrorMessage(e.error)
                : PROJECT_FILE_MESSAGES.fileReadFailed
            );
          }
        );
        return;
      }
      case 'browser':
        setDialog({ kind: 'browser-open', list: storage.list() });
        return;
      case 'sample':
        setDialog({ kind: 'sample', loadingId: null });
        return;
    }
  };

  const handleOpen = (action: FileOpenAction) => {
    if (editLocked) return;
    if (isDirty) {
      setDialog({ kind: 'discard', then: action });
      return;
    }
    startOpen(action);
  };

  const openFromBrowser = (name: string) => {
    nextRequest();
    const loaded = storage.load(name);
    if (!loaded.ok) {
      setErrorMessage(storageErrorMessage(loaded.error));
      // 別のタブで消されたスロットを一覧に残さない
      setDialog({ kind: 'browser-open', list: storage.list() });
      return;
    }
    completeOpen(loaded.value, { kind: 'browser', name });
  };

  const removeFromBrowser = (name: string) => {
    const removed = storage.remove(name);
    if (!removed.ok) setErrorMessage(storageErrorMessage(removed.error));
    setDialog({ kind: 'browser-open', list: storage.list() });
  };

  const openSample = (entry: SampleEntry) => {
    // 読み込み中は、ほかの項目を選んでも無視する
    if (dialog.kind !== 'sample' || dialog.loadingId !== null) return;
    const token = nextRequest();
    setDialog({ kind: 'sample', loadingId: entry.id });
    const stopLoading = () =>
      setDialog((d) =>
        d.kind === 'sample' ? { kind: 'sample', loadingId: null } : d
      );
    catalog.loadText(entry.id).then(
      (text) => {
        if (!isLatest(token)) return;
        const replaced = completeOpen(text, {
          kind: 'sample',
          id: entry.id,
          title: entry.title,
        });
        if (!replaced) stopLoading();
      },
      () => {
        if (!isLatest(token)) return;
        setErrorMessage(PROJECT_FILE_MESSAGES.sampleLoadFailed);
        stopLoading();
      }
    );
  };

  const handleSave = (action: FileSaveAction) => {
    if (action === 'file') {
      downloader.download(
        toJsonFileName(defaultSaveName(source)),
        formatProjectJson(store.get(projectAtom))
      );
      // ブラウザのダウンロードの成否・取り消しは検出できないので、始めた時点で保存したとみなす。
      // 出どころは変えない（ファイル名の置き換え（a/b → a_b）・サンプルの題名・「無題」を失わず、
      // 次のブラウザ保存の既定名も元のまま）
      markSaved(source);
      return;
    }
    const listed = storage.list();
    setDialog({
      kind: 'browser-save',
      existingNames: listed.ok ? listed.value.map((m) => m.name) : null,
      error: null,
    });
  };

  const saveToBrowser = (name: string) => {
    const key = normalizeProjectName(name);
    const saved = storage.save(
      key,
      JSON.stringify(store.get(projectAtom)),
      now()
    );
    if (saved.ok) {
      markSaved({ kind: 'browser', name: key });
      setDialog({ kind: 'none' });
      return;
    }
    setDialog((d) =>
      d.kind === 'browser-save'
        ? {
            ...d,
            error: storageSaveErrorMessage(saved.error),
          }
        : d
    );
  };

  const name = projectDisplayName(source);

  return (
    <>
      <FileMenuButton
        openDisabledReason={
          editLocked ? EDIT_LOCK_MESSAGES.simulationOpen : undefined
        }
        onOpen={handleOpen}
        onSave={handleSave}
      />
      <span
        role="group"
        aria-label={isDirty ? `${name}（未保存の変更あり）` : name}
        className={styles.project}
      >
        <span className={styles.projectName} title={name}>
          {name}
        </span>
        {isDirty && (
          <span aria-hidden="true" className={styles.dirtyMark}>
            ●
          </span>
        )}
      </span>
      {dialog.kind === 'discard' && (
        <DiscardChangesDialog
          onCancel={() => setDialog({ kind: 'none' })}
          onConfirm={() => startOpen(dialog.then)}
        />
      )}
      {dialog.kind === 'sample' && (
        <OpenSampleDialog
          listSamples={() => catalog.list()}
          listFailedMessage={PROJECT_FILE_MESSAGES.sampleListFailed}
          loadingId={dialog.loadingId}
          onSelect={openSample}
          onClose={closeDialog}
        />
      )}
      {dialog.kind === 'browser-open' && (
        <BrowserProjectsDialog
          list={dialog.list}
          unavailableMessage={PROJECT_FILE_MESSAGES.storageListUnavailable}
          onOpen={openFromBrowser}
          onRemove={removeFromBrowser}
          onClose={closeDialog}
        />
      )}
      {dialog.kind === 'browser-save' && (
        <SaveToBrowserDialog
          initialName={defaultSaveName(source)}
          existingNames={dialog.existingNames}
          saveError={dialog.error}
          unavailableMessage={PROJECT_FILE_MESSAGES.storageSaveUnavailable}
          onNameChange={() =>
            setDialog((d) =>
              d.kind === 'browser-save' && d.error !== null
                ? { ...d, error: null }
                : d
            )
          }
          onSave={saveToBrowser}
          onClose={closeDialog}
        />
      )}
      {openNotice !== null && (
        // 付け直した名前の一覧を読み切れるよう、自動で閉じない（tone は error しかないので警告にも使う）
        <Toast
          message={openNotice}
          tone="error"
          durationMs={0}
          onClose={() => setOpenNotice(null)}
        />
      )}
      {errorMessage && (
        <ErrorPopup
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />
      )}
    </>
  );
}
