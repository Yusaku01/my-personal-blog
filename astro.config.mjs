import { defineConfig, fontProviders } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { visualizer } from 'rollup-plugin-visualizer';
import { localizedNotFoundPages } from './src/lib/integrations/localizedNotFoundPages.ts';
import {
  markdownRehypePlugins,
  markdownSyntaxHighlight,
  sharedRemarkPlugins,
} from './src/lib/markdown/pluginPipelines.ts';

const analyzeBundle = process.env.ANALYZE === 'true';
const site = 'https://saku-space.com';
const serverRenderedSitemapPaths = ['/contact/', '/en/contact/'];

const readMetaAttribute = (meta, attributeName) => {
  if (typeof meta !== 'string' || meta.length === 0) {
    return null;
  }

  const attributePattern = new RegExp(
    `(?:^|\\s)${attributeName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"']+))`
  );
  const match = meta.match(attributePattern);
  if (!match) {
    return null;
  }

  return match[1] ?? match[2] ?? match[3] ?? null;
};

const codeFilenameMetaTransformer = {
  pre(node) {
    const rawMeta = this.options?.meta?.__raw;
    if (typeof rawMeta !== 'string' || rawMeta.length === 0) {
      return;
    }

    const codeFilename =
      readMetaAttribute(rawMeta, 'filename') ?? readMetaAttribute(rawMeta, 'title');
    if (!codeFilename) {
      return;
    }

    node.properties ??= {};
    node.properties.dataCodeFilename = codeFilename;
  },
};

export default defineConfig({
  site,
  cacheDir: './node_modules/.astro',
  experimental: {
    incrementalBuild: true,
  },
  output: 'server',
  adapter: cloudflare({
    imageService: 'compile',
    prerenderEnvironment: 'node',
  }),
  fonts: [
    {
      name: 'Zen Kaku Gothic New',
      cssVariable: '--font-zen-kaku-gothic-new',
      provider: fontProviders.fontsource(),
      weights: [400, 700],
      styles: ['normal'],
      subsets: ['japanese'],
      formats: ['woff2'],
      display: 'optional',
      fallbacks: [],
    },
  ],
  image: {
    domains: [
      'qiita-user-contents.imgix.net',
      'res.cloudinary.com',
      'cdn.qiita.com',
      'images.weserv.nl',
    ],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'qiita-user-contents.imgix.net',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.qiita.com',
      },
      {
        protocol: 'https',
        hostname: 'images.weserv.nl',
      },
    ],
  },
  integrations: [
    mdx(),
    localizedNotFoundPages(),
    sitemap({
      i18n: {
        defaultLocale: 'ja',
        locales: {
          ja: 'ja-JP',
          en: 'en-US',
        },
      },
      filter: (page) => !page.includes('/admin/') && !page.includes('/api/'),
      customPages: serverRenderedSitemapPaths.map((path) => new URL(path, site).href),
    }),
  ],
  i18n: {
    locales: ['ja', 'en'],
    defaultLocale: 'ja',
    routing: {
      prefixDefaultLocale: false,
    },
  },
  markdown: {
    processor: unified({
      remarkPlugins: sharedRemarkPlugins,
      rehypePlugins: markdownRehypePlugins,
    }),
    syntaxHighlight: markdownSyntaxHighlight,
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      transformers: [codeFilenameMetaTransformer],
      wrap: true,
    },
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    plugins: analyzeBundle
      ? [
          visualizer({
            filename: 'dist/stats.html',
            gzipSize: true,
            brotliSize: true,
          }),
        ]
      : [],
    build: {
      manifest: true,
      cssCodeSplit: true,
    },
    ssr: {
      external: ['fs/promises', 'path', 'node:fs/promises', 'node:path'],
    },
  },
});
