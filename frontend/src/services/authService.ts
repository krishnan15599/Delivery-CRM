import api from './api';
import type { User, LoginResponse } from '../types/auth';
import { API_ENDPOINTS } from '../constants/endpoints';

const TOKEN_KEY = 'delivery_crm_auth_token';
const USER_KEY = 'delivery_crm_auth_user';
export const GUEST_TOKEN = 'guest-demo-token';

export const GUEST_USER: User = {
  id: 'USR-GUEST-001',
  name: 'Guest Admin',
  email: 'guest.admin@gmail.com',
  role: 'Admin',
  phone: '+91 98450 00000',
  status: 'Active',
  preferredLanguage: 'en',
  organizationId: 'ORG-GUEST',
  organization: {
    id: 'ORG-GUEST',
    name: 'Guest Demo Workspace',
    code: 'GUEST',
    status: 'Active',
  },
  teamIds: [],
  isGuest: true,
};

export const isGuestSession = (): boolean => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(TOKEN_KEY) === GUEST_TOKEN;
};

export const authService = {
  getStoredToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },

  /** Kept for API compat with older callers; no separate refresh token is used. */
  getStoredRefreshToken(): string | null {
    return null;
  },

  getStoredUser(): User | null {
    const data = localStorage.getItem(USER_KEY);
    if (!data) return null;
    try {
      return JSON.parse(data) as User;
    } catch {
      return null;
    }
  },

  /**
   * Authenticates against POST /api/auth/login.
   * Stores the backend-issued token so every subsequent API call is authenticated.
   * There is NO local/demo fallback: if the backend does not accept the
   * credentials, login fails. A fake local session would only show mock data
   * and make a wrong password look like it worked.
   */
  async login(email: string, password?: string): Promise<LoginResponse> {
    const cleanEmail = email.trim().toLowerCase();

    let body: { success: boolean; data: { user: User; token: string; expiresIn: number } } | undefined;
    try {
      const response = await api.post<{
        success: boolean;
        data: { user: User; token: string; expiresIn: number };
      }>(
        API_ENDPOINTS.AUTH.LOGIN,
        { email: cleanEmail, password: password ?? '' },
        // Render free tier sleeps when idle and needs ~50s to wake up; the default 10s timeout would fail the first login
        { timeout: 70000 }
      );
      body = response.data;
    } catch (err: any) {
      const status: number | undefined = err?.response?.status;
      if (status === 401) {
        throw new Error('Invalid email or password.');
      }
      if (status === 403) {
        throw new Error(err.response?.data?.message || 'Your account is not allowed to sign in.');
      }
      if (!err?.response || (status !== undefined && status >= 500)) {
        // Render free tier can take ~1 minute to wake up after being idle
        throw new Error('Server is not reachable right now (it may be waking up). Please try again in a minute.');
      }
      throw new Error(err.response?.data?.message || 'Login failed. Please try again.');
    }

    if (!body?.data?.user || !body?.data?.token) {
      throw new Error('Login failed: unexpected response from server.');
    }

    const { user, token, expiresIn } = body.data;
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));

    return {
      user,
      token,
      refreshToken: '',
      expiresIn,
    };
  },

  /**
   * Starts a local Guest Admin demo session with dummy data.
   */
  loginAsGuest(): LoginResponse {
    localStorage.setItem(TOKEN_KEY, GUEST_TOKEN);
    localStorage.setItem(USER_KEY, JSON.stringify(GUEST_USER));
    return {
      user: GUEST_USER,
      token: GUEST_TOKEN,
      refreshToken: '',
      expiresIn: 86400,
    };
  },

  /**
   * Fetches current authenticated user profile from GET /api/auth/me
   */
  async getMe(): Promise<User | null> {
    if (isGuestSession()) {
      return this.getStoredUser() || GUEST_USER;
    }
    try {
      const { data: body } = await api.get<{
        success: boolean;
        data: User;
      }>(API_ENDPOINTS.AUTH.ME);

      if (body?.data) {
        localStorage.setItem(USER_KEY, JSON.stringify(body.data));
        return body.data;
      }
      return this.getStoredUser();
    } catch {
      return this.getStoredUser();
    }
  },

  /**
   * Re-uses the stored token (no server round-trip).
   */
  async refreshToken(): Promise<string> {
    const current = this.getStoredToken();
    if (!current) throw new Error('No token available. Please log in again.');
    return current;
  },

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  async forgotPassword(email: string): Promise<string> {
    const cleanEmail = email.trim().toLowerCase();
    const redirectTo = `${window.location.origin}/reset-password`;
    try {
      const { data } = await api.post<{ success: boolean; message?: string }>(
        API_ENDPOINTS.AUTH.FORGOT_PASSWORD,
        { email: cleanEmail, redirectTo },
        { timeout: 70000 }
      );
      return data?.message || 'If an account exists for that email, a password reset link has been sent.';
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || 'Could not send reset link. Please try again.');
    }
  },

  async resetPassword(accessToken: string, password: string): Promise<string> {
    try {
      const { data } = await api.post<{ success: boolean; message?: string }>(
        API_ENDPOINTS.AUTH.RESET_PASSWORD,
        { accessToken, password },
        { timeout: 70000 }
      );
      return data?.message || 'Password has been reset successfully.';
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || 'Could not reset password. Please request a new link.');
    }
  },
};
