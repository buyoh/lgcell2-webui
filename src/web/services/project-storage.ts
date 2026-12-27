/** ブラウザ保存の 1 件のメタデータ */
export interface StoredProjectMeta {
  name: string;
  /** 保存日時。meta が壊れていれば null */
  savedAt: Date | null;
  /** テキストの長さ（文字数）。meta が壊れていれば null */
  length: number | null;
}

/**
 * 保存先の操作の失敗。unavailable: localStorage を使えない / quota: 容量超過 / not-found: 指定した名前がない /
 * invalid-name: 保存の名前が規則（projectNameViolation）に反する
 */
export type ProjectStorageError =
  | 'unavailable'
  | 'quota'
  | 'not-found'
  | 'invalid-name';

/** 保存先の操作の結果 */
export type ProjectStorageResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ProjectStorageError };

/** 名前を付けたプロジェクトのテキストを保存する場所 */
export interface ProjectStorage {
  /** 保存日時の新しい順 */
  list(): ProjectStorageResult<StoredProjectMeta[]>;
  /** name は list の名前そのまま（前後の空白を除かない） */
  load(name: string): ProjectStorageResult<string>;
  /** name は前後の空白を除いてキーにする。規則に反する名前は invalid-name */
  save(name: string, text: string, now: Date): ProjectStorageResult<void>;
  /** name は list の名前そのまま（前後の空白を除かない） */
  remove(name: string): ProjectStorageResult<void>;
}

/** 名前の長さの上限（文字数。前後の空白を除いた後） */
export const PROJECT_NAME_MAX_LENGTH = 100;

/** 名前の前後の空白を除く。保存のキー・上書きの判定・UI の比較で共有する */
export function normalizeProjectName(name: string): string {
  return name.trim();
}

/** 名前の規則（前後の空白を除いて 1 文字以上 PROJECT_NAME_MAX_LENGTH 文字以下）に反する理由。守っていれば null */
export function projectNameViolation(
  name: string
): 'empty' | 'too-long' | null {
  const normalized = normalizeProjectName(name);
  if (normalized === '') return 'empty';
  if ([...normalized].length > PROJECT_NAME_MAX_LENGTH) return 'too-long';
  return null;
}

/** キーの形式の版 v1。形式を変えるときに古いキーと区別する */
const KEY_PREFIX = 'lgcell2.project.v1.';
const META_PREFIX = `${KEY_PREFIX}meta.`;
const DATA_PREFIX = `${KEY_PREFIX}data.`;

const metaKey = (name: string) => META_PREFIX + name;
const dataKey = (name: string) => DATA_PREFIX + name;

/** 容量超過の例外か（Firefox の古い名前 NS_ERROR_DOM_QUOTA_REACHED も含める）。ほかの例外は使えない保存先とみなす */
function toStorageError(e: unknown): ProjectStorageError {
  const name =
    typeof e === 'object' && e !== null && 'name' in e
      ? (e as { name: unknown }).name
      : undefined;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
    ? 'quota'
    : 'unavailable';
}

const failure = (error: ProjectStorageError) => ({ ok: false, error }) as const;

/** meta の値を読む。JSON でない・形が違えば日時・大きさは不明（null） */
function parseMeta(name: string, raw: string | null): StoredProjectMeta {
  try {
    const value: unknown = JSON.parse(raw ?? '');
    if (typeof value === 'object' && value !== null) {
      const { savedAt, length } = value as {
        savedAt?: unknown;
        length?: unknown;
      };
      const date = typeof savedAt === 'string' ? new Date(savedAt) : null;
      return {
        name,
        savedAt: date && !Number.isNaN(date.getTime()) ? date : null,
        length: typeof length === 'number' ? length : null,
      };
    }
  } catch {
    // 壊れた meta も一覧には出す
  }
  return { name, savedAt: null, length: null };
}

/** 保存日時の新しい順。日時が不明なものは後ろに置く */
function compareBySavedAtDesc(
  a: StoredProjectMeta,
  b: StoredProjectMeta
): number {
  const ta = a.savedAt?.getTime() ?? -Infinity;
  const tb = b.savedAt?.getTime() ?? -Infinity;
  if (ta !== tb) return tb > ta ? 1 : -1;
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

/**
 * localStorage に保存する本番の実装。スロットごとに meta（小さい JSON）と data（テキスト）の 2 キーを持ち、
 * 一覧は meta のキーの列挙で作る（インデックス用のキーを持たない）。
 * 保存先は関数で受け取り、参照の例外も try の中で扱う（localPreferenceStorage と同じ理由）。
 * 設定の保存先と違い、失敗は握りつぶさずに返す（プロジェクトの保存の失敗は利用者に伝えないとデータを失う）
 */
export function localProjectStorage(
  getStorage: () => Storage = () => window.localStorage
): ProjectStorage {
  return {
    list() {
      try {
        const storage = getStorage();
        const metas: StoredProjectMeta[] = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key === null || !key.startsWith(META_PREFIX)) continue;
          const name = key.slice(META_PREFIX.length);
          metas.push(parseMeta(name, storage.getItem(key)));
        }
        return { ok: true, value: metas.sort(compareBySavedAtDesc) };
      } catch (e) {
        return failure(toStorageError(e));
      }
    },

    load(name) {
      try {
        // バグ修正: 以前は load / remove でも前後の空白を除いていたため、キーの名前に空白を含むスロット
        // （ほかの版や手で書いたもの）は一覧に出るのに開けず・消せなかった。除くのは save だけにする
        const text = getStorage().getItem(dataKey(name));
        return text === null ? failure('not-found') : { ok: true, value: text };
      } catch (e) {
        return failure(toStorageError(e));
      }
    },

    save(name, text, now) {
      if (projectNameViolation(name) !== null) return failure('invalid-name');
      const key = normalizeProjectName(name);
      let storage: Storage;
      try {
        storage = getStorage();
      } catch (e) {
        return failure(toStorageError(e));
      }
      try {
        // 上書きの判定は meta の有無で行う（data だけ残ったゴミは新規として扱う）
        const isOverwrite = storage.getItem(metaKey(key)) !== null;
        const previousData = isOverwrite ? storage.getItem(dataKey(key)) : null;
        // data → meta の順に書く。setItem は失敗したら値を変えないので、data の失敗では元の保存は壊れない
        try {
          storage.setItem(dataKey(key), text);
        } catch (e) {
          return failure(toStorageError(e));
        }
        try {
          storage.setItem(
            metaKey(key),
            JSON.stringify({ savedAt: now.toISOString(), length: text.length })
          );
        } catch (e) {
          try {
            if (isOverwrite && previousData !== null) {
              // 上書きなら元の data を書き戻す（消すと元の保存も新しい保存も失われ、開けないスロットが残る）
              storage.setItem(dataKey(key), previousData);
            } else {
              // 新規なら一覧に出ないゴミを残さない
              storage.removeItem(dataKey(key));
            }
          } catch {
            // 書き戻しも失敗したら新しい data を残す（古い meta と食い違うが、開けるスロットとして残り、何も失わない）
          }
          return failure(toStorageError(e));
        }
        return { ok: true, value: undefined };
      } catch (e) {
        return failure(toStorageError(e));
      }
    },

    remove(name) {
      const key = name;
      try {
        const storage = getStorage();
        // meta → data の順に消す（途中で失敗しても一覧からは消える）
        storage.removeItem(metaKey(key));
        storage.removeItem(dataKey(key));
        return { ok: true, value: undefined };
      } catch (e) {
        return failure(toStorageError(e));
      }
    },
  };
}
