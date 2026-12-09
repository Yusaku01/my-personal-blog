import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'saku-space',
    compatibilityDate: '2026-05-26',
    entrypoint: '@astrojs/cloudflare/entrypoints/server',
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: '404-page',
      runWorkerFirst: ['/contact', '/contact/*', '/en/contact', '/en/contact/*'],
    },
    domains: ['saku-space.com'],
    env: {
      CONTACT_TO_EMAIL: bindings.text('ngtnysk@gmail.com'),
      CONTACT_FROM_EMAIL: bindings.text('contact@saku-space.com'),
      PUBLIC_TURNSTILE_SITE_KEY: bindings.text('0x4AAAAAADau5B564fQUl6Ol'),
      TURNSTILE_SECRET_KEY: bindings.secret(),
      CONTACT_DB: bindings.d1({
        name: 'saku-space-contact',
        id: '7cfb9a52-694f-4c2b-aa06-0052e6080186',
      }),
      EMAIL: bindings.sendEmail({
        allowedSenderAddresses: ['contact@saku-space.com'],
        dev: {
          remote: true,
        },
      }),
      CONTACT_RATE_LIMIT: bindings.rateLimit({
        namespace: '20261031',
        simple: {
          limit: 3,
          period: 60,
        },
      }),
      ASSETS: bindings.assets(),
    },
  },
});
