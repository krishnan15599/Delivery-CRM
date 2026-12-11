import api from './api';
import { API_ENDPOINTS } from '../constants/endpoints';
import { isGuestSession } from './authService';

/** The signed-in user's own business. */

export interface BusinessSettings {
  hubAddress?: string;
  supportEmail?: string;
  supportPhone?: string;
}

export interface Business {
  id: string;
  name: string;
  code: string;
  status: 'Active' | 'Suspended';
  settings: BusinessSettings;
}

export interface Team {
  id: string;
  name: string;
  city: string | null;
  hub_address: string | null;
  is_default: boolean;
  status: 'Active' | 'Inactive';
}

export const organizationService = {
  async getBusiness(): Promise<Business> {
    if (isGuestSession()) {
      return {
        id: 'ORG-GUEST',
        name: 'Guest Demo Workspace',
        code: 'GUEST',
        status: 'Active',
        settings: {
          hubAddress: '42, 100ft Road, Indiranagar, Bengaluru',
          supportEmail: 'guest.admin@gmail.com',
          supportPhone: '+91 98450 00000',
        },
      };
    }
    const { data } = await api.get<{ data: Business }>(API_ENDPOINTS.ORGANIZATION.BASE);
    return data.data;
  },

  /** Admin only */
  async updateBusiness(input: { name?: string; settings?: BusinessSettings }): Promise<Business> {
    if (isGuestSession()) {
      return {
        id: 'ORG-GUEST',
        name: input.name || 'Guest Demo Workspace',
        code: 'GUEST',
        status: 'Active',
        settings: input.settings || {},
      };
    }
    const { data } = await api.put<{ data: Business }>(API_ENDPOINTS.ORGANIZATION.BASE, input);
    return data.data;
  },

  /** Admin: all teams. Manager/Agent: their own. */
  async getTeams(): Promise<Team[]> {
    if (isGuestSession()) {
      return [
        {
          id: 'TEAM-GUEST-1',
          name: 'Main Team (Bengaluru)',
          city: 'Bengaluru',
          hub_address: 'Indiranagar Hub',
          is_default: true,
          status: 'Active',
        },
      ];
    }
    const { data } = await api.get<{ data: Team[] }>(API_ENDPOINTS.ORGANIZATION.TEAMS);
    return data.data || [];
  },
};
