import type { ImageMetadata } from 'astro';

// Post Types
export type PostSource = 'personal' | 'zenn' | 'zennScrap' | 'qiita';

export type Post = {
  title: string;
  url: string;
  publishDate: Date;
  tags: string[];
  source: PostSource;
} & (
  | {
      platform: string;
      isExternal: true;
      excerpt?: string;
      thumbnail?: string;
    }
  | {
      platform?: string;
      isExternal: false;
      excerpt?: string;
      thumbnail?: string | ImageMetadata;
    }
);

// For external posts (e.g., Qiita)
export type ExternalPost = Extract<Post, { isExternal: true }>;

export type SearchablePost = Post & {
  searchText: string;
};
