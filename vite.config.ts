import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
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
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules\/three\// }] } },
    },
  },
  server: { host: '127.0.0.1' },
})
