/**
 * Bundles the MCP client into one file with its dependencies, which a
 * packaged app carries as a resource (PRODUCT_DESIGN.md > MCP Server >
 * Connecting a client). Run from the repository root by
 * `npm run build:mcp-client`; needs only Node to run.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const pkg = dirname(fileURLToPath(import.meta.url))

export default {
  root: pkg,
  logLevel: 'warn',
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: resolve(pkg, 'src/index.ts'),
    outDir: resolve(pkg, '../../src-tauri/resources/mcp'),
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      output: { format: 'es', entryFileNames: 'nodus-mcp-server.mjs', codeSplitting: false },
    },
  },
}
