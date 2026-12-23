# QueueFlow

QueueFlow tracks work items through a queue and records each state change. Its scope was inferred from the portfolio name because the supplied specification ends before this project.

## Setup

Use Node.js 22 or later and PostgreSQL.

1. Create a PostgreSQL database and copy `api/.env.example` to `api/.env`.
2. Configure `DATABASE_URL`, then run `npm ci`, `npm run migrate` and `npm run dev` in `api`.
3. Run `npm ci` and `npm run dev` in `web`.
4. Open http://localhost:5173.

The API listens on localhost port 3002. Set `VITE_API_URL` in the web environment to use a different address. This alpha has a shared workspace intended for local use.

## Features

- Create work items with a description and priority.
- Move items through queued, running, completed and failed states.
- Retry failed items and inspect their state history.

## Verification

Run `npm test` and `npm run build` in `api`, then `npm run build` in `web`. The unit tests cover input and state transitions. PostgreSQL integration verification remains outstanding.

## License

MIT, by Kevin Hakizimana.
