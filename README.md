<p align="center">
  <a href="https://github.com/Yusaku01/my-personal-blog/actions/workflows/lint-format.yml"><img src="https://github.com/Yusaku01/my-personal-blog/actions/workflows/lint-format.yml/badge.svg?branch=main" alt="Lint &amp; Format"></a>
  <a href="https://saku-space.com"><img src="https://img.shields.io/badge/site-saku--space.com-1e2b27.svg" alt="saku-space.com"></a>
</p>

# SAKUSPACE

> Astro・MDX・TypeScript で構築した個人ブログ / ポートフォリオ（[saku-space.com](https://saku-space.com)）。

- 日本語 / 英語のブログ記事（MDX・リンクカード・脚注・コードファイル名表示・Qiita / Zenn 連携）、ブログ内検索、RSS、サイトマップ、OGP 画像生成
- プロフィールと外部フィードをまとめた Finds ページ、ダークモード対応
- Cloudflare Workers 上の問い合わせフォーム（Turnstile・D1・Email・Rate Limiting）
- Astro・MDX・TypeScript・Cloudflare Workers 製。ツール管理は [`mise.toml`](mise.toml)（Node / pnpm / hk）、検査は oxlint・oxfmt・textlint・knip・Vitest・`node:test` と [`hk.pkl`](hk.pkl) の Git hooks

## クイックスタート

Node・pnpm・hk のバージョンは [`mise.toml`](mise.toml) で管理しています。

```sh
mise install
pnpm install
pnpm run dev
```

## 環境変数

| 変数                        | 用途                                                          |
| --------------------------- | ------------------------------------------------------------- |
| `CONTACT_TO_EMAIL`          | 問い合わせ通知の送信先メールアドレス                          |
| `CONTACT_FROM_EMAIL`        | 問い合わせ通知の送信元メールアドレス                          |
| `TURNSTILE_SECRET_KEY`      | Turnstile 検証用シークレットキー（サーバー側）                |
| `PUBLIC_TURNSTILE_SITE_KEY` | Turnstile サイトキー（クライアント公開）                      |
| `QIITA_API_ENDPOINT`        | Qiita API エンドポイント（既定: `https://qiita.com/api/v2`）  |
| `QIITA_USERNAME`            | Qiita 記事取得対象のユーザー名                                |
| `ZENN_API_ENDPOINT`         | Zenn API エンドポイント（既定: `https://zenn.dev/api`）       |
| `ZENN_USERNAME`             | Zenn 記事・スクラップ取得対象のユーザー名（既定: `saku2323`） |

本番の環境変数と D1・Email・Rate Limiting の binding は [`cloudflare.config.ts`](cloudflare.config.ts) で管理しています。`TURNSTILE_SECRET_KEY` はシークレットとして宣言しており、ローカルでは `.env`、本番では Worker のシークレットから読み込みます。シークレットはコミットせず、クライアント公開値にだけ `PUBLIC_` を付けます。

## コマンド

| コマンド                     | 用途                                         |
| ---------------------------- | -------------------------------------------- |
| `pnpm run dev`               | 開発サーバーを起動                           |
| `pnpm run build`             | 本番ビルドを生成                             |
| `pnpm run preview`           | ビルド結果をプレビュー                       |
| `pnpm run lint`              | oxlint で静的検査                            |
| `pnpm run typecheck`         | Astro・TypeScript の型 / コンテンツ検査      |
| `pnpm run test`              | `node:test` と Vitest を実行                 |
| `pnpm run lint:text:blog`    | ブログ記事の textlint                        |
| `pnpm run generate-ogp`      | OGP 画像を生成                               |
| `pnpm run build:cloudflare`  | OGP 生成込みで Cloudflare Workers 向けビルド |
| `pnpm run db:migrate:local`  | D1 マイグレーションをローカルに適用          |
| `pnpm run db:migrate:remote` | D1 マイグレーションを本番に適用              |

D1 マイグレーションは Cloudflare CLI（`cf`）で実行します。本番に適用する前に `pnpm exec cf auth login` で認証してください。ローカル適用は開発サーバーと同じ `.cloudflare/state` を使います。

## 構成とデプロイ

`src/pages/[...locale]/` から日本語（プレフィックスなし）と英語（`/en`）のルートを共通生成し、ドメインロジックは `src/lib/`、記事・プロフィール・フィード定義は `src/content/`（スキーマは [`src/content.config.ts`](src/content.config.ts)）に置いています。問い合わせページのみ SSR（`prerender = false`）とし、Cloudflare Workers Builds で `pnpm run build:cloudflare` によりビルドし、`pnpm exec cf deploy --prebuilt` でデプロイします。開発ルールや運用方針は [`AGENTS.md`](AGENTS.md) を参照してください。

## ライセンス

© Yusaku Nagatani. All rights reserved. 本リポジトリのコンテンツおよびコードの無断利用・転載を禁じます。
