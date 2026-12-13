/*
 * 型の上での検査。core の型の変更（文字列の変更など）に、型検査で気付けるようにする。
 * 例: export type Check = Assert<Equal<A, B>>;（使われない局所の型は ESLint がエラーにするので export する）
 */

/** A と B が同じ型なら true、違えば false */
export type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

/** T が true でなければ型エラーにする */
export type Assert<T extends true> = T;
