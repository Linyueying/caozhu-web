import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const processRef = (globalThis as any).process;
  const processEnv = processRef?.env ?? {};
  const env = loadEnv(mode, processRef.cwd(), '');
  const deepseekApiKey = env.DEEPSEEK_API_KEY || env.API_KEY || processEnv.DEEPSEEK_API_KEY || processEnv.API_KEY || '';
  const deepseekApiBaseUrl = env.DEEPSEEK_API_BASE_URL || processEnv.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com';
  const deepseekModel = env.DEEPSEEK_MODEL || processEnv.DEEPSEEK_MODEL || 'deepseek-v4-flash';

  return {
    plugins: [react()],
    // 关键配置：设置为相对路径 './'，这样无论部署在什么子目录下都能找到资源
    base: './',
    define: {
      __DEEPSEEK_API_KEY__: JSON.stringify(deepseekApiKey),
      __DEEPSEEK_API_BASE_URL__: JSON.stringify(deepseekApiBaseUrl),
      __DEEPSEEK_MODEL__: JSON.stringify(deepseekModel),
    }
  };
});
