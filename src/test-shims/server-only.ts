// Empty stub for Next's `server-only` module. Vitest aliases
// `import "server-only"` to this file so modules that use the
// guard can be imported from tests without installing the package
// as a dev dep. Tests run in `environment: "node"` so there is no
// client context to guard against.
export {};
