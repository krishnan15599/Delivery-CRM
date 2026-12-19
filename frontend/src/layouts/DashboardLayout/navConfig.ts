import type { ComponentType } from 'react';
import {
  LayoutGrid,
  Package,
  Users,
  Bike,
  IndianRupee,
  MessageSquare,
  BarChart2,
  Settings as SettingsIcon,
  Building2,
  ScanBarcode,
  Store,
  MapPinned,
  Bell,
} from 'lucide-react';
import type { UserRole } from '../../types/auth';

export interface NavItem {
  name: string;
  path: string;
  icon: ComponentType<{ className?: string }>;
  /** Must match the allowedRoles on the route in App.tsx */
  roles: UserRole[];
  /** Extra words the command palette matches on */
  keywords?: string;
  /** Live count shown as a pill on the sidebar link */
  badge?: 'notifications';
}

export interface NavGroup {
  /** Omit for an unlabelled group at the top */
  title?: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      {
        name: 'Overview',
        path: '/dashboard',
        icon: LayoutGrid,
        roles: ['Admin', 'Manager'],
        keywords: 'home dashboard overview kpi',
      },
    ],
  },
  {
    title: 'Operations',
    items: [
      {
        name: 'Deliveries',
        path: '/deliveries',
        icon: Package,
        roles: ['Admin', 'Manager', 'Agent'],
        keywords: 'orders shipments parcels tracking',
      },
      {
        name: 'Fleet map',
        path: '/live-map',
        icon: MapPinned,
        roles: ['Admin', 'Manager'],
        keywords: 'live map gps tracking location where riders drivers couriers fleet',
      },
      {
        name: 'Hub Scan',
        path: '/hub-scan',
        icon: ScanBarcode,
        roles: ['Admin', 'Manager'],
        keywords: 'barcode inbound warehouse',
      },
      {
        name: 'Chat',
        path: '/chat',
        icon: MessageSquare,
        roles: ['Admin', 'Manager', 'Agent'],
        keywords: 'messages inbox conversation',
      },
      {
        name: 'Notifications',
        path: '/notifications',
        icon: Bell,
        roles: ['Admin', 'Manager', 'Agent'],
        keywords: 'alerts activity updates bell',
        badge: 'notifications',
      },
    ],
  },
  {
    title: 'Network',
    items: [
      {
        name: 'Customers',
        path: '/customers',
        icon: Users,
        roles: ['Admin', 'Manager'],
        keywords: 'clients contacts',
      },
      {
        name: 'Merchants',
        path: '/merchants',
        icon: Store,
        roles: ['Admin', 'Manager'],
        keywords: 'shops stores api keys',
      },
      {
        name: 'Couriers',
        path: '/agents',
        icon: Bike,
        roles: ['Admin', 'Manager'],
        keywords: 'agents riders drivers fleet staff',
      },
    ],
  },
  {
    title: 'Finance & insights',
    items: [
      {
        name: 'Collections',
        path: '/collections',
        icon: IndianRupee,
        roles: ['Admin'],
        keywords: 'cod cash settlement payments',
      },
      {
        name: 'Reports',
        path: '/reports',
        icon: BarChart2,
        roles: ['Admin', 'Manager'],
        keywords: 'analytics export csv',
      },
    ],
  },
  {
    title: 'Platform',
    items: [
      {
        name: 'Businesses',
        path: '/platform',
        icon: Building2,
        roles: ['SuperAdmin'],
        keywords: 'organizations companies tenants',
      },
    ],
  },
];

/** Pinned to the bottom of the sidebar */
export const SETTINGS_ITEM: NavItem = {
  name: 'Settings',
  path: '/settings',
  icon: SettingsIcon,
  roles: ['Admin', 'Manager'],
  keywords: 'profile company team users roles preferences',
};

export const canSee = (item: NavItem, role: UserRole | null) =>
  Boolean(role && item.roles.includes(role));

/** Groups filtered to what this role may open; empty groups are dropped. */
export const getNavGroupsForRole = (role: UserRole | null): NavGroup[] =>
  NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => canSee(i, role)) })).filter(
    (g) => g.items.length > 0
  );

/** Every page this role may open, Settings included. */
export const getNavItemsForRole = (role: UserRole | null): NavItem[] => [
  ...getNavGroupsForRole(role).flatMap((g) => g.items),
  ...(canSee(SETTINGS_ITEM, role) ? [SETTINGS_ITEM] : []),
];

export const isPathActive = (itemPath: string, pathname: string) =>
  pathname === itemPath || pathname.startsWith(`${itemPath}/`);

/** The nav item that owns a URL, e.g. /customers/edit/7 → Customers */
export const findNavItemForPath = (pathname: string): NavItem | undefined =>
  [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM].find((i) =>
    isPathActive(i.path, pathname)
  );
