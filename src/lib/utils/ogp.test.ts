import { afterEach, describe, expect, it, vi } from 'vitest';

import { getOGPImage } from './ogp';

const stubPageWithImage = (imageUrl: string) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(`<meta property="og:image" content="${imageUrl}">`))
  );
};

describe('getOGPImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serves Open Graph images through the resizing proxy', async () => {
    stubPageWithImage('https://example.com/card.png');

    const proxied = new URL(await getOGPImage('https://example.com/posts/proxied'));

    expect(proxied.origin).toBe('https://images.weserv.nl');
    expect(Object.fromEntries(proxied.searchParams)).toEqual({
      url: 'https://example.com/card.png',
      w: '600',
      h: '315',
      fit: 'cover',
      we: 'true',
      q: '75',
    });
  });

  it('keeps hosts that the proxy cannot fetch unchanged', async () => {
    const imgixUrl =
      'https://qiita-user-contents.imgix.net/https%3A%2F%2Fcdn.qiita.com%2Fa.png?s=1';
    stubPageWithImage(imgixUrl);

    await expect(getOGPImage('https://qiita.com/posts/imgix')).resolves.toBe(imgixUrl);
  });
});
