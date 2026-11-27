import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function cloudflareAnalyticsPlugin(rawToken) {
  const token = (rawToken ?? '').trim();
  const isValidToken = /^[a-zA-Z0-9_-]{8,64}$/.test(token);

  return {
    name: 'alysion-cloudflare-analytics',
    transformIndexHtml() {
      if (!isValidToken) {
        return [];
      }

      return [
        {
          tag: 'script',
          attrs: {
            defer: true,
            src: 'https://static.cloudflareinsights.com/beacon.min.js',
            'data-cf-beacon': JSON.stringify({ token }),
          },
          injectTo: 'body',
        },
      ];
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cfToken =
    process.env.VITE_CF_ANALYTICS_TOKEN ?? env.VITE_CF_ANALYTICS_TOKEN ?? '';

  return {
    plugins: [
      react(),
      tailwindcss(),
      cloudflareAnalyticsPlugin(cfToken),
    ],
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
        '/images': {
          target: 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },
  };
});
