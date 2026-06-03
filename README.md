# BAARN E-Commerce Platform

BAARN is a full-stack e-commerce application built with **Next.js App Router**, **React**, **TypeScript**, **Supabase**, **Stripe**, and **Mailgun**. The project supports a complete online store workflow, including storefront browsing, authentication, cart persistence, checkout, order management, refunds, store credit, product administration, customer support conversations, and notification delivery.

The codebase is organized around explicit service boundaries so that business logic is not scattered across pages and API handlers. Route handlers remain responsible for HTTP-level validation, authentication checks, and response formatting, while domain services encapsulate catalog, cart, order, payment, refund, support, notification, identity, and admin dashboard behavior.



## Table of Contents

1. [Project Overview](#project-overview)
2. [Core Features](#core-features)
3. [System Architecture](#system-architecture)
4. [Tech Stack](#tech-stack)
5. [Repository Structure](#repository-structure)
6. [Environment Variables](#environment-variables)
7. [Setup From Scratch](#setup-from-scratch)
8. [Supabase Requirements](#supabase-requirements)
9. [Stripe Configuration](#stripe-configuration)
10. [Mailgun and Chatbot Configuration](#mailgun-and-chatbot-configuration)
11. [Available Scripts](#available-scripts)
12. [Quality Checks and Validation](#quality-checks-and-validation)
13. [Security and Secret-Management Notes](#security-and-secret-management-notes)
14. [Deployment Notes](#deployment-notes)
15. [Troubleshooting](#troubleshooting)
16. [Maintenance Checklist](#maintenance-checklist)
17. [References](#references)

## Project Overview

BAARN provides a customer-facing storefront and an administrator-facing back office in one Next.js application. Customers can browse products, view product details and reviews, add items to a persistent cart, complete Stripe checkout, view order history, request refunds, use store credit, and contact support. Administrators can manage products, inspect orders, review refund requests, manage users, view dashboard metrics, and monitor support activity.

The application uses Supabase as the primary backend for authentication-adjacent profile storage, relational data, and object storage. Stripe is used for checkout sessions, payment verification, webhook-based fulfillment, and refund execution. Mailgun is used by the notification service for transactional email delivery. The support assistant can use Gemini or Groq depending on the selected `CHATBOT_PROVIDER`.

| Area | What the Application Provides |
|---|---|
| Storefront | Home page, shop page, product detail pages, featured products, reviews, cart, and checkout. |
| Customer account flows | Profile management, password reset/change flows, order history, refund choices, and store-credit visibility. |
| Payments | Stripe checkout creation, payment verification, webhook handling, and refund execution. |
| Administration | Dashboard metrics, product management, user management, order management, refund approval, support ticket management, and chat inspection. |
| Support | Chat conversations, suggested prompts, automated responses, image uploads, support-ticket escalation, and admin review. |
| Notifications | Transactional email orchestration through Mailgun-backed notification services. |

## Core Features

The storefront is built for a standard e-commerce journey. Users enter through a branded landing page, browse the catalog, review product details, add products to the cart, and complete payment through Stripe Checkout.The admin area is designed as an operational dashboard rather than a separate application. Admin routes and API endpoints are protected through authorization checks and service-level access patterns. Product, order, refund, support, user, and dashboard views are grouped under `/admin`, while their corresponding data operations are implemented as route handlers under `/app/api/admin`.

| Feature Group | Representative Routes and Modules |
|---|---|
| Storefront | `/`, `/shop`, `/products/[id]`, `/cart`, `/checkout`, `/orders`, `/orders/[id]` |
| Authentication and profile | `/profile`, `/auth/reset-password`, `/api/profile`, `/api/auth/*` |
| Orders and checkout | `/api/checkout`, `/api/verify-payment`, `/api/orders/*`, `/api/webhooks/stripe` |
| Refunds and credit | `/refunds/[id]`, `/orders/[id]/refund-choice`, `/api/refunds/*`, `/api/store-credit/balance` |
| Admin operations | `/admin`, `/admin/products`, `/admin/orders`, `/admin/refunds`, `/admin/users`, `/admin/support-tickets` |
| Chat and support | `/api/chat/*`, `/api/contact`, `/api/admin/chat/*`, `/api/admin/support-tickets` |

## System Architecture

The project follows a layered architecture. The **presentation layer** consists of React components and Next.js pages. The **application/API layer** consists of Next.js route handlers under `app/api`, where HTTP requests are validated and translated into service calls. The **domain service layer** under `lib/services` owns business workflows and data-access coordination. The **integration layer** consists of Supabase, Stripe, Mailgun, Gemini, and Groq provider clients.



The service registry in `lib/services/service-boundaries.ts` documents the intended ownership model. This is important because several workflows overlap in an e-commerce system. For example, payment routes may trigger order settlement, but the payment service should not permanently own order persistence. Similarly, refund logic may call Stripe and store-credit tables, but refund services should not own product catalog decisions or route-level authorization.

| Boundary | Status | Main Responsibility |
|---|---:|---|
| Identity/Auth Service | Active | Profiles, password-change flows, user/admin profile authorization lookups, and profile API behavior. |
| Catalog Service | Active | Products, categories, reviews, product images, and catalog read/write coordination. |
| Cart Service | Active | Cart lookup, item loading, add/remove/update behavior, and cart clearing. |
| Order Service | Active | Order creation, order items, order status transitions, order history, and order detail access rules. |
| Payment Service | Active | Stripe checkout session creation, payment verification, and checkout settlement helpers. |
| Refund/Credit Service | Active | Refund requests, refunds, store credits, store-credit transactions, Stripe refund execution, and refund image coordination. |
| Support/Chat Service | Active | Chat conversations, messages, ratings, suggested prompts, support tickets, contact submissions, and admin support views. |
| Notification Service | Active | Email delivery coordination, Mailgun integration, and shared transactional email templates. |
| Admin Service | Active | Dashboard read-model aggregation for administrative metrics. |
| Shared Utilities | Planned | Cross-service types, shared service errors, and domain-neutral utilities. |

## Tech Stack

The project uses Next.js 16 with the App Router and React 19. Next.js provides file-system routing, route handlers, server rendering, static generation, and production build tooling.[1] React provides the component model used by the storefront, admin area, and client-side interactions.[2] Supabase is used through `@supabase/supabase-js` and `@supabase/ssr` for database and storage access.[3] Stripe powers checkout, webhook processing, and refunds.[4] Mailgun is used for email delivery through the notification service.[5]

| Layer | Technology | Current Package / File |
|---|---|---|
| Application framework | Next.js App Router | `next ^16.0.10`, `app/`, `app/api/` |
| UI runtime | React and React DOM | `react 19.2.0`, `react-dom 19.2.0` |
| Language | TypeScript | `typescript ^5`, `tsconfig.json` |
| Styling | Tailwind CSS with PostCSS | `tailwindcss ^4`, `@tailwindcss/postcss`, `postcss.config.mjs` |
| Database and storage | Supabase | `@supabase/supabase-js`, `@supabase/ssr` |
| Payments | Stripe | `stripe`, `@stripe/stripe-js` |
| Email | Mailgun | `mailgun.js`, `form-data` |
| Chatbot providers | Gemini and Groq-compatible provider abstraction | `@google/generative-ai`, `openai` |
| Charts and admin visualization | Recharts | `recharts` |
| Notifications in UI | React Hot Toast | `react-hot-toast` |
| Image processing | Sharp | `sharp` |
| Linting | ESLint with Next config | `eslint`, `eslint-config-next` |

## Repository Structure

The repository has been standardized around **npm**. The committed lockfile is `package-lock.json`, and alternate package-manager lock/workspace files were removed to avoid ambiguous install behavior.

```text
.
├── app/                         # Next.js App Router pages and API route handlers
│   ├── api/                     # Server-side HTTP endpoints
│   ├── admin/                   # Admin dashboard and back-office pages
│   ├── products/[id]/           # Product detail page
│   ├── shop/                    # Storefront catalog page
│   ├── orders/                  # Customer order history and order details
│   └── ...
├── components/                  # Shared storefront, auth, admin, chat, and product components
├── lib/                         # Supabase helpers, services, types, utilities, chatbot providers
│   ├── services/                # Domain service boundaries
│   ├── chatbot/                 # Chatbot abstraction and providers
│   ├── supabase-client.ts       # Browser-safe Supabase client
│   └── supabase-server.ts       # Server-only Supabase service-role client
├── public/                      # Static public assets, if needed
├── scripts/                     # Migration and HTTP smoke-test validation scripts
├── .env.example                 # Safe environment-variable template
├── .gitignore                   # Git ignore rules for secrets and generated artifacts
├── package.json                 # npm scripts and dependencies
├── package-lock.json            # npm lockfile
├── next.config.ts               # Next.js configuration
├── eslint.config.mjs            # ESLint configuration
├── postcss.config.mjs           # PostCSS/Tailwind configuration
└── tsconfig.json                # TypeScript configuration
```

## Environment Variables

Create a local environment file `.env.local`. The example file intentionally contains placeholders only. Real values must be supplied locally, in your deployment platform, or in a secrets manager.



| Variable | Required | Scope | Description |
|---|---:|---|---|
| `NEXT_PUBLIC_BASE_URL` | Recommended | Browser/server | Base URL used by application flows that need an absolute site URL. |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Browser/server | Public site URL, especially useful in deployment and redirect scenarios. |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Browser/server | Supabase project URL. Public by design. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Browser/server | Supabase anon key for browser-safe operations. Public by design, but should still match the correct project. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server only | Supabase service-role key used by server routes and services. **Never expose this in client code or commit it.** |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Yes | Browser/server | Stripe publishable key used for client-side Stripe flows. |
| `STRIPE_SECRET_KEY` | Yes | Server only | Stripe secret key used for checkout sessions, payment verification, and refunds. |
| `STRIPE_WEBHOOK_SECRET` | Yes | Server only | Stripe webhook signing secret used to verify webhook payloads. |
| `MAILGUN_API_KEY` | Required for email | Server only | Mailgun API key used by the notification service. |
| `MAILGUN_DOMAIN` | Required for email | Server only | Mailgun sending domain. |
| `CHATBOT_PROVIDER` | Optional | Server only | Chatbot provider selector. Supported values are `gemini` and `groq`. Defaults to `gemini`. |
| `GEMINI_API_KEY` | Required if using Gemini | Server only | Google Gemini API key for chatbot responses. |
| `GEMINI_MODEL` | Optional | Server only | Gemini model override. |
| `GROQ_API_KEY` | Required if using Groq | Server only | Groq API key for chatbot responses. |
| `GROQ_MODEL` | Optional | Server only | Groq model override. |
| `MIGRATION_SMOKE_BASE_URL` | Optional | Local validation | Base URL used by `npm run smoke:http`. |

## Setup From Scratch

The following steps assume a clean machine with Git, Node.js, and npm installed. The project has been validated with Node.js 22 in the cleanup environment. If you use a different version, prefer a current active or LTS Node.js version compatible with Next.js 16.[1]

### 1. Clone the repository

```bash
git clone <github-repository-url>
cd <repository-folder>
```

### 2. Install dependencies

Use npm because this repository is standardized on `package-lock.json`.

```bash
npm ci
```

For day-to-day development after dependency changes, use `npm install`. For reproducible installs in CI and fresh environments, use `npm ci`.

### 3. Create the environment file

```bash
cp .env.local
```

Open `.env.local` and replace every placeholder with the correct value from Supabase, Stripe, Mailgun, and the selected chatbot provider. 

### 4. Start the development server

```bash
npm run dev
```

By default, Next.js serves the application at `http://localhost:3000`. Open that URL in the browser to test the storefront. Admin and server-side features require valid Supabase data, a properly configured admin profile, and valid service credentials.

### 5. Run validation checks

```bash
npm run typecheck
npm run lint
npm run build
```

The cleanup validation confirmed that `npm run typecheck` and `npm run build` pass. `npm run lint` currently completes with warnings but no errors. The warnings are primarily existing `any` types, unused variables, and `<img>` usage warnings from Next.js image linting.

## Supabase Requirements

The codebase expects a Supabase project with database tables and storage buckets matching the application’s service boundaries. This repository does not currently include a full SQL set, so a new environment must be provisioned with an equivalent schema before all workflows can run end-to-end.

Known database tables referenced by the application include the following:

| Domain | Tables Referenced |
|---|---|
| Catalog | `products`, `product_images`, `categories`, `reviews` |
| Cart | `cart`, `cart_items` |
| Orders | `orders`, `order_items` |
| Refunds and credit | `refunds`, `refund_requests`, `store_credits`, `store_credit_transactions` |
| Identity and profile | `profiles`, `password_change_requests` |
| Support and chat | `chat_conversations`, `chat_messages`, `conversation_ratings`, `common_questions`, `suggested_prompts`, `support_tickets`, `contact_submissions` |

storage buckets referenced by the application include the following:

| Bucket | Purpose |
|---|---|
| `product-images` | Product image storage for catalog and admin product flows. |
| `refund-images` | Customer refund request image evidence. |

Supabase browser access is configured through `lib/supabase-client.ts`, which uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Server-side privileged operations use `lib/supabase-server.ts` and service modules with `SUPABASE_SERVICE_ROLE_KEY`. Because the service-role key bypasses Row Level Security, it must remain server-only and must never be exposed through `NEXT_PUBLIC_*` variables.[3]

## Stripe Configuration

Stripe is used for checkout, payment verification, webhook settlement, and refunds. The application expects both client-side and server-side Stripe credentials. The publishable key is used where browser-side Stripe is required, while the secret key is used only by server routes and payment/refund services.[4]

| Stripe Item | Where It Is Used |
|---|---|
| Publishable key | Client-side checkout integration and browser-visible Stripe setup. |
| Secret key | Checkout session creation, payment verification, refund operations, and server-side Stripe API calls. |
| Webhook signing secret | `/api/webhooks/stripe`, where incoming webhook payloads are verified before fulfillment logic runs. |

When configuring Stripe webhooks locally, use the Stripe CLI or Stripe Dashboard to forward checkout events to the local route:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Then copy the generated webhook signing secret into `STRIPE_WEBHOOK_SECRET` in `.env.local`. For production, configure the deployed webhook endpoint in the Stripe Dashboard and store the production signing secret in the deployment platform’s environment variables.

## Mailgun and Chatbot Configuration

Transactional email is coordinated by `lib/services/notifications/notification.service.ts`. The current implementation expects Mailgun credentials through `MAILGUN_API_KEY` and `MAILGUN_DOMAIN`. Email delivery can be disabled only by changing the relevant service behavior; missing Mailgun credentials may cause notification flows to warn or fail depending on the route.

The chatbot is configured through `lib/chatbot/chatbot.ts`. `CHATBOT_PROVIDER=gemini` uses the Gemini provider and requires `GEMINI_API_KEY`. `CHATBOT_PROVIDER=groq` uses the Groq provider and requires `GROQ_API_KEY`. Provider keys are server-only secrets and must not be exposed with a `NEXT_PUBLIC_` prefix.

## Available Scripts

| Script | Command | Purpose |
|---|---|---|
| `dev` | `next dev` | Starts the local development server. |
| `build` | `next build` | Creates an optimized production build. |
| `start` | `next start` | Starts the production server after a successful build. |
| `lint` | `eslint` | Runs ESLint over the project. |
| `typecheck` | `tsc --noEmit` | Runs TypeScript validation without emitting files. |
| `smoke:http` | `node scripts/migration-http-smoke.mjs` | Runs HTTP smoke checks against a local or deployed instance. |
| `validate:migration` | `node scripts/validate-migration-phase.mjs` | Runs migration-phase validation checks. |



## Deployment Notes

A typical deployment target for this project is Vercel because the application is a Next.js App Router project. Any platform that supports Next.js server routes, environment variables, and Stripe webhook delivery can also be used. Configure all variables from `.env.local` in the hosting dashboard before building the application.

For production deployments, pay special attention to Stripe webhook URLs, Supabase storage bucket policies, Supabase Row Level Security policies, admin authorization rules, and email domain verification. The application relies on external services for major workflows, so deployment is only complete when the deployed site, Supabase project, Stripe account, and Mailgun domain all point to the same environment.

## Troubleshooting

| Symptom | Likely Cause | Suggested Fix |
|---|---|---|
| Build fails because an environment variable is missing. | `.env.local` or deployment environment variables are incomplete. | Compare your environment with `.env.example` and fill in missing values. |
| Checkout cannot start. | Stripe secret or publishable key is invalid, or the checkout route cannot reach Stripe. | Verify `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, and Stripe account mode. |
| Webhook events are ignored or rejected. | The webhook signing secret does not match the endpoint. | Recreate or copy the correct `STRIPE_WEBHOOK_SECRET` for the exact endpoint. |
| Product images do not load. | Supabase storage bucket, image URL, or `next.config.ts` remote pattern is incorrect. | Confirm the bucket is public or signed URLs are handled, and update `remotePatterns` if the Supabase project URL changes. |
| Admin pages fail or show no data. | The current user is not authorized as an admin or the expected profile data is missing. | Check the `profiles` table and the project’s admin authorization logic. |
| Emails are not sent. | Mailgun key/domain is missing or the domain is not verified. | Verify `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, and Mailgun DNS/domain status. |
| Chatbot responses fail. | The selected provider lacks a valid API key. | Set `CHATBOT_PROVIDER` and the corresponding provider key. |

## Maintenance Checklist

Use this checklist before merging or pushing significant future changes.

| Area | Action |
|---|---|
| Repository hygiene | Run `git status --short` and confirm only intentional files are staged. |
| Secrets | Confirm no `.env*` file except `.env.example` is staged. |
| Dependencies | Use one package manager only. This repository uses npm and `package-lock.json`. |
| Validation | Run `npm run typecheck`, `npm run lint`, and `npm run build`. |
| Security | Run `npm audit` regularly and decide whether dependency updates are safe for the project. |
| Documentation | Update this README whenever setup, architecture, services, or environment variables change. |
| External services | Keep Supabase schema, Stripe webhooks, Mailgun settings, and deployment variables aligned by environment. |

## References

[1]: https://nextjs.org/docs "Next.js Documentation"
[2]: https://react.dev/reference/react "React Documentation"
[3]: https://supabase.com/docs "Supabase Documentation"
[4]: https://docs.stripe.com "Stripe Documentation"
[5]: https://documentation.mailgun.com/docs/mailgun "Mailgun Documentation"
[6]: https://nextjs.org/docs/app/guides/environment-variables "Next.js Environment Variables Documentation"

-----------------------------------------------------------------------------------------------------------------------------
This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.


## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!


stripe login 
stripe listen --forward-to localhost:3000/api/webhooks/stripe
