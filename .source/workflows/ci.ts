import { defineWorkflow, pullRequest, push, setup } from '@tanstack-source/ci'

export default defineWorkflow('ci', {
  on: [push({ branches: ['main'] }), pullRequest()],
  cancelOlderRuns: true,
})
  .job('quality', {
    inputs: [
      'src/**',
      'tests/**',
      'db/**',
      'public/**',
      'scripts/**',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'tsconfig.json',
      'astro.config.mjs',
      'cloudflare.config.ts',
      'eslint.config.mjs',
      'knip.json',
      'vitest.config.ts',
      '.prettierrc.json',
      '.prettierignore',
      '.nvmrc',
    ],
    egress: ['registry.npmjs.org', 'nodejs.org'],
    steps: [
      setup.node(),
      setup.pnpm(),
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      {
        name: 'Run static quality & zero-mock tests',
        run: 'pnpm run check:ci',
        env: { ASTRO_TELEMETRY_DISABLED: '1' },
      },
      {
        name: 'Build application',
        run: 'pnpm run build',
        env: { ASTRO_TELEMETRY_DISABLED: '1' },
        cache: {
          inputs: [
            'src/**',
            'public/**',
            'db/**',
            'astro.config.mjs',
            'cloudflare.config.ts',
            'package.json',
            'pnpm-lock.yaml',
            'tsconfig.json',
          ],
          outputs: ['dist'],
        },
      },
    ],
  })
  .job('e2e', {
    image: 'browser',
    size: 'medium',
    inputs: [
      'src/**',
      'tests/e2e/**',
      'db/**',
      'public/**',
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'tsconfig.json',
      'astro.config.mjs',
      'cloudflare.config.ts',
      'playwright.config.ts',
      '.nvmrc',
    ],
    egress: [
      'registry.npmjs.org',
      'nodejs.org',
      'cdn.playwright.dev',
      'playwright.download.prss.microsoft.com',
      'storage.googleapis.com',
    ],
    steps: [
      setup.node(),
      setup.pnpm(),
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      {
        name: 'Install Chromium for Playwright',
        run: 'pnpm exec playwright install chromium',
        env: { PLAYWRIGHT_BROWSERS_PATH: '.cache/ms-playwright' },
        cache: {
          inputs: ['pnpm-lock.yaml'],
          outputs: ['.cache/ms-playwright'],
        },
      },
      {
        name: 'Run Playwright E2E & WCAG 2.2 AA audits',
        run: 'pnpm run test:e2e',
        env: {
          ASTRO_TELEMETRY_DISABLED: '1',
          PLAYWRIGHT_BROWSERS_PATH: '.cache/ms-playwright',
        },
      },
    ],
  })
  .requireAll('gate', { needs: ['quality', 'e2e'] })
