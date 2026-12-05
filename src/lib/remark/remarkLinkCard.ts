import { visit } from 'unist-util-visit';

import { fetchOpenGraph, type OpenGraphData } from '../utils/openGraph.ts';

type GenericNode = {
  type: string;
  children?: GenericNode[];
  data?: Record<string, unknown>;
  value?: unknown;
};

type ParagraphNode = GenericNode & {
  type: 'paragraph';
  children: GenericNode[];
};

type TextNode = GenericNode & {
  type: 'text';
  value: string;
};

type LinkNode = GenericNode & {
  type: 'link';
  url: string;
  children?: GenericNode[];
};

type LinkCardOptions = {
  shortenUrl?: boolean;
};

const URL_PATTERN = /(https?:\/\/|www(?=\.))([-.\w]+)([^\s]*)/g;
const URL_ONLY_PATTERN = /^(https?:\/\/|www(?=\.))([-.\w]+)([^\s]*)$/i;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

const isParagraphNode = (value: unknown): value is ParagraphNode => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as { type?: unknown; children?: unknown };
  return candidate.type === 'paragraph' && Array.isArray(candidate.children);
};

const isTextNode = (value: unknown): value is TextNode => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as { type?: unknown; value?: unknown };
  return candidate.type === 'text' && typeof candidate.value === 'string';
};

const isLinkNode = (value: unknown): value is LinkNode => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as { type?: unknown; url?: unknown; children?: unknown };
  return (
    candidate.type === 'link' &&
    typeof candidate.url === 'string' &&
    (candidate.children === undefined || Array.isArray(candidate.children))
  );
};

export const getParagraphUrlCandidate = (node: ParagraphNode) => {
  if (node.children.length !== 1 || node.data?._skipLinkCardInList) {
    return null;
  }

  const [child] = node.children;
  if (isTextNode(child)) {
    const urls = child.value.match(URL_PATTERN);
    if (!urls || urls.length !== 1) {
      return null;
    }

    return urls[0];
  }

  if (!isLinkNode(child)) {
    return null;
  }

  const linkText =
    child.children?.length === 1 && isTextNode(child.children[0])
      ? child.children[0].value.trim()
      : '';

  if (linkText !== '' && linkText !== child.url) {
    return null;
  }

  return URL_ONLY_PATTERN.test(child.url) ? child.url : null;
};

const inFlightOpenGraphRequests = new Map<string, Promise<OpenGraphData | undefined>>();

const getOpenGraph = (targetUrl: string) => {
  const pending = inFlightOpenGraphRequests.get(targetUrl);
  if (pending) {
    return pending;
  }

  const request = fetchOpenGraph(targetUrl)
    .catch(() => undefined)
    .finally(() => {
      inFlightOpenGraphRequests.delete(targetUrl);
    });
  inFlightOpenGraphRequests.set(targetUrl, request);
  return request;
};

const decodeUriOrKeep = (value: string) => {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
};

const fetchData = async (targetUrl: string, options?: LinkCardOptions) => {
  const openGraph = await getOpenGraph(targetUrl);
  const parsedUrl = new URL(targetUrl);

  const title = openGraph?.title || parsedUrl.hostname;
  const description = openGraph?.description || '';
  const faviconSrc = `https://www.google.com/s2/favicons?domain=${parsedUrl.hostname}`;
  const ogImageSrc = openGraph?.image?.url ?? '';
  const ogImageAlt = openGraph?.image?.alt || title;

  const displayUrl = decodeUriOrKeep(options?.shortenUrl ? parsedUrl.hostname : targetUrl);

  return {
    description,
    displayUrl,
    faviconSrc,
    ogImageAlt,
    ogImageSrc,
    title,
    url: targetUrl,
  };
};

const createLinkCard = (data: Awaited<ReturnType<typeof fetchData>>) => {
  const faviconSrc = escapeHtml(data.faviconSrc);
  const faviconAlt = escapeHtml(`${data.title} favicon`);
  const ogImageSrc = escapeHtml(data.ogImageSrc);
  const ogImageAlt = escapeHtml(data.ogImageAlt);
  const title = escapeHtml(data.title);
  const description = escapeHtml(data.description);
  const displayUrl = escapeHtml(data.displayUrl);
  const url = escapeHtml(data.url);

  const faviconElement = data.faviconSrc
    ? `<img class="rlc-favicon" src="${faviconSrc}" alt="${faviconAlt}" width="16" height="16">`
    : '';

  const descriptionElement = description ? `<div class="rlc-description">${description}</div>` : '';

  const imageElement = data.ogImageSrc
    ? `<div class="rlc-image-container">
      <img class="rlc-image" src="${ogImageSrc}" alt="${ogImageAlt}" />
    </div>`
    : '';

  return `
<a class="rlc-container" href="${url}">
  <div class="rlc-info">
    <div class="rlc-title">${title}</div>
    ${descriptionElement}
    <div class="rlc-url-container">
      ${faviconElement}
      <span class="rlc-url">${displayUrl}</span>
    </div>
  </div>
  ${imageElement}
</a>
`.trim();
};

const remarkLinkCard = (options?: LinkCardOptions) => {
  return async (tree: GenericNode) => {
    const transformers: Array<() => Promise<void>> = [];

    visit(tree, 'paragraph', (node: unknown, index: number | undefined, parent: unknown) => {
      if (!isParagraphNode(node) || typeof index !== 'number') {
        return;
      }

      const urlCandidate = getParagraphUrlCandidate(node);
      if (!urlCandidate) {
        return;
      }

      transformers.push(async () => {
        const data = await fetchData(urlCandidate, options);
        const targetChildren =
          parent &&
          typeof parent === 'object' &&
          parent !== null &&
          Array.isArray((parent as GenericNode).children)
            ? (parent as GenericNode).children!
            : tree.children;

        if (!targetChildren) {
          return;
        }

        targetChildren.splice(index, 1, {
          type: 'html',
          value: createLinkCard(data),
        });
      });
    });

    await Promise.allSettled(transformers.map((transformer) => transformer()));

    return tree;
  };
};

export default remarkLinkCard;
