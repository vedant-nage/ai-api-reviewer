# AI API Reviewer & Security Scanner 🛡️🤖

An enterprise-grade, AI-assisted security and API review tool that analyzes backend codebases, parses route ASTs, and leverages Groq LLMs (such as Qwen 2.5) to detect vulnerabilities, IDOR risks, broken authentication, sensitive data leakage, and OWASP API Top 10 issues.

## 🚀 Features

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
│   ├── config/            # DB, Redis, and Environment configurations
│   ├── controllers/       # Auth, Dashboard, Repo, and Webhook controllers
│   ├── middleware/        # JWT auth, error handlers, rate limiters
│   ├── models/            # Mongoose schemas (User, Org, RepoScan, ScanFinding)
│   ├── queues/            # BullMQ scan queue and worker processing
│   ├── routes/            # Express route handlers
│   ├── schemas/           # Zod validation schemas
│   ├── services/          # AST parser, GitHub API, Groq LLM services
│   └── server.js          # Express app entry point
├── tests/                 # Jest integration and unit tests
├── Dockerfile             # Container image definition
└── docker-compose.yml     # Multi-container orchestration (App, MongoDB, Redis)
```

---

## 📋 Prerequisites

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
MONGODB_URI=mongodb://localhost:27017/ai-api-reviewer-db
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=your_super_secret_jwt_key
GITHUB_TOKEN=your_github_token
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=qwen/qwen3.8-27b
```

### 4. Run with Docker Compose (Recommended)

```bash
docker-compose up --build
```

### 5. Or Run Locally

```bash
# Start MongoDB and Redis services first, then:
npm start

# For development with nodemon:
npm run dev
```

---

## 🧪 Running Tests

```bash
npm test
```

---

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.
