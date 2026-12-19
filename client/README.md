# Upwrite Frontend

React TypeScript frontend for Upwrite, built with Vite, Tailwind CSS, Redux Toolkit, RTK Query, React Router, Framer Motion, and lucide-react.

## Setup

```bash
cd client
npm install
copy .env.example .env
npm run dev
```

Set the backend URL:

```txt
VITE_API_URL=http://localhost:5000/api/v1
```

## Architecture

- `app/`: Redux store and typed hooks.
- `services/baseApi.ts`: RTK Query base API with access-token attachment and refresh-token retry.
- `features/`: API modules and slices by product domain.
- `components/`: reusable UI and product components.
- `layouts/`: auth layout, app shell, root providers.
- `routes/`: protected/public route guards and lazy route tree.
- `pages/`: route-level screens.

## Product Direction

The UI is intentionally calm, content-first, responsive, and performance-conscious. Upwrite should feel premium through clarity, speed, typography, spacing, and consistency rather than heavy visual effects.

## What's New recording preview

Run the frontend with `npm run dev`, then open `/?whatsNew=recording` to play the deterministic 16.8-second announcement preview over safe demo data. The application renders only the preview and its background; browser toolbar removal is outside the page's control. For a clean 1920×1080 capture, use browser fullscreen or kiosk mode and set the viewport to 1920×1080.
