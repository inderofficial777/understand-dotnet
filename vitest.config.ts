import { defineConfig } from 'vitest/config';

// Single-config aggregation for the whole monorepo. Picks up:
//   - tests/**                                          â€” relocated skill tests (out-of-plugin so they
//                                                         do not ship via the marketplace bundle)
//   - understand-dotnet-plugin/src/**                 â€” skill TS source tests
//   - understand-dotnet-plugin/packages/dashboard/**  â€” dashboard utils tests
//
// The `@understand-dotnet/core` package owns its own vitest.config.ts and is
// invoked separately via `pnpm --filter @understand-dotnet/core test`; its
// files are excluded here to avoid double-counting.
export default defineConfig({
  test: {
    include: [
      'tests/**/*.test.{js,mjs,ts}',
      'understand-dotnet-plugin/src/**/*.test.{js,mjs,ts}',
      'understand-dotnet-plugin/packages/dashboard/**/*.test.{js,mjs,ts,tsx}',
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'understand-dotnet-plugin/packages/core/**',
    ],
  },
});
