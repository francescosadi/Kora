import { defineConfig } from 'vitest/config';

// Configuration à part : sans elle, vitest chargerait vite.config.ts et le
// greffon de Devvit, inutile pour des tests de logique pure.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Les tests du moteur et des robots rejouent des milliers de manches :
    // cinq secondes ne suffisent pas sur un poste modeste quand tous les
    // fichiers tournent en parallèle.
    testTimeout: 120_000,
  },
});
