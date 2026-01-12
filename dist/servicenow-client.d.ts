/**
 * ServiceNow API Client for incident management
 */
export interface Incident {
    sys_id?: string;
    number?: string;
    short_description: string;
    description?: string;
    urgency?: string;
    impact?: string;
    state?: string;
    priority?: string;
    caller_id?: string;
    category?: string;
    subcategory?: string;
    assignment_group?: string;
    assigned_to?: string;
}
export interface IncidentResponse {
    result: Incident | Incident[];
}
export declare class ServiceNowClient {
    private instance;
    private auth;
    constructor(instance: string, username: string, password: string);
    private request;
    /**
     * Get incidents from ServiceNow
     */
    getIncidents(options?: {
        limit?: number;
        query?: string;
        fields?: string[];
    }): Promise<Incident[]>;
    /**
     * Get a single incident by sys_id or number
     */
    getIncident(identifier: string): Promise<Incident | null>;
    /**
     * Create a new incident
     */
    createIncident(incident: Incident): Promise<Incident>;
    /**
     * Update an existing incident
     */
    updateIncident(sysId: string, updates: Partial<Incident>): Promise<Incident>;
    /**
     * Test connection to ServiceNow instance
     */
    testConnection(): Promise<boolean>;
}
