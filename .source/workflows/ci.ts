import { defineWorkflow, pullRequest, push, setup } from '@tanstack-source/ci'

export default defineWorkflow('ci', {
  on: [push({ branches: ['main'] }), pullRequest()],
  cancelOlderRuns: true,
})
  .job('quality', {
    egress: ['registry.npmjs.org', 'nodejs.org'],
    steps: [
      setup.pnpm(),
      setup.node(),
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
      },
    ],
  })
  .job('e2e', {
    image: 'browser',
    size: 'medium',
    egress: [
      'registry.npmjs.org',
      'nodejs.org',
      'cdn.playwright.dev',
      'playwright.download.prss.microsoft.com',
      'storage.googleapis.com',
    ],
    steps: [
      setup.pnpm(),
      setup.node(),
      { name: 'Install dependencies', run: 'pnpm install --frozen-lockfile' },
      { name: 'Install Chromium for Playwright', run: 'pnpm exec playwright install chromium' },
      {
        name: 'Run Playwright E2E & WCAG 2.2 AA audits',
        run: 'pnpm run test:e2e',
        env: { ASTRO_TELEMETRY_DISABLED: '1' },
      },
    ],
  })
  .requireAll('gate', { needs: ['quality', 'e2e'] })
