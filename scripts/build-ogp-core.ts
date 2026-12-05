import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori, { type Font } from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { loadDefaultJapaneseParser } from 'budoux';
import { parse as parseYaml } from 'yaml';

type OgpStyle = Record<string, string | number>;
type OgpChild = OgpNode | string;
type OgpNode = {
  type: string;
  props: { style?: OgpStyle; key?: string; children?: OgpChild | OgpChild[] };
};
type TitleParser = { parse(text: string): string[] };
type OgpCardTarget = { title: string; isBasicPage: boolean };
type OgpTarget = OgpCardTarget & { slug: string; filename: string };
type FontDefinition = Font;
type BlogDirEntry = { name: string; isFile(): boolean; isDirectory?(): boolean };
type FrontmatterResult = { data: Record<string, unknown> };
type Logger = { log: (...args: unknown[]) => void; error: (...args: unknown[]) => void };
type FontDirReader = (directory: string) => Promise<string[]>;
type BlogDirReader = (
  directory: string,
  options: { withFileTypes: true }
) => Promise<BlogDirEntry[]>;
type BinaryFileReader = (filePath: string) => Promise<Buffer>;
type TextFileReader = (filePath: string, encoding: 'utf-8') => Promise<string>;
type PackageResolver = (id: string) => string;
type FrontmatterParser = (source: string) => FrontmatterResult;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const FRONTMATTER_PATTERN = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

const parseFrontmatter: FrontmatterParser = (source) => {
  const match = source.match(FRONTMATTER_PATTERN);
  const data = match ? parseYaml(match[1]) : undefined;
  return { data: data && typeof data === 'object' ? (data as Record<string, unknown>) : {} };
};
const projectRoot = path.join(__dirname, '..');
const defaultContentDir = path.join(projectRoot, 'src', 'content', 'blog');
const defaultOutputDir = path.join(projectRoot, 'public', 'images', 'ogp');
const requireFromProjectRoot = createRequire(path.join(projectRoot, 'package.json'));

const WIDTH = 1200;
const HEIGHT = 630;

const defaultParser = loadDefaultJapaneseParser();

export const basicPages: OgpTarget[] = [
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

export function normalizeTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim();
}

export function createNode(
  type: string,
  props: OgpNode['props'] = {},
  ...children: Array<OgpChild | OgpChild[] | null | false>
): OgpNode {
  const normalizedChildren = children
    .flat()
    .filter((child): child is OgpChild => child !== null && child !== false);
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

function createTitleNodes(
  title: string,
  { parser = defaultParser }: { parser?: TitleParser } = {}
): OgpNode[] {
  const normalizedTitle = normalizeTitle(title);
  const chunks = parser.parse(normalizedTitle);
  return chunks.map((chunk, index) => createNode('span', { key: `title-chunk-${index}` }, chunk));
}

export function getPreviewTarget(argv: string[] = process.argv): OgpTarget | null {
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

export async function loadFonts({
  fontDir,
  readdirImpl = readdir,
  readFileImpl = readFile,
  resolvePackagePathImpl = requireFromProjectRoot.resolve,
}: {
  fontDir?: string;
  readdirImpl?: FontDirReader;
  readFileImpl?: BinaryFileReader;
  resolvePackagePathImpl?: PackageResolver;
} = {}): Promise<FontDefinition[]> {
  const resolvedFontDir =
    fontDir ?? (await resolveFontDir({ readdirImpl, logger: console, resolvePackagePathImpl }));
  const filenames = await readdirImpl(resolvedFontDir);
  const resolveFontPath = (weight: 400 | 700 | 900) => {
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

export async function resolveFontDir({
  readdirImpl,
  logger,
  resolvePackagePathImpl,
}: {
  readdirImpl: FontDirReader;
  logger?: Pick<Logger, 'error'>;
  resolvePackagePathImpl: PackageResolver;
}): Promise<string> {
  try {
    const packageJsonPath = resolvePackagePathImpl('@fontsource/zen-kaku-gothic-new/package.json');
    const resolvedFontDir = path.join(path.dirname(packageJsonPath), 'files');
    await readdirImpl(resolvedFontDir);
    return resolvedFontDir;
  } catch (error) {
    logger?.error('❌ OGPフォントの解決に失敗しました:', error);
    throw error;
  }
}

export function createOgpElement(
  { title, isBasicPage }: OgpCardTarget,
  { parser = defaultParser }: { parser?: TitleParser } = {}
): OgpNode {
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

  return createNode(
    'div',
    { style: baseStyle },
    createNode('div', { style: titleStyle }, titleNodes),
    !isBasicPage ? createNode('div', { style: brandStyle }, 'SAKUSPACE') : null
  );
}

async function createOgpImage(
  target: OgpTarget,
  fonts: FontDefinition[],
  {
    parser = defaultParser,
    satoriImpl = satori,
    resvgClass = Resvg,
  }: { parser?: TitleParser; satoriImpl?: typeof satori; resvgClass?: typeof Resvg } = {}
): Promise<Buffer> {
  const svg = await satoriImpl(
    createOgpElement(target, { parser }) as Parameters<typeof satori>[0],
    {
      width: WIDTH,
      height: HEIGHT,
      fonts,
    }
  );

  const resvg = new resvgClass(svg, {
    fitTo: { mode: 'width', value: WIDTH },
  });

  const pngData = resvg.render();
  return pngData.asPng();
}

export async function getBlogEntries({
  contentDir = defaultContentDir,
  readdirImpl = readdir,
  readFileImpl = readFile,
  matterImpl = parseFrontmatter,
  logger = console,
}: {
  contentDir?: string;
  readdirImpl?: BlogDirReader;
  readFileImpl?: TextFileReader;
  matterImpl?: FrontmatterParser;
  logger?: Pick<Logger, 'error'>;
} = {}): Promise<OgpTarget[]> {
  try {
    const localeDirs = await readdirImpl(contentDir, { withFileTypes: true });
    const posts: OgpTarget[] = [];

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

export async function runBuildOgp({
  argv = process.argv,
  outputDir = defaultOutputDir,
  mkdirImpl = mkdir,
  writeFileImpl = writeFile,
  loadFonts: loadFontsImpl = loadFonts,
  createOgpImage: createOgpImageImpl = createOgpImage,
  getBlogEntries: getBlogEntriesImpl = getBlogEntries,
  logger = console,
}: {
  argv?: string[];
  outputDir?: string;
  mkdirImpl?: typeof mkdir;
  writeFileImpl?: typeof writeFile;
  loadFonts?: () => Promise<FontDefinition[]>;
  createOgpImage?: (target: OgpTarget, fonts: FontDefinition[]) => Promise<Buffer>;
  getBlogEntries?: () => Promise<OgpTarget[]>;
  logger?: Logger;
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
      const label = target.slug;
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
