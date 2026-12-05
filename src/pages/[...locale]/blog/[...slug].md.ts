import type { APIRoute } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { getBlogEntriesForLocale, getBlogEntrySlug } from '@/lib/blog/posts';
import { locales, toLocaleParam } from '@/lib/i18n';

export const prerender = true;

export async function getStaticPaths() {
  const pathsPerLocale = await Promise.all(
    locales.map(async (locale) => {
      const posts = await getBlogEntriesForLocale(locale);

      return posts.map((post) => ({
        params: { locale: toLocaleParam(locale), slug: getBlogEntrySlug(post) },
        props: { post },
        cacheKey: String(post.digest ?? post.body ?? ''),
      }));
    })
  );

  return pathsPerLocale.flat();
}

export const GET: APIRoute<{ post: CollectionEntry<'blog'> }> = ({ props }) => {
  if (!props.post.body) {
    return new Response('Not Found', { status: 404 });
  }

  return new Response(props.post.body.trim(), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
