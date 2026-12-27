// import.meta.glob の型。vite/client は使わない（*.module.scss などの宣言が下の宣言と重なり、宣言順の問題を再び起こしうるため）
/// <reference types="vite/types/import-meta.d.ts" />

// `*.module.scss` を先に宣言する。
// TypeScript は、`*` より前の部分の長さが同じワイルドカード宣言が複数あると、先に宣言されたものを使う。
// `*.scss` を先に書くと CSS Modules の styles が any になり、型が効かない。
declare module '*.module.scss' {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
declare module '*.css';
declare module '*.scss';
