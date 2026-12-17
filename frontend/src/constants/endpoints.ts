/**
 * Centralized API Endpoints Configuration
 */
export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    FORGOT_PASSWORD: '/auth/forgot-password',
    RESET_PASSWORD: '/auth/reset-password',
    ME: '/auth/me',
  },
  CUSTOMERS: {
    BASE: '/customers',
    BY_ID: (id: string) => `/customers/${id}`,
    DELIVERIES: (id: string) => `/customers/${id}/deliveries`,
  },
  AGENTS: {
    BASE: '/agents',
    BY_ID: (id: string) => `/agents/${id}`,
    STATUS: (id: string) => `/agents/${id}/status`,
    /** Live location */
    LOCATIONS: '/agents/locations',
    MY_LOCATION: '/agents/me/location',
    LOCATION: (id: string) => `/agents/${id}/location`,
    LOCATION_HISTORY: (id: string) => `/agents/${id}/location-history`,
  },
  DELIVERIES: {
    BASE: '/deliveries',
    BY_ID: (id: string) => `/deliveries/${id}`,
    TRACKING: (trackingNumber: string) => `/deliveries/tracking/${trackingNumber}`,
    STATUS: (id: string) => `/deliveries/${id}/status`,
    BULK_ASSIGN: '/deliveries/bulk-assign',
  },
  PROFILES: {
    BASE: '/profiles',
    CURRENT: '/profiles/current',
    ME: '/profiles/me',
    MY_LANGUAGE: '/profiles/me/language',
    BY_ID: (id: string) => `/profiles/${id}`,
  },
  ORGANIZATION: {
    BASE: '/organization',
    TEAMS: '/organization/teams',
  },
  MERCHANTS: {
    BASE: '/merchants',
    BY_ID: (id: string) => `/merchants/${id}`,
    API_KEYS: (id: string) => `/merchants/${id}/api-keys`,
    REVOKE_KEY: (id: string, keyId: string) => `/merchants/${id}/api-keys/${keyId}`,
  },
  PLATFORM: {
    ORGANIZATIONS: '/platform/organizations',
    ORGANIZATION_BY_ID: (id: string) => `/platform/organizations/${id}`,
    ORGANIZATION_ADMIN_PASSWORD: (id: string) => `/platform/organizations/${id}/admin-password`,
  },
  AI: {
    CHAT: '/ai/chat',
    CONFIRM: '/ai/confirm',
    TTS: '/ai/tts',
  },
  NOTIFICATIONS: {
    BASE: '/notifications',
    VAPID_PUBLIC_KEY: '/notifications/vapid-public-key',
    SUBSCRIBE: '/notifications/subscribe',
    UNSUBSCRIBE: '/notifications/unsubscribe',
    READ: (id: string) => `/notifications/${id}/read`,
    READ_ALL: '/notifications/read-all',
  },
  CHAT: {
    CONTACTS: '/chat/contacts',
    CONVERSATIONS: '/chat/conversations',
    DIRECT: '/chat/conversations/direct',
    MESSAGES: (id: string) => `/chat/conversations/${id}/messages`,
    READ: (id: string) => `/chat/conversations/${id}/read`,
  },
  TRACKING: {
    INFO: (token: string) => `/track/${token}`,
    CHAT: (token: string) => `/track/${token}/chat`,
    SEND_MESSAGE: (token: string) => `/track/${token}/chat/messages`,
    LOCATION: (token: string) => `/track/${token}/location`,
  },
} as const;

export default API_ENDPOINTS;

