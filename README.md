# Token Tracker Backend

Backend service for tracking Solana tokens with significant price movements.

## Features

- Constant search for tokens with 20%+ price movement in last 30 minutes
- REST API endpoints
- Background worker for continuous monitoring
- PostgreSQL database support

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set environment variables (copy .env.example to .env):
```bash
cp .env.example .env
```

3. Add your Birdeye API key to .env:
```
BIRDEYE_API_KEY=your_key_here
```

4. Start the server:
```bash
npm start
```

5. Start the worker (separate terminal):
```bash
npm run worker
```

## Environment Variables

- `BIRDEYE_API_KEY` - Your Birdeye API key
- `PORT` - Server port (default: 3000)
- `DATABASE_URL` - PostgreSQL connection string (auto-provided by Railway)

## API Endpoints

- `GET /` - Health check and status
- `GET /health` - Service health endpoint
- `GET /api/big-movers` - Get tokens with significant movement (to be implemented)

## Deployment

This project is configured for Railway.app deployment. Just connect your GitHub repository and Railway will automatically deploy.

## License

MIT

