#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, } from '@modelcontextprotocol/sdk/types.js';
import { ServiceNowClient } from './servicenow-client.js';
// Environment variables for ServiceNow connection
const SN_INSTANCE = process.env.SN_INSTANCE || 'https://k8s0840670-node1.thunder.devsnc.com';
const SN_USER = process.env.SN_USER || 'admin';
const SN_PASS = process.env.SN_PASS || 'admin';
// Initialize ServiceNow client
const snClient = new ServiceNowClient(SN_INSTANCE, SN_USER, SN_PASS);
// Define available tools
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
    queries: `
## ServiceNow Query Examples

Common query patterns for filtering incidents:

- **By state**: \`state=1\` (New), \`state=2\` (In Progress), \`state=6\` (Resolved)
- **By priority**: \`priority=1\` (Critical), \`priority=2\` (High)
- **By assignment group**: \`assignment_group=<sys_id>\`
- **By caller**: \`caller_id=<sys_id>\`
- **Combine conditions**: \`state=1^priority=1\` (New AND Critical)
- **OR conditions**: \`state=1^ORstate=2\` (New OR In Progress)
- **Contains**: \`short_descriptionLIKEnetwork\` (description contains "network")
- **Date range**: \`opened_at>=javascript:gs.beginningOfLastMonth()\`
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

**Urgency Levels:**
- 1 = High
- 2 = Medium  
- 3 = Low

**Impact Levels:**
- 1 = High (Enterprise-wide)
- 2 = Medium (Department)
- 3 = Low (Individual)

**Priority** is calculated from Impact × Urgency:
- Priority 1 (Critical): High Impact + High Urgency
- Priority 2 (High): High Impact + Medium Urgency, or Medium Impact + High Urgency
- Priority 3 (Moderate): Various combinations
- Priority 4 (Low): Low Impact + Low Urgency
`,
};
// Create MCP server
const server = new Server({
    name: 'servicenow-mcp-server',
    version: '1.0.0',
}, {
    capabilities: {
        tools: {},
    },
});
// Handle list tools request
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools };
});
// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        switch (name) {
            case 'get_incidents': {
                const incidents = await snClient.getIncidents({
                    limit: args?.limit || 10,
                    query: args?.query,
                    fields: args?.fields,
                });
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(incidents, null, 2),
                        },
                    ],
                };
            }
            case 'get_incident': {
                const incident = await snClient.getIncident(args?.identifier);
                if (!incident) {
                    return {
                        content: [
                            {
                                type: 'text',
                                text: 'Incident not found',
                            },
                        ],
                        isError: true,
                    };
                }
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(incident, null, 2),
                        },
                    ],
                };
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
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Incident created successfully!\n\n${JSON.stringify(created, null, 2)}`,
                        },
                    ],
                };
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
                // Handle close notes and code
                if (args?.close_notes) {
                    updates['close_notes'] = args.close_notes;
                }
                if (args?.close_code) {
                    updates['close_code'] = args.close_code;
                }
                const updated = await snClient.updateIncident(sysId, updates);
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Incident updated successfully!\n\n${JSON.stringify(updated, null, 2)}`,
                        },
                    ],
                };
            }
            case 'test_connection': {
                const isConnected = await snClient.testConnection();
                return {
                    content: [
                        {
                            type: 'text',
                            text: isConnected
                                ? `✅ Successfully connected to ServiceNow instance: ${SN_INSTANCE}`
                                : `❌ Failed to connect to ServiceNow instance: ${SN_INSTANCE}`,
                        },
                    ],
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
                return {
                    content: [
                        {
                            type: 'text',
                            text: helpText,
                        },
                    ],
                };
            }
            default:
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Unknown tool: ${name}`,
                        },
                    ],
                    isError: true,
                };
        }
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        return {
            content: [
                {
                    type: 'text',
                    text: `Error: ${errorMessage}`,
                },
            ],
            isError: true,
        };
    }
});
// Start the server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('ServiceNow MCP Server running on stdio');
}
main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
});
