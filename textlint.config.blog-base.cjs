module.exports = {
  plugins: {
    mdx: true,
  },
  filters: {
    comments: true,
  },
  rules: {
    'preset-japanese': {
      'sentence-length': {
        max: 140,
      },
      'no-mix-dearu-desumasu': false,
    },
    'preset-ja-spacing': {
      // The blog puts spaces around inline code and between slash-separated items.
      // preset-ja-spacing 3 started enforcing the opposite, so keep the 2.x behavior.
      'ja-space-around-code': false,
      'ja-no-space-around-slash': false,
    },
  },
};
