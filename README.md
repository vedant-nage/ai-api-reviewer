# AI API Reviewer & Security Scanner

[![CI/CD Pipeline](https://github.com/vedant-nage/ai-api-reviewer/actions/workflows/ci.yml/badge.svg)](https://github.com/vedant-nage/ai-api-reviewer/actions/workflows/ci.yml)

An enterprise-grade, AI-assisted security and API review tool that analyzes backend codebases, parses route ASTs, and leverages Groq LLMs (such as Qwen 2.5) to detect vulnerabilities, IDOR risks, broken authentication, sensitive data leakage, and OWASP API Top 10 issues.

## Features

- **AST Code Analysis**: Uses `@babel/parser` and `@babel/traverse` to extract route handlers, middleware chains, HTTP methods, and parameter schemes.
- **AI-Powered Vulnerability Detection**: Analyzes extracted endpoints with LLMs to detect:
  - Broken Object Level Authorization (BOLA / IDOR)
  - Broken User Authentication
  - Mass Assignment
  - Missing Rate Limiting / DoS risks
  - Broken Function Level Authorization (BFLA)
  - Sensitive Data Exposure & Injection
- **Automated GitHub Integration**: Webhook handling for Pull Requests and push events with automatic PR inline comments via Octokit.
- **Asynchronous Task Queue**: Background scanning powered by **BullMQ** and **Redis**.
- **Role-Based Access Control**: Multi-tenant organizations, JWT authentication, and secure password hashing with bcrypt.
- **Interactive Security Dashboard**: Responsive UI with vulnerability severity charts, scan history, and detailed finding remediation guidance.
- **Containerized Deployment**: Ready-to-go `Dockerfile` and `docker-compose.yml`.

---

## 🏗️ Architecture

```
ai-api-reviewer/
├── public/                # Frontend dashboard (HTML/CSS/JS)
├── src/
│   ├── config/            # DB, Redis, Logger, and Environment configurations
│   ├── controllers/       # Auth, Dashboard, Repo, and Webhook controllers
│   ├── middleware/        # JWT auth, error handlers, rate limiters
│   ├── models/            # Mongoose schemas (User, Org, RepoScan, ScanFinding)
│   ├── queues/            # BullMQ scan queue and worker processing
│   ├── routes/            # Express route handlers
│   ├── schemas/           # Zod validation schemas
│   ├── services/          # AST parser, GitHub API, Groq LLM services
│   ├── app.js             # Express application setup (middleware & routes)
│   └── server.js          # HTTP server, worker startup & graceful shutdown
├── tests/                 # Jest integration and unit tests
├── Dockerfile             # Multi-stage non-root container image definition
└── docker-compose.yml     # Multi-container orchestration (App, MongoDB, Redis)
```

---

## Prerequisites

- **Node.js**: v18+ or v20+
- **MongoDB**: v6+ or v7+
- **Redis**: v6+ or v7+
- **Groq API Key**: (Get one from [Groq Cloud Console](https://console.groq.com/))
- **GitHub Token**: Optional (for GitHub PR scanning and repo synchronization)

---

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/vedant-nage/ai-api-reviewer.git
cd ai-api-reviewer
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```env
PORT=3000
NODE_ENV=development
LOG_LEVEL=info
MONGODB_URI=mongodb://localhost:27017/ai-api-reviewer-db
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_URL=
JWT_SECRET=your_super_secret_jwt_key
GITHUB_TOKEN=your_github_token
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=qwen/qwen3.8-27b
```

### 4. Run with Docker Compose (Recommended)

```bash
docker compose up --build
```

### 5. Or Run Locally

```bash
# Start MongoDB and Redis services first, then:
npm start

# For development with nodemon:
npm run dev
```

---

## Running Tests

```bash
npm test
```

---

## DevOps & CI/CD

### Pipeline Architecture

Every `push` and `pull_request` to `main` triggers [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

```text
  push / pull_request (main)
           │
     ┌─────┴──────────────────┐
     ▼                        ▼
[1. lint]                [2. test]
 • ESLint                 • MongoDB 7 & Redis 7 services
 • npm audit (high/crit)  • Jest test suite (npm test)
     └─────┬──────────────────┘
           ▼
   [3. docker-build]
    • Multi-stage node:20-alpine build (non-root `node` user)
    • Trivy image scan (fails on HIGH / CRITICAL CVEs)
    • Container smoke test against GET /health
    • On push to main: push to ghcr.io/<owner>/<repo>:<sha> & :latest
           │ (push to main only)
           ▼
   [4. deploy]
    • POST to RENDER_DEPLOY_HOOK_URL to trigger Render rollout
```

### Running with Docker Compose

1. Create `.env` from `.env.example` and set a strong `JWT_SECRET`:
   ```bash
   cp .env.example .env
   ```
2. Build and start all services (`app`, `mongo`, `redis` with healthchecks, `condition: service_healthy`, `unless-stopped` restart policies, and named volumes `api-reviewer-mongo-data` and `api-reviewer-redis-data`):
   ```bash
   docker compose up --build -d
   ```
3. Verify `/health` and inspect structured JSON logs:
   ```bash
   curl -i http://localhost:3000/health
   docker compose logs -f app
   ```
4. Shut down cleanly (triggers `SIGTERM` graceful shutdown for HTTP server, BullMQ worker, MongoDB, and Redis):
   ```bash
   docker compose down
   ```

### Observability & Graceful Shutdown

- **`GET /health` & `GET /api/v1/health`**: Actively pings MongoDB and Redis (with a 1.5s timeout). Returns HTTP `200` (`{ "status": "ok", ... }`) when both are reachable, or HTTP `503` (`{ "status": "unhealthy", ... }`) when either dependency is down.
- **Structured Logging**: Powered by `pino` and `pino-http` (controlled via `LOG_LEVEL`), emitting JSON logs with automatic redaction of `Authorization` and `Cookie` headers.
- **Graceful Shutdown**: On `SIGTERM` or `SIGINT`, the server stops accepting new HTTP connections, drains active BullMQ worker jobs, and closes MongoDB and Redis connections cleanly.

### Required GitHub Secrets & Repository Settings

| Secret / Setting | Purpose | Where to Configure |
| --- | --- | --- |
| `RENDER_DEPLOY_HOOK_URL` | Triggers a Render service deployment after `main` build & push passes | GitHub Repo → **Settings → Secrets and variables → Actions** |
| `GITHUB_TOKEN` (built-in) | Authenticates to `ghcr.io` using `packages: write` workflow permission | Provided automatically by GitHub Actions |
| Workflow permissions | Allows pushing container images to GHCR | GitHub Repo → **Settings → Actions → General → Workflow permissions** |

---

## License

MIT License. See [LICENSE](LICENSE) for details.
