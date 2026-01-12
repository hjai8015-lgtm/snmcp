#!/usr/bin/env node
import { createServer } from 'http';
import { ServiceNowClient } from './servicenow-client.js';
// Environment variables
const PORT = parseInt(process.env.PORT || '3000', 10);
const SN_INSTANCE = process.env.SN_INSTANCE || 'https://k8s0840670-node1.thunder.devsnc.com';
const SN_USER = process.env.SN_USER || 'admin';
const SN_PASS = process.env.SN_PASS || 'admin';
// Initialize ServiceNow client
const snClient = new ServiceNowClient(SN_INSTANCE, SN_USER, SN_PASS);
// Tool definitions for OpenAI/ChatGPT function calling format
const toolDefinitions = [
    {
        type: 'function',
        function: {
            name: 'get_incidents',
            description: 'Retrieve incidents from ServiceNow. Can filter by query, limit results, and select specific fields.',
            parameters: {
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
    },
    {
        type: 'function',
        function: {
            name: 'get_incident',
            description: 'Get a single incident by its sys_id or incident number (e.g., INC0010001)',
            parameters: {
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
    },
    {
        type: 'function',
        function: {
            name: 'create_incident',
            description: 'Create a new incident in ServiceNow',
            parameters: {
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
    },
    {
        type: 'function',
        function: {
            name: 'update_incident',
            description: 'Update an existing incident in ServiceNow',
            parameters: {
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
    },
    {
        type: 'function',
        function: {
            name: 'test_connection',
            description: 'Test the connection to the ServiceNow instance',
            parameters: {
                type: 'object',
                properties: {},
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'help',
            description: 'Get help information about available ServiceNow operations and common queries',
            parameters: {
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
    },
];
// Help content
const helpContent = {
    queries: `
## ServiceNow Query Examples

Common query patterns for filtering incidents:

- **By state**: \`state=1\` (New), \`state=2\` (In Progress), \`state=6\` (Resolved)
- **By priority**: \`priority=1\` (Critical), \`priority=2\` (High)
- **By assignment group**: \`assignment_group=<sys_id>\`
- **Combine conditions**: \`state=1^priority=1\` (New AND Critical)
- **OR conditions**: \`state=1^ORstate=2\` (New OR In Progress)
- **Contains**: \`short_descriptionLIKEnetwork\` (description contains "network")
`,
    states: `
## Incident States

| Value | State |
|-------|-------|
| 1 | New |
| 2 | In Progress |
| 3 | On Hold |
| 6 | Resolved |
| 7 | Closed |
| 8 | Canceled |
`,
    priorities: `
## Priority & Urgency/Impact Matrix

**Urgency Levels:** 1=High, 2=Medium, 3=Low
**Impact Levels:** 1=High, 2=Medium, 3=Low
**Priority** is calculated from Impact × Urgency
`,
};
// Execute tool
async function executeTool(name, args) {
    switch (name) {
        case 'get_incidents': {
            const incidents = await snClient.getIncidents({
                limit: args?.limit || 10,
                query: args?.query,
                fields: args?.fields,
            });
            return { success: true, incidents };
        }
        case 'get_incident': {
            const incident = await snClient.getIncident(args?.identifier);
            if (!incident) {
                return { success: false, error: 'Incident not found' };
            }
            return { success: true, incident };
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
            // Remove undefined fields
            Object.keys(incidentData).forEach((key) => {
                if (incidentData[key] === undefined) {
                    delete incidentData[key];
                }
            });
            const created = await snClient.createIncident(incidentData);
            return { success: true, message: 'Incident created successfully', incident: created };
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
            return { success: true, message: 'Incident updated successfully', incident: updated };
        }
        case 'test_connection': {
            const isConnected = await snClient.testConnection();
            return {
                success: isConnected,
                message: isConnected
                    ? `Connected to ServiceNow instance: ${SN_INSTANCE}`
                    : `Failed to connect to ServiceNow instance: ${SN_INSTANCE}`,
            };
        }
        case 'help': {
            const topic = args?.topic || 'all';
            let helpText = '# ServiceNow MCP Server Help\n\n';
            if (topic === 'all' || topic === 'queries') {
                helpText += helpContent.queries + '\n';
            }
            if (topic === 'all' || topic === 'states') {
                helpText += helpContent.states + '\n';
            }
            if (topic === 'all' || topic === 'priorities') {
                helpText += helpContent.priorities + '\n';
            }
            return { success: true, help: helpText };
        }
        default:
            return { success: false, error: `Unknown tool: ${name}` };
    }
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
// Send JSON response
function sendJson(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end(JSON.stringify(data));
}
// HTTP request handler
async function handleRequest(req, res) {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    // CORS preflight
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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
        });
        return;
    }
    // List available tools (OpenAI format)
    if (url.pathname === '/tools' && req.method === 'GET') {
        sendJson(res, 200, { tools: toolDefinitions });
        return;
    }
    // Execute a tool
    if (url.pathname === '/execute' && req.method === 'POST') {
        try {
            const body = await parseBody(req);
            const { tool, arguments: args } = JSON.parse(body);
            if (!tool) {
                sendJson(res, 400, { error: 'Missing tool name' });
                return;
            }
            const result = await executeTool(tool, args || {});
            sendJson(res, 200, result);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            sendJson(res, 500, { success: false, error: message });
        }
        return;
    }
    // OpenAI-compatible function call endpoint
    if (url.pathname === '/v1/chat/completions' && req.method === 'POST') {
        try {
            const body = await parseBody(req);
            const request = JSON.parse(body);
            // Check if there are tool calls to process
            const lastMessage = request.messages?.[request.messages.length - 1];
            if (lastMessage?.tool_calls) {
                const toolResults = [];
                for (const toolCall of lastMessage.tool_calls) {
                    const args = JSON.parse(toolCall.function.arguments || '{}');
                    const result = await executeTool(toolCall.function.name, args);
                    toolResults.push({
                        tool_call_id: toolCall.id,
                        role: 'tool',
                        content: JSON.stringify(result),
                    });
                }
                sendJson(res, 200, {
                    id: `chatcmpl-${Date.now()}`,
                    object: 'chat.completion',
                    created: Math.floor(Date.now() / 1000),
                    model: 'servicenow-mcp',
                    choices: [{
                            index: 0,
                            message: {
                                role: 'assistant',
                                content: JSON.stringify(toolResults),
                            },
                            finish_reason: 'stop',
                        }],
                });
                return;
            }
            // Return available tools for function calling
            sendJson(res, 200, {
                id: `chatcmpl-${Date.now()}`,
                object: 'chat.completion',
                created: Math.floor(Date.now() / 1000),
                model: 'servicenow-mcp',
                choices: [{
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: null,
                            tool_calls: null,
                        },
                        finish_reason: 'stop',
                    }],
                tools: toolDefinitions,
            });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            sendJson(res, 500, { error: message });
        }
        return;
    }
    // 404 for unknown routes
    sendJson(res, 404, { error: 'Not found' });
}
// Create and start server
const server = createServer(handleRequest);
server.listen(PORT, () => {
    console.log(`ServiceNow MCP HTTP Server running on http://localhost:${PORT}`);
    console.log(`Instance: ${SN_INSTANCE}`);
    console.log('\nEndpoints:');
    console.log(`  GET  /health    - Health check`);
    console.log(`  GET  /tools     - List available tools`);
    console.log(`  POST /execute   - Execute a tool`);
    console.log(`  POST /v1/chat/completions - OpenAI-compatible endpoint`);
});
