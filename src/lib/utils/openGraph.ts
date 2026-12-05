import { decodeHTML } from 'entities';

export type OpenGraphData = {
  title?: string;
  description?: string;
  image?: {
    url: string;
    alt?: string;
  };
};

const META_TAG_PATTERN = /<meta\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const ATTRIBUTE_PATTERN = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const TITLE_PATTERN = /<title\b[^>]*>([\s\S]*?)<\/title>/gi;
const CHARSET_PATTERN = /charset\s*=\s*["']?([\w-]+)/i;

const NON_METADATA_MARKUP_PATTERN =
  /<!--[\s\S]*?-->|<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi;
const HTML_CONTENT_TYPE_PATTERN = /^\s*(?:text\/html|application\/xhtml\+xml)\b/i;
const MAX_HTML_BYTES = 2 * 1024 * 1024;

type TextRange = { start: number; end: number };

const findNonMetadataRanges = (html: string): TextRange[] =>
  Array.from(html.matchAll(NON_METADATA_MARKUP_PATTERN), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));

const isInsideAnyRange = (position: number, ranges: TextRange[]) =>
  ranges.some(({ start, end }) => position >= start && position < end);

const matchOutsideRanges = (html: string, pattern: RegExp, ranges: TextRange[]) =>
  Array.from(html.matchAll(pattern)).filter((match) => !isInsideAnyRange(match.index, ranges));

const normalizeText = (value: string | undefined) => {
  const normalized = value ? decodeHTML(value).replace(/\s+/g, ' ').trim() : '';
  return normalized === '' ? undefined : normalized;
};

const parseAttributes = (attributeSource: string) => {
  const attributes = new Map<string, string>();

  for (const match of attributeSource.replace(/\/$/, '').matchAll(ATTRIBUTE_PATTERN)) {
    const name = match[1].toLowerCase();
    if (!attributes.has(name)) {
      attributes.set(name, match[2] ?? match[3] ?? match[4] ?? '');
    }
  }

  return attributes;
};

const collectFirstMetaContentByKey = (html: string, ignoredRanges: TextRange[]) => {
  const metaContent = new Map<string, string>();

  for (const [, attributeSource] of matchOutsideRanges(html, META_TAG_PATTERN, ignoredRanges)) {
    const attributes = parseAttributes(attributeSource);
    const key = (attributes.get('property') ?? attributes.get('name'))?.toLowerCase();
    const content = normalizeText(attributes.get('content'));

    if (key && content && !metaContent.has(key)) {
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

export const parseOpenGraph = (html: string, baseUrl?: string): OpenGraphData => {
  const ignoredRanges = findNonMetadataRanges(html);
  const meta = collectFirstMetaContentByKey(html, ignoredRanges);
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = meta.get(key);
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
    title:
      pick('og:title', 'twitter:title') ??
      normalizeText(matchOutsideRanges(html, TITLE_PATTERN, ignoredRanges)[0]?.[1]),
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

const readBodyUpTo = async (response: Response, maxBytes: number) => {
  if (!response.body) {
    return new Uint8Array();
  }

  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;
  const reader = response.body.getReader();

  while (receivedBytes < maxBytes) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    receivedBytes += value.byteLength;
  }

  await reader.cancel();
  const body = new Uint8Array(Math.min(receivedBytes, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const fitting = chunk.subarray(0, body.byteLength - offset);
    body.set(fitting, offset);
    offset += fitting.byteLength;
  }

  return body;
};

const decodeHtmlWithDeclaredCharset = (bytes: Uint8Array, contentType: string | null) => {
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

  const contentType = response.headers.get('content-type');
  if (contentType && !HTML_CONTENT_TYPE_PATTERN.test(contentType)) {
    await response.body?.cancel();
    return {};
  }

  const html = decodeHtmlWithDeclaredCharset(
    await readBodyUpTo(response, MAX_HTML_BYTES),
    contentType
  );
  return parseOpenGraph(html, response.url || url);
};
