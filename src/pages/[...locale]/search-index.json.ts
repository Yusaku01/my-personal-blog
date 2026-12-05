import type { APIRoute } from 'astro';
import { getSearchIndexEntries } from '@/lib/blog/posts';
import { getLocaleStaticPaths, type Locale } from '@/lib/i18n';

export const prerender = true;

export const getStaticPaths = getLocaleStaticPaths;

export const GET: APIRoute<{ locale: Locale }> = async ({ props }) => {
  const entries = await getSearchIndexEntries(props.locale);

  return new Response(JSON.stringify(entries), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};
