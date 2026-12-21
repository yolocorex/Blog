import fs from 'fs';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import compression from 'vite-plugin-compression';
import react from '@vitejs/plugin-react';
// 打包体积分析工具（按需安装并取消注释以生成 stats.html）
// import { visualizer } from 'rollup-plugin-visualizer';

const packageJsonPath = fileURLToPath(new URL('./package.json', import.meta.url));
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as { version?: string };
const version = packageJson.version ?? '0.0.0';

const resolveSourcemap = (value?: string): boolean | 'inline' | 'hidden' => {
  if (value === 'true') return true;
  if (value === 'hidden' || value === 'inline') return value;
  return false;
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawProxyPrefix = (env.VITE_PROXY_PREFIX || '/yolo').trim();
  const proxyPrefix = rawProxyPrefix.replace(/\/+$/, '') || '/';
  const proxyTarget = env.DEV_PROXY_TARGET || env.VITE_DEV_PROXY_TARGET || 'http://localhost:8090';
  const sourcemap = resolveSourcemap(env.VITE_BUILD_SOURCEMAP);
  const shouldMountProxy = proxyPrefix.startsWith('/') && proxyPrefix !== '/';
  const proxyPrefixReg = shouldMountProxy
    ? new RegExp(`^${proxyPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=/|$)`)
    : null;

  return {
    server: {
      port: 3000,
      open: true,
      cors: true,
      ...(shouldMountProxy && proxyPrefixReg
        ? {
            proxy: {
              [proxyPrefix]: {
                target: proxyTarget,
                changeOrigin: true,
                rewrite: (path) => path.replace(proxyPrefixReg, '') || '/'
              }
            }
          }
        : {})
    },

    build: {
      // 通过 .env* 的 VITE_BUILD_SOURCEMAP 控制（支持 false / true / hidden / inline）
      sourcemap,

      // 使用 terser 压缩并移除 debugger / 指定 console 与注释
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_debugger: true,
          pure_funcs: ['console.log', 'console.info']
        },
        format: {
          comments: false
        }
      },

      rollupOptions: {
        output: {
          format: 'esm',
          chunkFileNames: 'static/js/[name]-[hash].js',
          entryFileNames: 'static/js/[name]-[hash].js',
          assetFileNames: 'static/[ext]/[name]-[hash].[ext]',

          // 统一转为 POSIX 斜杠以兼容 Windows 与 macOS；仅对首屏常驻框架拆包，
          // 重型懒加载依赖（MarkdownEditor / ArticleDetail / ECharts）交由 Rollup 自动归入各自异步路由 chunk，
          // 避免 vite/preload-helper 落入懒加载包导致 index.html 首屏预加载重型依赖
          manualChunks: (id: string) => {
            const normalizedId = id.replace(/\\/g, '/');

            if (
              normalizedId.includes('vite/preload-helper') ||
              normalizedId.includes('commonjsHelpers')
            ) {
              return 'vendor-react';
            }

            if (!normalizedId.includes('node_modules/')) return;

            if (
              normalizedId.includes('node_modules/react/') ||
              normalizedId.includes('node_modules/react-dom/') ||
              normalizedId.includes('node_modules/scheduler/') ||
              normalizedId.includes('node_modules/react-router') ||
              normalizedId.includes('node_modules/@remix-run/router/') ||
              normalizedId.includes('node_modules/@reduxjs/toolkit/') ||
              normalizedId.includes('node_modules/react-redux/') ||
              normalizedId.includes('node_modules/immer/')
            ) {
              return 'vendor-react';
            }
          }
        }
      }
    },

    define: {
      'import.meta.env.__APP_VERSION__': JSON.stringify(version)
    },

    plugins: [
      react(),
      compression({
        algorithm: 'gzip',
        ext: '.gz',
        threshold: 10240,
        filter: /\.(js|mjs|json|css|html|svg)$/i
      })
    ],

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    }
  };
});
