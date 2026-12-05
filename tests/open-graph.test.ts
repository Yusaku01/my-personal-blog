import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchOpenGraph, parseOpenGraph } from '../src/lib/utils/openGraph';

describe('parseOpenGraph', () => {
  it('reads Open Graph tags regardless of attribute order and decodes entities', () => {
    const html = `
      <meta content="AT&amp;T &lt;Title&gt;" property="og:title">
      <meta property='og:description' content='説明&hellip;'>
      <meta property="og:image" content="/card.png">
      <meta property="og:image:alt" content="Card">
    `;

    expect(parseOpenGraph(html, 'https://example.com/posts/1')).toEqual({
      title: 'AT&T <Title>',
      description: '説明…',
      image: { url: 'https://example.com/card.png', alt: 'Card' },
    });
  });

  it('falls back to Twitter cards and standard HTML metadata', () => {
    const html = `
      <title> Page title </title>
      <meta name="description" content="Plain description">
      <meta name="twitter:image" content="https://cdn.example.com/x.png">
    `;

    expect(parseOpenGraph(html)).toEqual({
      title: 'Page title',
      description: 'Plain description',
      image: { url: 'https://cdn.example.com/x.png', alt: undefined },
    });
  });
});

describe('fetchOpenGraph', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('decodes pages using the charset declared in the document', async () => {
    const html = '<meta charset="shift_jis"><meta property="og:title" content="日本語">';
    const shiftJisBytes = new Uint8Array([
      ...new TextEncoder().encode(html.slice(0, html.indexOf('日本語'))),
      0x93,
      0xfa,
      0x96,
      0x7b,
      0x8c,
      0xea,
      ...new TextEncoder().encode('">'),
    ]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(shiftJisBytes, { headers: { 'content-type': 'text/html' } }))
    );

    await expect(fetchOpenGraph('https://example.jp/')).resolves.toMatchObject({ title: '日本語' });
  });

  it('rejects unsuccessful responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 }))
    );

    await expect(fetchOpenGraph('https://example.com/missing')).rejects.toThrow('404');
  });
});
