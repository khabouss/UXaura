import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { index: 'src/index.jsx' },
  format: ['esm', 'cjs'],
  outExtension({ format }) {
    return { js: format === 'cjs' ? '.cjs' : '.js' }
  },
  external: ['react', 'react-dom'],
  clean: true,
  sourcemap: true,
  minify: false,
  // Every export is a hook, a component using hooks, or a browser-only
  // helper — mark the bundle as client code so Next.js App Router server
  // components can import it directly.
  banner: { js: '"use client";' },
  esbuildOptions(options) {
    options.jsx = 'automatic'
  },
})
