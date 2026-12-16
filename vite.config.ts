import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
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
