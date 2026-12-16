import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

const target = process.env.LOCAL_API_URL || 'http://127.0.0.1:8080';
const proxy = { '^/api(?:/|$)': target, '^/actuator/health$': target };

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy,
    fs: {deny: ['**/.env*', '**/*.env', '**/*.env.*', '**/.workbench*', '**/backend/**', '**/.git/**']},
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {port: 3000, proxy},
});
