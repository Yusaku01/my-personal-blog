import { parseOpenGraph } from './openGraph';

const DEFAULT_OGP_IMAGE =
  'https://cdn.qiita.com/assets/qiita-fb-2887e7b4aad86fd8c25cea84846f2236.png';

const DAY_MS = 24 * 60 * 60 * 1000;
const CACHE_TTL_MS = 7 * DAY_MS;

const IMAGE_PROXY_BASE = 'https://images.weserv.nl';
const HOSTNAMES_UNSUPPORTED_BY_IMAGE_PROXY = new Set(['qiita-user-contents.imgix.net']);
const OPTIMIZED_WIDTH = 600;
const OPTIMIZED_HEIGHT = 315;
const OPTIMIZED_QUALITY = 75;

type OgpCacheEntry = {
  imageUrl: string;
  fetchedAt: number;
};

type OgpCache = Record<string, OgpCacheEntry>;

let memoryCache: OgpCache | null = null;

async function loadCache(): Promise<OgpCache> {
  if (memoryCache) {
    return memoryCache;
  }

  memoryCache = {};
  return memoryCache;
}

async function saveCache(cache: OgpCache): Promise<void> {
  memoryCache = cache;
}

function isCacheEntryFresh(entry: OgpCacheEntry): boolean {
  return Date.now() - entry.fetchedAt < CACHE_TTL_MS;
}

function createOptimizedImageUrl(originalUrl: string): string {
  if (!URL.canParse(originalUrl)) {
    return originalUrl;
  }

  const targetUrl = new URL(originalUrl);
  if (HOSTNAMES_UNSUPPORTED_BY_IMAGE_PROXY.has(targetUrl.hostname)) {
    return originalUrl;
  }

  const params = new URLSearchParams({
    url: targetUrl.href,
    w: String(OPTIMIZED_WIDTH),
    h: String(OPTIMIZED_HEIGHT),
    fit: 'cover',
    we: 'true',
    q: String(OPTIMIZED_QUALITY),
  });

  return `${IMAGE_PROXY_BASE}/?${params.toString()}`;
}

export async function getOGPImage(url: string): Promise<string> {
  const cache = await loadCache();
  const cached = cache[url];

  if (cached && isCacheEntryFresh(cached)) {
    return createOptimizedImageUrl(cached.imageUrl);
  }

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch page HTML: ${response.status}`);
    }

    const ogImage = parseOpenGraph(await response.text(), response.url || url).image?.url;
    const imageUrl = ogImage || DEFAULT_OGP_IMAGE;
    cache[url] = { imageUrl, fetchedAt: Date.now() };
    await saveCache(cache);

    return createOptimizedImageUrl(imageUrl);
  } catch {
    if (cached) {
      return createOptimizedImageUrl(cached.imageUrl);
    }

    return createOptimizedImageUrl(DEFAULT_OGP_IMAGE);
  }
}
