/** Build-time flag (esbuild define): true in the Firefox build. */
declare const __FIREFOX__: boolean;

declare module '*.css' {
  const text: string;
  export default text;
}

/** Build-time identity (esbuild define, scripts/build.ts): the commit the build came from and its date. */
declare const __BUILD__: { readonly commit: string; readonly date: string };
