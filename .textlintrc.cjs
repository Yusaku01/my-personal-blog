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
    preferInBody: '',
    preferInList: '',
    strict: false,
  },
  'ja-no-mixed-period': {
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
      'ja-space-around-code': false,
      'ja-no-space-around-slash': false,
    },
    ...(isDiary ? {} : { 'preset-ja-technical-writing': techWriting }),
  },
};
