// Blog textlint config. `scripts/lint-blog-text.mjs` sets TEXTLINT_BLOG_SCOPE=diary for diary
// entries; everything else (including a plain `textlint` run) uses the tech-article rules.
const isDiary = process.env.TEXTLINT_BLOG_SCOPE === 'diary';

const japanese = {
  'sentence-length': isDiary ? { max: 140 } : false,
  'no-mix-dearu-desumasu': false,
};

const techWriting = {
  'sentence-length': {
    max: 120,
  },
  'no-mix-dearu-desumasu': {
    preferInHeader: '',
    // Each article keeps its own style; only mixing styles within one article is reported.
    preferInBody: '',
    preferInList: '',
    strict: false,
  },
  'ja-no-mixed-period': {
    // Casual endings are part of the blog's voice.
    allowPeriodMarks: ['〜', '...', '…', '笑'],
    allowEmojiAtEnd: true,
  },
  'no-exclamation-question-mark': false,
  'ja-no-weak-phrase': false,
  'max-kanji-continuous-len': false,
};

module.exports = {
  plugins: {
    mdx: true,
  },
  filters: {
    comments: true,
  },
  rules: {
    'preset-japanese': japanese,
    'preset-ja-spacing': {
      // The blog puts spaces around inline code and between slash-separated items.
      // preset-ja-spacing 3 started enforcing the opposite, so keep the 2.x behavior.
      'ja-space-around-code': false,
      'ja-no-space-around-slash': false,
    },
    ...(isDiary ? {} : { 'preset-ja-technical-writing': techWriting }),
  },
};
