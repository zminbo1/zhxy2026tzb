import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // 联调测试需要先启动网站服务（见 README），默认不跑；设置 MP_E2E_BASE 后才包含
    exclude: process.env.MP_E2E_BASE ? [] : ['tests/e2e.test.ts'],
    testTimeout: 60000,
    pool: 'forks',
  },
});
