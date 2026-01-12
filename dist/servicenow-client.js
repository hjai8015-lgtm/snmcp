/**
 * ServiceNow API Client for incident management
 */
export class ServiceNowClient {
    instance;
    auth;
    constructor(instance, username, password) {
        this.instance = instance.replace(/\/$/, '');
        this.auth = Buffer.from(`${username}:${password}`).toString('base64');
    }
    async request(endpoint, method = 'GET', body) {
        const url = `${this.instance}/api/now/table/${endpoint}`;
        const headers = {
            'Authorization': `Basic ${this.auth}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        };
        const options = {
            method,
            headers,
        };
        if (body) {
            options.body = JSON.stringify(body);
        }
        const response = await fetch(url, options);
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`ServiceNow API error: ${response.status} - ${errorText}`);
        }
        return response.json();
    }
    /**
     * Get incidents from ServiceNow
     */
    async getIncidents(options) {
        const params = new URLSearchParams();
        if (options?.limit) {
            params.append('sysparm_limit', options.limit.toString());
        }
        if (options?.query) {
            params.append('sysparm_query', options.query);
        }
        if (options?.fields && options.fields.length > 0) {
            params.append('sysparm_fields', options.fields.join(','));
        }
        const queryString = params.toString();
        const endpoint = `incident${queryString ? `?${queryString}` : ''}`;
        const response = await this.request(endpoint);
        return Array.isArray(response.result) ? response.result : [response.result];
    }
    /**
     * Get a single incident by sys_id or number
     */
    async getIncident(identifier) {
        try {
            // Try by sys_id first
            const response = await this.request(`incident/${identifier}`);
            return response.result;
        }
        catch {
            // Try by number
            const incidents = await this.getIncidents({
                query: `number=${identifier}`,
                limit: 1,
            });
            return incidents.length > 0 ? incidents[0] : null;
        }
    }
    /**
     * Create a new incident
     */
    async createIncident(incident) {
        const response = await this.request('incident', 'POST', incident);
        return response.result;
    }
    /**
     * Update an existing incident
     */
    async updateIncident(sysId, updates) {
        const response = await this.request(`incident/${sysId}`, 'PATCH', updates);
        return response.result;
    }
    /**
     * Test connection to ServiceNow instance
     */
    async testConnection() {
        try {
            await this.getIncidents({ limit: 1 });
            return true;
        }
        catch {
            return false;
        }
    }
}
