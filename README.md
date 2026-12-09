# TimeToWork

Web application (React 19 + Node.js 26 + PostgreSQL 17) to register daily working hours (`Start`, `Lunch`, `Return`, `End`), track additional time off, project expected finishing times, and review daily working-time reports.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, React Router, Axios, PWA (`vite-plugin-pwa`), Vitest
- **Backend**: Node.js 26.x, Express 5, TypeScript, Prisma ORM, PostgreSQL 17, Jest
- **Infrastructure**: Docker & Docker Compose

## Quick Start (Local Development)

1. Start PostgreSQL 17 via Docker:
   ```bash
   docker compose up -d postgres
   ```
2. Configure backend environment:
   ```bash
   cp backend/.env.example backend/.env
   ```
   *(Update `DATABASE_URL` port to `5433` when using the `docker-compose.yml` Postgres service.)*
3. Install dependencies, run Prisma migrations, and start the backend:
   ```bash
   cd backend
   npm install
   npx prisma migrate dev
   npm run dev
   ```
   API runs at `http://localhost:4000` (`GET /api/health`).
4. Install dependencies and start the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Frontend runs at `http://localhost:5173`.

## Full Stack via Docker Compose

```bash
cp .env.example .env
docker compose up --build -d
```

App will be served at `http://localhost:8080` and API at `http://localhost:4000/api/health`.

## Tests & Builds

```bash
# Frontend
npm --prefix frontend run build
npm --prefix frontend run lint
npm --prefix frontend test

# Backend
npm --prefix backend run build
npm --prefix backend test
```
