import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { flattenLocalizedNotFoundPages } from './localizedNotFoundPages';

describe('flattenLocalizedNotFoundPages', () => {
  it('moves prefixed locale 404 pages to the 404.html path that static hosting looks up', async () => {
    const clientDir = await mkdtemp(path.join(tmpdir(), 'not-found-'));
    await mkdir(path.join(clientDir, 'en/404'), { recursive: true });
    await writeFile(path.join(clientDir, 'en/404/index.html'), 'en 404');
    await writeFile(path.join(clientDir, '404.html'), 'ja 404');

    await flattenLocalizedNotFoundPages(pathToFileURL(`${clientDir}/`));

    await expect(readFile(path.join(clientDir, 'en/404.html'), 'utf8')).resolves.toBe('en 404');
    await expect(readFile(path.join(clientDir, '404.html'), 'utf8')).resolves.toBe('ja 404');
    expect(await readdir(path.join(clientDir, 'en'))).toEqual(['404.html']);
  });
});
