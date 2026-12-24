# QueueFlow

QueueFlow is a local service desk application for configuring branches and services, booking appointments, issuing tickets and displaying queue activity.

## Setup

Use Node.js 22 or later and PostgreSQL. Create a database and copy `api/.env.example` to `api/.env`. Set `DATABASE_URL` to its connection URL.

1. In `api`, run `npm ci`, `npm run migrate` and `npm run dev`.
2. In `web`, run `npm ci` and `npm run dev`.
3. Open http://localhost:5173.

The API listens on port 3002. Set `VITE_API_URL` to change the browser API address. The display receives updates through a WebSocket connection.

## Features

- Configure organizations, branches and services.
- Book appointments with transactional capacity checks and check in visitors.
- Issue walk-in tickets, call the next ticket, transfer, pause, resume and complete service.
- View ticket history through the API and see service statistics.
- Open Display and select Fullscreen for the live desk display.

## Verification

Run `npm test` and `npm run build` in `api`, then `npm run build` in `web`. With a disposable database and running API, run `node scripts/workflow-check.mjs` from `api`. This creates example records and exercises booking, capacity, ticket transitions, WebSocket updates and analytics.

The current alpha uses a shared local workspace. Staff roles, customer accounts, reminders, scheduling slots, rescheduling and notification providers remain incomplete.

## Interface preview

[View the local interface screenshot](./screenshots/workspace.png). Example data is used where applicable.

## License

MIT, by Kevin Hakizimana.
