import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchOpenGraph, parseOpenGraph } from './openGraph';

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

  it('ignores metadata inside comments, scripts and inline SVG', () => {
    const html = `
      <!-- <meta property="og:title" content="Commented out"> -->
      <script>const tag = '<meta property="og:description" content="From script">';</script>
      <meta name="description" content="Real description">
      <body><svg><title>Icon title</title></svg></body>
    `;

    expect(parseOpenGraph(html)).toEqual({
      title: undefined,
      description: 'Real description',
      image: undefined,
    });
  });

  it('skips empty tags so that a later non-empty tag still applies', () => {
    const html = `
      <meta property="og:title" content="  ">
      <meta property="og:title" content="Second title">
    `;

    expect(parseOpenGraph(html).title).toBe('Second title');
  });

  it('decodes every named HTML entity and legacy numeric references', () => {
    const html = '<meta property="og:title" content="A &times; B &rarr; caf&eacute; &#151; end">';

    expect(parseOpenGraph(html).title).toBe('A × B → café — end');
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

  it('does not read bodies that are not HTML documents', async () => {
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(1024));
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { headers: { 'content-type': 'application/pdf' } }))
    );

    await expect(fetchOpenGraph('https://example.com/file.pdf')).resolves.toEqual({});
  });

  it('stops reading oversized documents after the size limit', async () => {
    const head = new TextEncoder().encode('<meta property="og:title" content="Large page">');
    let enqueuedChunks = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(enqueuedChunks === 0 ? head : new Uint8Array(64 * 1024).fill(0x20));
        enqueuedChunks += 1;
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { headers: { 'content-type': 'text/html' } }))
    );

    await expect(fetchOpenGraph('https://example.com/large')).resolves.toMatchObject({
      title: 'Large page',
    });
    expect(enqueuedChunks).toBeLessThan(64);
  });

  it('rejects unsuccessful responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 }))
    );

    await expect(fetchOpenGraph('https://example.com/missing')).rejects.toThrow('404');
  });
});
