export type OpenGraphData = {
  title?: string;
  description?: string;
  image?: {
    url: string;
    alt?: string;
  };
};

const META_TAG_PATTERN = /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const ATTRIBUTE_PATTERN = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const TITLE_PATTERN = /<title\b[^>]*>([\s\S]*?)<\/title>/i;
const CHARSET_PATTERN = /charset\s*=\s*["']?([\w-]+)/i;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  yen: '¥',
};

const decodeHtmlEntities = (value: string) =>
  value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const codePoint = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }

    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });

const normalizeText = (value: string | undefined) => {
  const normalized = value ? decodeHtmlEntities(value).replace(/\s+/g, ' ').trim() : '';
  return normalized === '' ? undefined : normalized;
};

const parseAttributes = (tag: string) => {
  const attributes = new Map<string, string>();
  // Skip the tag name so it is not read as an attribute.
  const source = tag.replace(/^<meta\b/i, '').replace(/\/?>$/, '');

  for (const match of source.matchAll(ATTRIBUTE_PATTERN)) {
    const name = match[1].toLowerCase();
    if (!attributes.has(name)) {
      attributes.set(name, match[2] ?? match[3] ?? match[4] ?? '');
    }
  }

  return attributes;
};

const collectMetaContent = (html: string) => {
  const metaContent = new Map<string, string>();

  for (const [tag] of html.matchAll(META_TAG_PATTERN)) {
    const attributes = parseAttributes(tag);
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase();
    const content = attributes.get('content');

    // Keep the first value, as Open Graph consumers use the first declared image.
    if (key && content !== undefined && !metaContent.has(key)) {
      metaContent.set(key, content);
    }
  }

  return metaContent;
};

const resolveUrl = (value: string | undefined, baseUrl: string | undefined) => {
  if (!value) {
    return undefined;
  }

  try {
    return new URL(value, baseUrl).href;
  } catch {
    return value;
  }
};

/** Reads Open Graph metadata, falling back to Twitter cards and standard HTML metadata. */
export const parseOpenGraph = (html: string, baseUrl?: string): OpenGraphData => {
  const meta = collectMetaContent(html);
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = normalizeText(meta.get(key));
      if (value) {
        return value;
      }
    }

    return undefined;
  };

  const imageUrl = resolveUrl(
    pick('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src'),
    baseUrl
  );

  return {
    title: pick('og:title', 'twitter:title') ?? normalizeText(html.match(TITLE_PATTERN)?.[1]),
    description: pick('og:description', 'twitter:description', 'description'),
    image: imageUrl ? { url: imageUrl, alt: pick('og:image:alt', 'twitter:image:alt') } : undefined,
  };
};

const createDecoder = (label: string | undefined) => {
  try {
    return new TextDecoder(label ?? 'utf-8');
  } catch {
    return new TextDecoder('utf-8');
  }
};

/** Decodes HTML using the charset from the response header or the document's `<meta>`. */
const decodeHtml = (bytes: ArrayBuffer, contentType: string | null) => {
  const headerCharset = contentType?.match(CHARSET_PATTERN)?.[1];
  if (headerCharset) {
    return createDecoder(headerCharset).decode(bytes);
  }

  const head = new TextDecoder('latin1').decode(bytes.slice(0, 1024));
  return createDecoder(head.match(CHARSET_PATTERN)?.[1]).decode(bytes);
};

export const fetchOpenGraph = async (
  url: string,
  { timeoutMs = 10_000 }: { timeoutMs?: number } = {}
): Promise<OpenGraphData> => {
  const response = await fetch(url, {
    headers: { Accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }

  const html = decodeHtml(await response.arrayBuffer(), response.headers.get('content-type'));
  return parseOpenGraph(html, response.url || url);
};
