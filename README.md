# LOOP NEARA

Frontend foundation built with [Next.js](https://nextjs.org) (App Router), TypeScript, and Tailwind CSS.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Scripts

```bash
npm run dev    # start dev server
npm run build  # production build
npm run start  # serve production build
npm run lint   # run eslint
```

## Structure

```text
src/
  app/         # App Router routes, root layout, global styles
  components/  # reusable UI components
  lib/         # utilities and helpers
  types/       # shared TypeScript types
public/        # static assets
```

## Brand tokens

Defined in `src/app/globals.css` via Tailwind v4 `@theme`: near-black `background`/`surface`, off-white `foreground`/`muted`, coral `accent`/`accent-hover`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
