import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { loadDefaultJapaneseParser } from 'budoux';
import { parse as parseYaml } from 'yaml';

/**
 * @typedef {{ type: string; props: Record<string, any> & { children?: any } }} OgpNode
 * @typedef {{ parse(text: string): string[] }} TitleParser
 * @typedef {{ title: string; isBasicPage: boolean }} OgpCardTarget
 * @typedef {{ slug: string; filename: string; title: string; isBasicPage: boolean }} OgpTarget
 * @typedef {{ name: string; data: Buffer | Uint8Array; weight: number; style: string }} FontDefinition
 * @typedef {{ name: string; isFile(): boolean; isDirectory?(): boolean }} BlogDirEntry
 * @typedef {{ data: Record<string, unknown> }} FrontmatterResult
 * @typedef {{ log?: (...args: unknown[]) => void; error?: (...args: unknown[]) => void }} Logger
 * @typedef {(directory: string) => Promise<string[]>} FontDirReader
 * @typedef {(directory: string, options: { withFileTypes: true }) => Promise<BlogDirEntry[]>} BlogDirReader
 * @typedef {(filePath: string) => Promise<Buffer | Uint8Array>} BinaryFileReader
 * @typedef {(filePath: string, encoding: 'utf-8') => Promise<string>} TextFileReader
 * @typedef {(id: string) => string} PackageResolver
 * @typedef {(source: string) => FrontmatterResult} FrontmatterParser
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FRONTMATTER_PATTERN = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** @type {FrontmatterParser} */
const parseFrontmatter = (source) => {
  const match = source.match(FRONTMATTER_PATTERN);
  const data = match ? parseYaml(match[1]) : undefined;
  return { data: data && typeof data === 'object' ? data : {} };
};
const projectRoot = path.join(__dirname, '..');
const defaultContentDir = path.join(projectRoot, 'src', 'content', 'blog');
const defaultOutputDir = path.join(projectRoot, 'public', 'images', 'ogp');
const requireFromProjectRoot = createRequire(path.join(projectRoot, 'package.json'));

const WIDTH = 1200;
const HEIGHT = 630;

const defaultParser = loadDefaultJapaneseParser();

export const basicPages = [
  { slug: 'index', filename: 'default', title: 'SAKUSPACE', isBasicPage: true },
  { slug: 'blog', filename: 'blog', title: 'BLOG', isBasicPage: true },
  {
    slug: 'blog-personal',
    filename: 'blog-personal',
    title: 'BLOG | 個人ブログ',
    isBasicPage: true,
  },
  {
    slug: 'blog-zenn',
    filename: 'blog-zenn',
    title: 'BLOG | Zenn',
    isBasicPage: true,
  },
  {
    slug: 'blog-qiita',
    filename: 'blog-qiita',
    title: 'BLOG | Qiita',
    isBasicPage: true,
  },
  { slug: 'finds', filename: 'finds', title: 'FINDS', isBasicPage: true },
  { slug: 'profile', filename: 'profile', title: 'PROFILE', isBasicPage: true },
  { slug: 'contact', filename: 'contact', title: 'CONTACT', isBasicPage: true },
];

export function normalizeTitle(title) {
  return title.replace(/\s+/g, ' ').trim();
}

/**
 * @param {string} type
 * @param {Record<string, any>} [props]
 * @param {...any} children
 * @returns {OgpNode}
 */
export function createNode(type, props = {}, ...children) {
  const normalizedChildren = children.flat().filter((child) => child !== null && child !== false);
  return {
    type,
    props: {
      ...props,
      ...(normalizedChildren.length > 0
        ? {
            children: normalizedChildren.length === 1 ? normalizedChildren[0] : normalizedChildren,
          }
        : {}),
    },
  };
}

/**
 * @param {string} title
 * @param {{ parser?: TitleParser }} [options]
 * @returns {OgpNode[]}
 */
function createTitleNodes(title, { parser = defaultParser } = {}) {
  const normalizedTitle = normalizeTitle(title);
  const chunks = parser.parse(normalizedTitle);
  return chunks.map((chunk, index) => createNode('span', { key: `title-chunk-${index}` }, chunk));
}

export function getPreviewTarget(argv = process.argv) {
  const previewIndex = argv.indexOf('--preview');
  if (previewIndex === -1) {
    return null;
  }

  const previewTitle = argv[previewIndex + 1];
  if (!previewTitle) {
    throw new Error('Preview title is missing. Use --preview "Title"');
  }

  return {
    slug: 'preview',
    filename: 'preview',
    title: normalizeTitle(previewTitle),
    isBasicPage: argv.includes('--basic'),
  };
}

/**
 * @param {{
 *   fontDir?: string;
 *   readdirImpl?: FontDirReader;
 *   readFileImpl?: BinaryFileReader;
 *   resolvePackagePathImpl?: PackageResolver;
 * }} [options]
 * @returns {Promise<FontDefinition[]>}
 */
export async function loadFonts({
  fontDir,
  readdirImpl = readdir,
  readFileImpl = readFile,
  resolvePackagePathImpl = requireFromProjectRoot.resolve,
} = {}) {
  const resolvedFontDir =
    fontDir ?? (await resolveFontDir({ readdirImpl, logger: console, resolvePackagePathImpl }));
  const filenames = await readdirImpl(resolvedFontDir);
  const resolveFontPath = (weight) => {
    const filename =
      filenames.find((name) => name === `zen-kaku-gothic-new-japanese-${weight}-normal.woff`) ??
      filenames.find((name) => name === `zen-kaku-gothic-new-japanese-${weight}-normal.woff2`) ??
      filenames.find((name) => name.endsWith(`-${weight}-normal.woff`)) ??
      filenames.find((name) => name.endsWith(`-${weight}-normal.woff2`));

    if (!filename) {
      throw new Error(
        `Required font file for weight ${weight} was not found in ${resolvedFontDir}`
      );
    }

    return path.join(resolvedFontDir, filename);
  };

  const [regular, bold, heavy] = await Promise.all([
    readFileImpl(resolveFontPath(400)),
    readFileImpl(resolveFontPath(700)),
    readFileImpl(resolveFontPath(900)),
  ]);

  return [
    {
      name: 'Zen Kaku Gothic New',
      data: regular,
      weight: 400,
      style: 'normal',
    },
    {
      name: 'Zen Kaku Gothic New',
      data: bold,
      weight: 700,
      style: 'normal',
    },
    {
      name: 'Zen Kaku Gothic New',
      data: heavy,
      weight: 900,
      style: 'normal',
    },
  ];
}

/**
 * @param {{
 *   readdirImpl?: FontDirReader;
 *   logger?: Logger;
 *   resolvePackagePathImpl?: PackageResolver;
 * }} [options]
 * @returns {Promise<string>}
 */
export async function resolveFontDir({ readdirImpl, logger, resolvePackagePathImpl } = {}) {
  try {
    const packageJsonPath = resolvePackagePathImpl('@fontsource/zen-kaku-gothic-new/package.json');
    const resolvedFontDir = path.join(path.dirname(packageJsonPath), 'files');
    await readdirImpl(resolvedFontDir);
    return resolvedFontDir;
  } catch (error) {
    logger?.error?.('❌ OGPフォントの解決に失敗しました:', error);
    throw error;
  }
}

/**
 * @param {OgpCardTarget} target
 * @param {{ parser?: TitleParser }} [options]
 * @returns {OgpNode}
 */
export function createOgpElement({ title, isBasicPage }, { parser = defaultParser } = {}) {
  const titleNodes = createTitleNodes(title, { parser });
  const baseStyle = {
    width: `${WIDTH}px`,
    height: `${HEIGHT}px`,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '60px',
    boxSizing: 'border-box',
    backgroundColor: '#ffffff',
    color: '#111827',
    fontFamily: 'Zen Kaku Gothic New',
    position: 'relative',
  };

  const titleStyle = {
    fontSize: isBasicPage ? '58px' : '52px',
    fontWeight: 900,
    lineHeight: 1.3,
    textAlign: isBasicPage ? 'center' : 'left',
    maxWidth: '88%',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: isBasicPage ? 'center' : 'flex-start',
    alignItems: 'center',
    whiteSpace: 'normal',
    rowGap: '0px',
    columnGap: '0px',
  };

  const brandStyle = {
    position: 'absolute',
    bottom: '40px',
    right: '40px',
    fontSize: '34px',
    fontWeight: 900,
  };

  // Satori accepts React-element-like objects, so this script does not need React itself.
  return createNode(
    'div',
    { style: baseStyle },
    createNode('div', { style: titleStyle }, titleNodes),
    !isBasicPage ? createNode('div', { style: brandStyle }, 'SAKUSPACE') : null
  );
}

/**
 * @param {OgpTarget} target
 * @param {FontDefinition[]} fonts
 * @param {{
 *   parser?: TitleParser;
 *   satoriImpl?: typeof satori;
 *   resvgClass?: typeof Resvg;
 * }} [options]
 */
async function createOgpImage(
  target,
  fonts,
  { parser = defaultParser, satoriImpl = satori, resvgClass = Resvg } = {}
) {
  const svg = await satoriImpl(createOgpElement(target, { parser }), {
    width: WIDTH,
    height: HEIGHT,
    fonts,
  });

  const resvg = new resvgClass(svg, {
    fitTo: { mode: 'width', value: WIDTH },
  });

  const pngData = resvg.render();
  return pngData.asPng();
}

/**
 * @param {{
 *   contentDir?: string;
 *   readdirImpl?: BlogDirReader;
 *   readFileImpl?: TextFileReader;
 *   matterImpl?: FrontmatterParser;
 *   logger?: Logger;
 * }} [options]
 * @returns {Promise<OgpTarget[]>}
 */
export async function getBlogEntries({
  contentDir = defaultContentDir,
  readdirImpl = readdir,
  readFileImpl = readFile,
  matterImpl = parseFrontmatter,
  logger = console,
} = {}) {
  try {
    const localeDirs = await readdirImpl(contentDir, { withFileTypes: true });
    const posts = [];

    for (const localeDir of localeDirs) {
      const locale = localeDir.name;
      const isLocaleDirectory =
        (locale === 'ja' || locale === 'en') && localeDir.isDirectory?.() === true;

      if (!isLocaleDirectory) continue;

      const entries = await readdirImpl(path.join(contentDir, locale), { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (!entry.name.endsWith('.md') && !entry.name.endsWith('.mdx')) continue;
        if (entry.name.startsWith('_')) continue;

        const slug = entry.name.replace(/\.mdx?$/, '');
        const filePath = path.join(contentDir, locale, entry.name);
        const fileContents = await readFileImpl(filePath, 'utf-8');
        const { data } = matterImpl(fileContents);
        const title = typeof data.title === 'string' && data.title.length > 0 ? data.title : slug;

        posts.push({
          slug,
          filename: locale === 'en' ? `en/${slug}` : slug,
          title,
          isBasicPage: false,
        });
      }
    }

    return posts;
  } catch (error) {
    logger.error('❌ ブログ記事の読み込みに失敗しました:', error);
    return [];
  }
}

/**
 * @param {{
 *   argv?: string[];
 *   outputDir?: string;
 *   mkdirImpl?: typeof mkdir;
 *   writeFileImpl?: typeof writeFile;
 *   loadFonts?: () => Promise<FontDefinition[]>;
 *   createOgpImage?: (target: OgpTarget, fonts: FontDefinition[]) => Promise<Buffer | Uint8Array>;
 *   getBlogEntries?: () => Promise<OgpTarget[]>;
 *   logger?: Logger;
 * }} [options]
 */
export async function runBuildOgp({
  argv = process.argv,
  outputDir = defaultOutputDir,
  mkdirImpl = mkdir,
  writeFileImpl = writeFile,
  loadFonts: loadFontsImpl = loadFonts,
  createOgpImage: createOgpImageImpl = createOgpImage,
  getBlogEntries: getBlogEntriesImpl = getBlogEntries,
  logger = console,
} = {}) {
  logger.log('📜️ OGP画像を生成しています...');

  await mkdirImpl(outputDir, { recursive: true });

  const fonts = await loadFontsImpl();
  const previewTarget = getPreviewTarget(argv);
  const targets = previewTarget
    ? [previewTarget]
    : [...basicPages, ...(await getBlogEntriesImpl())];

  if (previewTarget) {
    logger.log(`🧪 Preview OGPを生成しています: ${previewTarget.title}`);
  } else {
    logger.log(`✅ 合計 ${targets.length} ページのOGP画像を生成します`);
  }

  for (const target of targets) {
    if (!previewTarget) {
      const label = target.slug ?? target.filename;
      logger.log(`📷 ${label}のOGP画像を生成しています...`);
    }

    const png = await createOgpImageImpl(target, fonts);
    const outputPath = path.join(outputDir, `${target.filename}.png`);
    await mkdirImpl(path.dirname(outputPath), { recursive: true });
    await writeFileImpl(outputPath, png);
    logger.log(`  ✓ ${target.filename}.png を保存しました`);
  }

  logger.log(
    previewTarget ? '🎉 Preview OGPの生成が完了しました!' : '🎉 OGP画像の生成が完了しました!'
  );

  return {
    generatedCount: targets.length,
    targets,
  };
}
