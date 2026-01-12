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

export class ServiceNowClient {
  private instance: string;
  private auth: string;

  constructor(instance: string, username: string, password: string) {
    this.instance = instance.replace(/\/$/, '');
    this.auth = Buffer.from(`${username}:${password}`).toString('base64');
  }

  private async request<T>(
    endpoint: string,
    method: string = 'GET',
    body?: object
  ): Promise<T> {
    const url = `${this.instance}/api/now/table/${endpoint}`;
    
    const headers: Record<string, string> = {
      'Authorization': `Basic ${this.auth}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    const options: RequestInit = {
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

    return response.json() as Promise<T>;
  }

  /**
   * Get incidents from ServiceNow
   */
  async getIncidents(options?: {
    limit?: number;
    query?: string;
    fields?: string[];
  }): Promise<Incident[]> {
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
    
    const response = await this.request<IncidentResponse>(endpoint);
    return Array.isArray(response.result) ? response.result : [response.result];
  }

  /**
   * Get a single incident by sys_id or number
   */
  async getIncident(identifier: string): Promise<Incident | null> {
    try {
      // Try by sys_id first
      const response = await this.request<IncidentResponse>(`incident/${identifier}`);
      return response.result as Incident;
    } catch {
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
  async createIncident(incident: Incident): Promise<Incident> {
    const response = await this.request<IncidentResponse>(
      'incident',
      'POST',
      incident
    );
    return response.result as Incident;
  }

  /**
   * Update an existing incident
   */
  async updateIncident(sysId: string, updates: Partial<Incident>): Promise<Incident> {
    const response = await this.request<IncidentResponse>(
      `incident/${sysId}`,
      'PATCH',
      updates
    );
    return response.result as Incident;
  }

  /**
   * Test connection to ServiceNow instance
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.getIncidents({ limit: 1 });
      return true;
    } catch {
      return false;
    }
  }
}
