import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  assetsInclude: ['**/*.bin'],
  test: { exclude: [...configDefaults.exclude, '**/.claude/worktrees/**'] },
  define: { __INTERNAL_EMAIL_HASHES__: '[]' },
})
