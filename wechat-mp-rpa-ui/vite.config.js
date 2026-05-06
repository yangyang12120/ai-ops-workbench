import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

export default defineConfig({
  plugins: [vue()],
  base: '/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'D:/www/wechat-mp-rpa/frontend/dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        login: path.resolve(__dirname, 'login.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('plugin-vue:export-helper')) {
            return 'vue-core'
          }

          if (id.includes('node_modules')) {
            if (id.includes('/three/') || id.includes('\\three\\')) {
              return 'three-vendor'
            }

            if (
              id.includes('@tiptap') ||
              id.includes('prosemirror') ||
              id.includes('lowlight') ||
              id.includes('highlight.js')
            ) {
              return 'editor-vendor'
            }

            if (
              id.includes('/vue/') ||
              id.includes('\\vue\\') ||
              id.includes('pinia') ||
              id.includes('vue-router')
            ) {
              return 'vue-core'
            }

            if (id.includes('axios') || id.includes('marked')) {
              return 'app-vendor'
            }

            return 'vendor'
          }

          if (id.includes('/src/components/scene-operation/DocEditor.vue') || id.includes('\\src\\components\\scene-operation\\DocEditor.vue')) {
            return 'doc-editor'
          }

          if (id.includes('/src/components/scene-operation/PrManagementWorkbench.vue') || id.includes('\\src\\components\\scene-operation\\PrManagementWorkbench.vue')) {
            return 'pr-management'
          }

          if (
            id.includes('/src/components/scene-operation/SopKanban.vue') ||
            id.includes('\\src\\components\\scene-operation\\SopKanban.vue') ||
            id.includes('/src/components/scene-operation/SopEngine.vue') ||
            id.includes('\\src\\components\\scene-operation\\SopEngine.vue')
          ) {
            return 'ops-tools'
          }
        },
      },
    },
  },
  server: {
    proxy: {
      '/api':              'http://localhost:3088',
      '/logs':             'http://localhost:3088',
      '/files':            'http://localhost:3088',  // /files/my_assets/...
      '/storage':          'http://localhost:3088',  // /storage/uploads /storage/generated
    },
  },
})
