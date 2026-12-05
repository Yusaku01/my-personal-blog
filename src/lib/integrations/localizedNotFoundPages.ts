import { rename, rm } from 'node:fs/promises';
import type { AstroIntegration } from 'astro';
import { defaultLocale, locales } from '../i18n.ts';

const prefixedLocales = locales.filter((locale) => locale !== defaultLocale);

export async function flattenLocalizedNotFoundPages(clientDir: URL): Promise<void> {
  await Promise.all(
    prefixedLocales.map(async (locale) => {
      const pageDir = new URL(`${locale}/404/`, clientDir);
      await rename(new URL('index.html', pageDir), new URL(`${locale}/404.html`, clientDir));
      await rm(pageDir, { recursive: true });
    })
  );
}

export const localizedNotFoundPages = (): AstroIntegration => ({
  name: 'localized-not-found-pages',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      await flattenLocalizedNotFoundPages(dir);
    },
  },
});
