import { defineConfig } from 'vite'
import { execFileSync } from 'node:child_process'
import pkg from './package.json' with { type: 'json' }

// Stamp the running build, including an offline copy. Never query GitHub
// from the browser for a version that may be newer than the installed lab.
function revision() {
  if (/^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA ?? '')) return process.env.GITHUB_SHA
  try {
    return execFileSync('git', ['--no-pager', 'rev-parse', '--verify', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true' },
      timeout: 2000,
    }).trim()
  } catch {
    return '' // Source archive without a Git checkout.
  }
}

export default defineConfig({
  base: './',
  define: {
    'import.meta.env.CB_VERSION': JSON.stringify(pkg.version),
    'import.meta.env.CB_REVISION': JSON.stringify(revision()),
  },
  // Share the very same camera and curve modules between the SVG hit layer
  // and the optional WebGL renderer. The prebuilt three.core.js is monolithic.
  resolve: { alias: [{ find: /^three$/, replacement: 'three/src/Three.js' }] },
  plugins: [
    {
      name: 'lesson-index',
      apply: 'serve',
      async transformIndexHtml(html, { server }) {
        if (!server || !html.includes('<!--lessons-->')) return
        const { catalogue } = await server.ssrLoadModule('/tools/catalogue.tsx')
        return catalogue(html)
      },
    },
  ],
  build: {
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      input: ['index.html', 'notebook/index.html'],
      // These libraries change independently of the lessons. A new worksheet
      // should not invalidate the cached renderer, editor or React runtime.
      output: {
        codeSplitting: {
          groups: [
            { name: 'projection', test: /node_modules[\\/]three[\\/]/, tags: ['$initial'] },
            { name: 'webgl', test: /node_modules[\\/]three[\\/]/ },
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            // Share one initial chunk across the bench and instrument panels.
            // Keep the offline installer independent for the lesson catalogue.
            {
              name: 'lab',
              test: /[\\/](?:packages|fixtures|apps[\\/]web)[\\/](?!offline\.ts)/,
              tags: ['$initial'],
              minShareCount: 2,
            },
            {
              name: 'editor',
              test: /node_modules\/(@codemirror|codemirror|@lezer|@marijn|style-mod|crelt|w3c-keyname)\//,
            },
          ],
        },
      },
    },
  },
  server: { host: '127.0.0.1' },
})
