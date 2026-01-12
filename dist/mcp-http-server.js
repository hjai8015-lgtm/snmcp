#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { CallToolRequestSchema, ListToolsRequestSchema, } from '@modelcontextprotocol/sdk/types.js';
import { createServer } from 'http';
import { ServiceNowClient } from './servicenow-client.js';
// Environment variables
const PORT = parseInt(process.env.PORT || '3000', 10);
const SN_INSTANCE = process.env.SN_INSTANCE || 'https://k8s0840670-node1.thunder.devsnc.com';
const SN_USER = process.env.SN_USER || 'admin';
const SN_PASS = process.env.SN_PASS || 'admin';
// Initialize ServiceNow client
const snClient = new ServiceNowClient(SN_INSTANCE, SN_USER, SN_PASS);
// Define MCP tools
const tools = [
    {
        name: 'get_incidents',
        description: 'Retrieve incidents from ServiceNow. Can filter by query, limit results, and select specific fields.',
        inputSchema: {
            type: 'object',
            properties: {
                limit: {
                    type: 'number',
                    description: 'Maximum number of incidents to return (default: 10)',
                },
                query: {
                    type: 'string',
                    description: 'ServiceNow encoded query string (e.g., "state=1^priority=1" for new high priority incidents)',
                },
                fields: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'List of fields to return (e.g., ["number", "short_description", "state"])',
                },
            },
        },
    },
    {
        name: 'get_incident',
        description: 'Get a single incident by its sys_id or incident number (e.g., INC0010001)',
        inputSchema: {
            type: 'object',
            properties: {
                identifier: {
                    type: 'string',
                    description: 'The sys_id or incident number',
                },
            },
            required: ['identifier'],
        },
    },
    {
        name: 'create_incident',
        description: 'Create a new incident in ServiceNow',
        inputSchema: {
            type: 'object',
            properties: {
                short_description: {
                    type: 'string',
                    description: 'Brief description of the incident (required)',
                },
                description: {
                    type: 'string',
                    description: 'Detailed description of the incident',
                },
                urgency: {
                    type: 'string',
                    enum: ['1', '2', '3'],
                    description: 'Urgency level: 1=High, 2=Medium, 3=Low',
                },
                impact: {
                    type: 'string',
                    enum: ['1', '2', '3'],
                    description: 'Impact level: 1=High, 2=Medium, 3=Low',
                },
                category: {
                    type: 'string',
                    description: 'Category of the incident',
                },
                caller_id: {
                    type: 'string',
                    description: 'User sys_id or username of the caller',
                },
            },
            required: ['short_description'],
        },
    },
    {
        name: 'update_incident',
        description: 'Update an existing incident in ServiceNow',
        inputSchema: {
            type: 'object',
            properties: {
                sys_id: {
                    type: 'string',
                    description: 'The sys_id of the incident to update',
                },
                short_description: {
                    type: 'string',
                    description: 'Updated brief description',
                },
                description: {
                    type: 'string',
                    description: 'Updated detailed description',
                },
                state: {
                    type: 'string',
                    enum: ['1', '2', '3', '6', '7', '8'],
                    description: 'State: 1=New, 2=In Progress, 3=On Hold, 6=Resolved, 7=Closed, 8=Canceled',
                },
                urgency: {
                    type: 'string',
                    enum: ['1', '2', '3'],
                    description: 'Urgency level: 1=High, 2=Medium, 3=Low',
                },
                impact: {
                    type: 'string',
                    enum: ['1', '2', '3'],
                    description: 'Impact level: 1=High, 2=Medium, 3=Low',
                },
                close_notes: {
                    type: 'string',
                    description: 'Notes when resolving/closing the incident',
                },
                close_code: {
                    type: 'string',
                    description: 'Resolution code when closing',
                },
            },
            required: ['sys_id'],
        },
    },
    {
        name: 'test_connection',
        description: 'Test the connection to the ServiceNow instance',
        inputSchema: {
            type: 'object',
            properties: {},
        },
    },
    {
        name: 'help',
        description: 'Get help information about available ServiceNow operations and common queries',
        inputSchema: {
            type: 'object',
            properties: {
                topic: {
                    type: 'string',
                    enum: ['queries', 'states', 'priorities', 'all'],
                    description: 'Help topic: queries, states, priorities, or all',
                },
            },
        },
    },
];
// Help content
const helpContent = {
    queries: `## ServiceNow Query Examples
- By state: state=1 (New), state=2 (In Progress), state=6 (Resolved)
- By priority: priority=1 (Critical), priority=2 (High)
- Combine conditions: state=1^priority=1 (New AND Critical)
- OR conditions: state=1^ORstate=2 (New OR In Progress)
- Contains: short_descriptionLIKEnetwork`,
    states: `## Incident States
1=New, 2=In Progress, 3=On Hold, 6=Resolved, 7=Closed, 8=Canceled`,
    priorities: `## Priority & Urgency/Impact
Urgency: 1=High, 2=Medium, 3=Low
Impact: 1=High, 2=Medium, 3=Low`,
};
// Execute tool handler
async function handleToolCall(name, args) {
    switch (name) {
        case 'get_incidents': {
            const incidents = await snClient.getIncidents({
                limit: args?.limit || 10,
                query: args?.query,
                fields: args?.fields,
            });
            return JSON.stringify(incidents, null, 2);
        }
        case 'get_incident': {
            const incident = await snClient.getIncident(args?.identifier);
            if (!incident) {
                return 'Incident not found';
            }
            return JSON.stringify(incident, null, 2);
        }
        case 'create_incident': {
            const incidentData = {
                short_description: args?.short_description,
                description: args?.description,
                urgency: args?.urgency,
                impact: args?.impact,
                category: args?.category,
                caller_id: args?.caller_id,
            };
            Object.keys(incidentData).forEach((key) => {
                if (incidentData[key] === undefined) {
                    delete incidentData[key];
                }
            });
            const created = await snClient.createIncident(incidentData);
            return `Incident created successfully!\n\n${JSON.stringify(created, null, 2)}`;
        }
        case 'update_incident': {
            const sysId = args?.sys_id;
            const updates = {};
            const updateFields = ['short_description', 'description', 'state', 'urgency', 'impact'];
            updateFields.forEach((field) => {
                if (args?.[field] !== undefined) {
                    updates[field] = args[field];
                }
            });
            if (args?.close_notes) {
                updates['close_notes'] = args.close_notes;
            }
            if (args?.close_code) {
                updates['close_code'] = args.close_code;
            }
            const updated = await snClient.updateIncident(sysId, updates);
            return `Incident updated successfully!\n\n${JSON.stringify(updated, null, 2)}`;
        }
        case 'test_connection': {
            const isConnected = await snClient.testConnection();
            return isConnected
                ? `✅ Successfully connected to ServiceNow instance: ${SN_INSTANCE}`
                : `❌ Failed to connect to ServiceNow instance: ${SN_INSTANCE}`;
        }
        case 'help': {
            const topic = args?.topic || 'all';
            let helpText = '# ServiceNow MCP Server Help\n\n';
            if (topic === 'all' || topic === 'queries') {
                helpText += helpContent.queries + '\n\n';
            }
            if (topic === 'all' || topic === 'states') {
                helpText += helpContent.states + '\n\n';
            }
            if (topic === 'all' || topic === 'priorities') {
                helpText += helpContent.priorities + '\n\n';
            }
            return helpText;
        }
        default:
            throw new Error(`Unknown tool: ${name}`);
    }
}
// Store active transports for message handling
const transports = new Map();
// Create MCP server
function createMCPServer() {
    const server = new Server({
        name: 'servicenow-mcp-server',
        version: '1.0.0',
    }, {
        capabilities: {
            tools: {},
        },
    });
    server.setRequestHandler(ListToolsRequestSchema, async () => {
        return { tools };
    });
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        try {
            const result = await handleToolCall(name, args || {});
            return {
                content: [{ type: 'text', text: result }],
            };
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            return {
                content: [{ type: 'text', text: `Error: ${errorMessage}` }],
                isError: true,
            };
        }
    });
    return server;
}
// Send JSON response helper
function sendJson(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end(JSON.stringify(data));
}
// Parse request body
function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => resolve(body));
        req.on('error', reject);
    });
}
// HTTP request handler
async function handleRequest(req, res) {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    // CORS preflight
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        });
        res.end();
        return;
    }
    // Health check
    if (url.pathname === '/health' || url.pathname === '/') {
        sendJson(res, 200, {
            status: 'ok',
            service: 'servicenow-mcp-server',
            version: '1.0.0',
            instance: SN_INSTANCE,
            mcp_endpoint: '/mcp',
        });
        return;
    }
    // MCP SSE endpoint - GET for SSE connection
    if (url.pathname === '/mcp' && req.method === 'GET') {
        console.log('New MCP SSE connection');
        const transport = new SSEServerTransport('/mcp', res);
        const sessionId = Date.now().toString();
        transports.set(sessionId, transport);
        const server = createMCPServer();
        res.on('close', () => {
            console.log('MCP SSE connection closed');
            transports.delete(sessionId);
        });
        await server.connect(transport);
        return;
    }
    // MCP message endpoint - POST for sending messages
    if (url.pathname === '/mcp' && req.method === 'POST') {
        try {
            const body = await parseBody(req);
            const sessionId = url.searchParams.get('sessionId');
            if (sessionId && transports.has(sessionId)) {
                const transport = transports.get(sessionId);
                await transport.handlePostMessage(req, res, body);
            }
            else {
                // Handle as standalone request - create new transport
                const transport = new SSEServerTransport('/mcp', res);
                const server = createMCPServer();
                await server.connect(transport);
                await transport.handlePostMessage(req, res, body);
            }
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            sendJson(res, 500, { error: message });
        }
        return;
    }
    // 404 for unknown routes
    sendJson(res, 404, { error: 'Not found', available_endpoints: ['/health', '/mcp'] });
}
// Create and start server
const httpServer = createServer(handleRequest);
httpServer.listen(PORT, () => {
    console.log(`ServiceNow MCP Server running on http://localhost:${PORT}`);
    console.log(`Instance: ${SN_INSTANCE}`);
    console.log('\nEndpoints:');
    console.log(`  GET  /health - Health check`);
    console.log(`  GET  /mcp    - MCP SSE endpoint (for ChatGPT SDK)`);
    console.log(`  POST /mcp    - MCP message endpoint`);
    console.log('\n📋 MCP Server URL for ChatGPT:');
    console.log(`  https://your-render-app.onrender.com/mcp`);
});
