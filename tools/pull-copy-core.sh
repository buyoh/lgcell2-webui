#!/bin/bash
#
# lgcell2-core の作業ツリーから、webui が持つ写しを更新する。
#
#   ../lgcell2-core/pkg/                                  -> packages/lgcell2-core/
#   ../lgcell2-core/resources/tests/simulation/example/   -> packages/lgcell2-example/
#   ../lgcell2-core/docs/spec/                            -> docs-ai/lgcell2-core/spec/
#
# 使い方:
#   tools/pull-copy-core.sh [--build] [CORE_DIR]
#
#   --build   写す前に core で release ビルド（NO_DEBUG=true ./build-wasm.sh）を実行する
#   CORE_DIR  lgcell2-core の場所（既定: ../lgcell2-core。環境変数 LGCELL2_CORE_DIR でも指定できる）
#
# 写し先にあって写し元にないファイルは消す（古い生成物・消えたサンプルを残さないため）。
# ただし webui 側で管理する次のファイルは上書き・削除しない:
#   packages/lgcell2-core/.gitignore
#   packages/lgcell2-example/{package.json,index.json,README.md}

set -eu

WEBUI_DIR="$(cd "$(dirname "$0")/.." && pwd)"

BUILD=false
CORE_ARG=""
for arg in "$@"; do
  case "$arg" in
    --build) BUILD=true ;;
    -h | --help)
      sed -n '2,/^$/p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    -*)
      echo "error: unknown option: $arg" >&2
      exit 2
      ;;
    *) CORE_ARG="$arg" ;;
  esac
done

CORE_DIR="${CORE_ARG:-${LGCELL2_CORE_DIR:-$WEBUI_DIR/../lgcell2-core}}"
if [ ! -d "$CORE_DIR" ]; then
  echo "error: lgcell2-core not found: $CORE_DIR" >&2
  exit 1
fi
CORE_DIR="$(cd "$CORE_DIR" && pwd)"

SRC_PKG="$CORE_DIR/pkg"
SRC_EXAMPLE="$CORE_DIR/resources/tests/simulation/example"
SRC_SPEC="$CORE_DIR/docs/spec"

DST_PKG="$WEBUI_DIR/packages/lgcell2-core"
DST_EXAMPLE="$WEBUI_DIR/packages/lgcell2-example"
DST_SPEC="$WEBUI_DIR/docs-ai/lgcell2-core/spec"

# core の版を表示する。未コミットの変更があれば、写しが版と一致しないことを警告する
CORE_REV="$(git -C "$CORE_DIR" rev-parse --short HEAD)"
echo "lgcell2-core: $CORE_DIR ($CORE_REV)"
if [ -n "$(git -C "$CORE_DIR" status --porcelain)" ]; then
  echo "warning: lgcell2-core has uncommitted changes; the copy will not match $CORE_REV" >&2
fi

if [ "$BUILD" = true ]; then
  echo "building wasm (release) ..."
  (cd "$CORE_DIR" && NO_DEBUG=true ./build-wasm.sh)
fi

for src in "$SRC_PKG" "$SRC_EXAMPLE" "$SRC_SPEC"; do
  if [ ! -d "$src" ]; then
    echo "error: source not found: $src" >&2
    [ "$src" = "$SRC_PKG" ] && echo "hint: run with --build, or run 'NO_DEBUG=true ./build-wasm.sh' in lgcell2-core" >&2
    exit 1
  fi
done
if [ ! -f "$SRC_PKG/lgcell2_core_bg.wasm" ]; then
  echo "error: $SRC_PKG has no lgcell2_core_bg.wasm (build it first)" >&2
  exit 1
fi

echo "copy: pkg/ -> packages/lgcell2-core/"
rsync -a --delete --exclude='/.gitignore' "$SRC_PKG/" "$DST_PKG/"

echo "copy: resources/tests/simulation/example/ -> packages/lgcell2-example/"
rsync -a --delete \
  --exclude='/package.json' --exclude='/index.json' --exclude='/README.md' \
  "$SRC_EXAMPLE/" "$DST_EXAMPLE/"

echo "copy: docs/spec/ -> docs-ai/lgcell2-core/spec/"
mkdir -p "$DST_SPEC"
rsync -a --delete "$SRC_SPEC/" "$DST_SPEC/"

# パッケージ名が変わると import 'lgcell2-core' が解決できなくなる
PKG_NAME="$(node -p "require('$DST_PKG/package.json').name")"
if [ "$PKG_NAME" != "lgcell2-core" ]; then
  echo "warning: packages/lgcell2-core/package.json name is '$PKG_NAME' (expected 'lgcell2-core')" >&2
fi

# サンプルの目録（index.json）とディレクトリの過不足を確かめる
node - "$DST_EXAMPLE" <<'EOF'
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
const ids = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).samples.map((s) => s.id);
const dirs = fs
  .readdirSync(dir, { withFileTypes: true })
  .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'circuit.json')))
  .map((e) => e.name);
const missing = dirs.filter((d) => !ids.includes(d));
const stale = ids.filter((id) => !dirs.includes(id));
if (missing.length) console.error(`warning: not in index.json: ${missing.join(', ')}`);
if (stale.length) console.error(`warning: in index.json but no directory: ${stale.join(', ')}`);
EOF

cat <<EOF

done (lgcell2-core $CORE_REV). next:
  - update the core version in README.md and packages/lgcell2-example/README.md
  - npm install        # if packages/lgcell2-core/package.json changed
  - npm run lint && npm run test:all
EOF
