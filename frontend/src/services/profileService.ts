import api from './api';
import { API_ENDPOINTS } from '../constants/endpoints';
import type { User, UserRole } from '../types/auth';
import type { ApiResponse } from '../types/common';
import { isGuestSession, GUEST_USER } from './authService';

export interface ProfileInput {
  name?: string;
  email?: string;
  phone?: string;
  role?: UserRole;
  status?: 'Active' | 'Inactive';
  avatarUrl?: string;
  temporaryPassword?: string;
  password?: string;
  vehicleType?: string;
  hubLocation?: string;
}

const PROFILES_STORAGE_KEY = 'delivery_crm_profiles';

const getInitialProfiles = (): User[] => [
  {
    id: 'USR-001',
    name: 'Krishnan K.',
    email: 'admin@deliverycrm.in',
    role: 'Admin',
    phone: '+91 98450 12345',
  },
  {
    id: 'USR-002',
    name: 'Sarah Jenkins',
    email: 'manager@deliverycrm.in',
    role: 'Manager',
    phone: '+91 98765 43210',
  },
  {
    id: 'USR-003',
    name: 'Rahul Sharma',
    email: 'agent@deliverycrm.in',
    role: 'Agent',
    phone: '+91 98111 22334',
  },
];

const getStoredProfiles = (): User[] => {
  const data = localStorage.getItem(PROFILES_STORAGE_KEY);
  if (!data) {
    const initial = getInitialProfiles();
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(data);
  } catch {
    return getInitialProfiles();
  }
};

const saveStoredProfiles = (profiles: User[]) => {
  localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
};

export const profileService = {
  /**
   * Fetch currently authenticated user's profile
   */
  async getCurrentProfile(): Promise<User | null> {
    if (isGuestSession()) {
      return GUEST_USER;
    }
    const response = await api.get<ApiResponse<User>>(API_ENDPOINTS.PROFILES.CURRENT);
    return response.data.data;
  },

  /**
   * Fetch all user profiles (Admin / Manager)
   */
  async getProfiles(): Promise<User[]> {
    if (!isGuestSession()) {
      const response = await api.get<ApiResponse<User[]>>(API_ENDPOINTS.PROFILES.BASE);
      return response.data.data || [];
    }
    return getStoredProfiles();
  },

  /**
   * Fetch user profile by ID
   */
  async getProfileById(id: string): Promise<User | null> {
    if (!isGuestSession()) {
      const response = await api.get<ApiResponse<User>>(API_ENDPOINTS.PROFILES.BY_ID(id));
      return response.data.data;
    }
    return getStoredProfiles().find((p) => p.id === id) || null;
  },

  /**
   * Create new profile (Admin can create Manager/Agent; Manager can create Agent)
   */
  async createProfile(input: ProfileInput): Promise<User> {
    if (!isGuestSession()) {
      const response = await api.post<ApiResponse<User>>(API_ENDPOINTS.PROFILES.BASE, input);
      return response.data.data;
    }
    const newProfile: User = {
      id: `USR-${Date.now().toString().slice(-4)}`,
      name: input.name || 'New Staff Member',
      email: (input.email || '').toLowerCase().trim(),
      role: input.role || 'Agent',
      phone: input.phone || '',
    };
    const list = getStoredProfiles();
    saveStoredProfiles([...list, newProfile]);
    return newProfile;
  },

  /**
   * Update profile (Admin or current user profile update)
   */
  async updateProfile(id: string, input: ProfileInput): Promise<User> {
    if (!isGuestSession()) {
      const response = await api.put<ApiResponse<User>>(API_ENDPOINTS.PROFILES.BY_ID(id), input);
      return response.data.data;
    }
    const list = getStoredProfiles();
    const idx = list.findIndex((p) => p.id === id);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...input };
      saveStoredProfiles(list);
      return list[idx];
    }
    throw new Error(`Profile ${id} not found`);
  },

  /**
   * Delete profile (Admin only)
   */
  async deleteProfile(id: string): Promise<boolean> {
    if (!isGuestSession()) {
      await api.delete(API_ENDPOINTS.PROFILES.BY_ID(id));
      return true;
    }
    const list = getStoredProfiles().filter((p) => p.id !== id);
    saveStoredProfiles(list);
    return true;
  },
};

