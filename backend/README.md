# LOOP NEARA API

Backend for LOOP NEARA — a video-first local marketplace and discovery platform.
Built with [NestJS](https://nestjs.com) and TypeScript.

## Getting Started

```bash
npm install
cp .env.example .env   # or create .env manually
npm run start:dev      # watch mode
```

API base URL: `http://localhost:4000/api`

Health check: `GET http://localhost:4000/api/health`

## Environment Variables

| Variable                | Default                 | Description                                |
| ----------------------- | ----------------------- | ------------------------------------------ |
| `NODE_ENV`              | `development`           | Runtime environment                        |
| `PORT`                  | `4000`                  | Port the API listens on                    |
| `FRONTEND_URL`          | `http://localhost:3000` | CORS origin (comma-separated for multiple) |
| `DATABASE_URL`          | —                       | MySQL connection string used by Prisma     |
| `CLOUDINARY_CLOUD_NAME` | —                       | Cloudinary cloud name                      |
| `CLOUDINARY_API_KEY`    | —                       | Cloudinary API key                         |
| `CLOUDINARY_API_SECRET` | —                       | Cloudinary API secret                      |

## Scripts

```bash
npm run start:dev   # dev server with watch mode
npm run build       # compile to dist/
npm run start:prod  # run compiled build
npm run start       # dev server without watch
```

## Structure

```text
src/
  main.ts                 # bootstrap: /api prefix, CORS, port
  app.module.ts           # root module
  config/                 # env configuration factory
  common/                 # shared guards/interceptors/filters (future)
  modules/
    health/               # GET /api/health
```
