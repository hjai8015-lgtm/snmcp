# ServiceNow MCP Server

A Model Context Protocol (MCP) server that connects to ServiceNow instances for incident management. Includes both **stdio** (for Claude Desktop) and **HTTP** (for ChatGPT SDK) transports.

## Features

- **Get Incidents**: Retrieve incidents with filtering, pagination, and field selection
- **Get Single Incident**: Fetch a specific incident by sys_id or number
- **Create Incident**: Create new incidents with customizable fields
- **Update Incident**: Modify existing incidents (state, priority, etc.)
- **Test Connection**: Verify connectivity to ServiceNow instance
- **Help**: Get guidance on queries, states, and priorities

## Installation

```bash
npm install
npm run build
```

## Configuration

Set environment variables or create a `.env` file:

```bash
SN_INSTANCE=https://your-instance.service-now.com
SN_USER=your_username
SN_PASS=your_password
PORT=3000  # For HTTP server
```

## Usage

### Run Locally

```bash
# HTTP Server (for ChatGPT SDK)
npm run dev:http      # Development
npm run start:http    # Production

# Stdio Server (for Claude Desktop)
npm run dev           # Development
npm start             # Production
```

### HTTP API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/tools` | GET | List available tools (OpenAI format) |
| `/execute` | POST | Execute a tool |
| `/v1/chat/completions` | POST | OpenAI-compatible endpoint |

### Example API Calls

```bash
# Health check
curl http://localhost:3000/health

# List tools
curl http://localhost:3000/tools

# Execute a tool
curl -X POST http://localhost:3000/execute \
  -H "Content-Type: application/json" \
  -d '{"tool":"get_incidents","arguments":{"limit":5}}'

# Create incident
curl -X POST http://localhost:3000/execute \
  -H "Content-Type: application/json" \
  -d '{"tool":"create_incident","arguments":{"short_description":"Test incident"}}'
```

---

## Deployment Options

### 1. Render.com (Recommended - Free Tier)

1. Push code to GitHub
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect your GitHub repo
4. Settings will auto-detect from `render.yaml`
5. Add environment variables:
   - `SN_INSTANCE`
   - `SN_USER`
   - `SN_PASS`
6. Deploy!

**URL**: `https://servicenow-mcp-server.onrender.com`

### 2. Railway.app

1. Push code to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Add environment variables in the dashboard
4. Deploy!

**URL**: `https://your-app.up.railway.app`

### 3. Docker (Any Cloud)

```bash
# Build
docker build -t servicenow-mcp .

# Run
docker run -p 3000:3000 \
  -e SN_INSTANCE=https://your-instance.service-now.com \
  -e SN_USER=admin \
  -e SN_PASS=admin \
  servicenow-mcp
```

Deploy to: AWS ECS, Google Cloud Run, Azure Container Apps, DigitalOcean App Platform

### 4. Vercel / Netlify (Serverless)

Not recommended for this use case as it requires persistent connections.

---

## ChatGPT Developer App SDK Integration

Once deployed, use the HTTP endpoint with ChatGPT's function calling:

```javascript
// Example: Using with OpenAI SDK
const response = await fetch('https://your-deployed-url.com/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    tool: 'get_incidents',
    arguments: { limit: 10, query: 'state=1' }
  })
});

const result = await response.json();
```

The `/tools` endpoint returns tools in OpenAI function-calling format, ready for integration.

---

## Claude Desktop Integration

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "servicenow": {
      "command": "node",
      "args": ["/path/to/snmcp/dist/index.js"],
      "env": {
        "SN_INSTANCE": "https://your-instance.service-now.com",
        "SN_USER": "your_username",
        "SN_PASS": "your_password"
      }
    }
  }
}
```

---

## Available Tools

| Tool | Description |
|------|-------------|
| `get_incidents` | Retrieve incidents with optional filters |
| `get_incident` | Get a single incident by ID or number |
| `create_incident` | Create a new incident |
| `update_incident` | Update an existing incident |
| `test_connection` | Test ServiceNow connectivity |
| `help` | Get help on queries, states, priorities |

## Query Examples

```
state=1                    # New incidents
priority=1                 # Critical priority
state=1^priority=1         # New AND Critical
state=1^ORstate=2          # New OR In Progress
short_descriptionLIKEnetwork  # Contains "network"
```

## License

MIT
