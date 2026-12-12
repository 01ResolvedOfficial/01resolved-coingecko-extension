declare module '*.css?raw' {
  const css: string;
  export default css;
}

declare module '*.css' {
  const css: string;
  export default css;
}

/** Set by the build: true only in a local `--fixtures` build, which reads recorded responses instead of the network. */
declare const __FIXTURES__: boolean;
