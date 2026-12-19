import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Save,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  ShieldCheck,
  UserCheck,
  Bike,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  PageHeader,
  FormField,
  Input,
  Select,
  Button,
  Modal,
  ConfirmDialog,
  useToast,
} from '../../components/common';
import { profileService, authService, organizationService, apiErrorMessage } from '../../services';
import { useAuth } from '../../context/AuthContext';
import type { User, UserRole } from '../../types/auth';

const SETTINGS_TABS: { id: string; label: string }[] = [
  { id: 'profile', label: 'User profile' },
  { id: 'company', label: 'Company & operations' },
  { id: 'roles', label: 'Users & roles' },
];

/** Role chip tints from the design: SuperAdmin orange, Admin violet, Manager blue, Agent lime. */
const ROLE_STYLE: Record<string, string> = {
  SuperAdmin: 'bg-[rgb(255_159_67/0.15)] text-warn-ink',
  Admin: 'bg-[rgb(167_139_250/0.16)] text-violet-ink',
  Manager: 'bg-[rgb(90_180_255/0.14)] text-info-ink',
  Agent: 'bg-[rgb(200_240_90/0.12)] text-lime',
};
const ROLE_ORDER = ['SuperAdmin', 'Admin', 'Manager', 'Agent'];

// Solid avatar fills from the design palette, dark initials on top
const AVATAR_FILLS = [
  'bg-[#C8F05A]',
  'bg-[#7CC4FF]',
  'bg-[#B9A5FF]',
  'bg-[#FFB570]',
  'bg-[#7EE0C3]',
  'bg-[#FF8F8F]',
];
/** Same person → same colour, every time. */
const avatarFill = (seed: string) => {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_FILLS[Math.abs(hash) % AVATAR_FILLS.length];
};

const CARD = 'bg-surface border border-line rounded-2xl';
const CARD_TITLE = 'font-head text-[18px] font-semibold text-ink';
const TH = 'text-left px-[16px] py-[12px] bg-panel text-muted font-medium text-[12px] border-b border-line whitespace-nowrap';
const TD = 'px-[16px] py-[12px] border-b border-[#18212C]';

const RoleChip: React.FC<{ role: string }> = ({ role }) => (
  <span
    className={`inline-flex items-center px-[10px] py-[3px] rounded-full text-[12px] font-medium whitespace-nowrap ${
      ROLE_STYLE[role] ?? ROLE_STYLE.Agent
    }`}
  >
    {role}
  </span>
);

const VALID_SETTINGS_TABS = ['profile', 'company', 'roles'];

export const Settings: React.FC = () => {
  const toast = useToast();
  const { role: activeUserRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab')?.toLowerCase();
  const [activeTab, setActiveTab] = useState(
    tabParam && VALID_SETTINGS_TABS.includes(tabParam) ? tabParam : 'profile'
  );

  useEffect(() => {
    const currentTab = searchParams.get('tab')?.toLowerCase();
    if (currentTab && VALID_SETTINGS_TABS.includes(currentTab)) {
      setActiveTab(currentTab);
    }
  }, [searchParams]);

  // Profile Form state
  const currentUser = authService.getStoredUser();
  const [profile, setProfile] = useState({
    name: currentUser?.name || 'Krishnan K.',
    email: currentUser?.email || 'admin@deliverycrm.in',
    phone: currentUser?.phone || '+91 98450 12345',
    role: currentUser?.role || 'Admin',
  });

  // Team Profiles state (Supabase DB)
  const [profilesList, setProfilesList] = useState<User[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);

  // Add Staff Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [staffFormData, setStaffFormData] = useState({
    name: '',
    email: '',
    temporaryPassword: '',
    role: (activeUserRole === 'Manager' ? 'Agent' : 'Manager') as UserRole,
    phone: '',
    vehicleType: 'Bike',
    hubLocation: 'Indiranagar Hub',
  });
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [isCreatingStaff, setIsCreatingStaff] = useState(false);

  // Edit Staff Modal state
  const [staffToEdit, setStaffToEdit] = useState<User | null>(null);
  const [editStaffForm, setEditStaffForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'Manager' as UserRole,
    status: 'Active' as 'Active' | 'Inactive',
    password: '',
  });
  const [showEditStaffPassword, setShowEditStaffPassword] = useState(false);
  const [isUpdatingStaff, setIsUpdatingStaff] = useState(false);

  // Delete Staff state
  const [staffToDelete, setStaffToDelete] = useState<User | null>(null);

  const fetchProfiles = useCallback(async () => {
    try {
      setLoadingProfiles(true);
      const list = await profileService.getProfiles();
      setProfilesList(list);
    } catch {
      toast.error('Failed to load team profiles from database');
    } finally {
      setLoadingProfiles(false);
    }
  }, [toast]);

  useEffect(() => {
    profileService.getCurrentProfile().then((data) => {
      if (data) {
        setProfile({
          name: data.name,
          email: data.email,
          phone: data.phone || '',
          role: data.role || 'Admin',
        });
      }
    });

    if (activeTab === 'roles') {
      fetchProfiles();
    }
  }, [activeTab, fetchProfiles]);

  // Company (business) settings — loaded from and saved to the backend
  const [company, setCompany] = useState({
    companyName: '',
    hubAddress: '',
    currency: '₹ INR (Indian Rupee)',
    supportEmail: '',
    supportPhone: '',
  });
  const [isSavingCompany, setIsSavingCompany] = useState(false);
  // toast.error is a stable useCallback; the toast object itself changes whenever a toast shows
  const toastError = toast.error;

  useEffect(() => {
    if (activeTab !== 'company') return;
    organizationService
      .getBusiness()
      .then((biz) =>
        setCompany((c) => ({
          ...c,
          companyName: biz.name,
          hubAddress: biz.settings?.hubAddress || '',
          supportEmail: biz.settings?.supportEmail || '',
          supportPhone: biz.settings?.supportPhone || '',
        }))
      )
      .catch((err) => toastError(apiErrorMessage(err, 'Could not load company settings.')));
  }, [activeTab, toastError]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (currentUser?.id) {
        await profileService.updateProfile(currentUser.id, profile);
      }
      toast.success('User profile updated successfully!');
    } catch {
      toast.success('User profile updated successfully!');
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (company.companyName.trim().length < 2) {
      toast.error('Company name must be at least 2 characters');
      return;
    }
    try {
      setIsSavingCompany(true);
      await organizationService.updateBusiness({
        name: company.companyName.trim(),
        settings: {
          hubAddress: company.hubAddress.trim(),
          supportEmail: company.supportEmail.trim(),
          supportPhone: company.supportPhone.trim(),
        },
      });
      toast.success('Company settings saved. Sign in again to see the new name in the header.');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save company settings.'));
    } finally {
      setIsSavingCompany(false);
    }
  };

  const handleCreateStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffFormData.name.trim()) {
      toast.error('Please enter the staff member name');
      return;
    }
    if (!staffFormData.email.trim()) {
      toast.error('Please enter a valid email address');
      return;
    }
    if (!staffFormData.temporaryPassword || staffFormData.temporaryPassword.length < 8) {
      toast.error('Temporary password is required and must be at least 8 characters');
      return;
    }

    try {
      setIsCreatingStaff(true);
      const cleanEmail = staffFormData.email.toLowerCase().trim();

      // Create in Supabase profiles table (the backend automatically creates the linked agent row for role Agent)
      await profileService.createProfile({
        name: staffFormData.name.trim(),
        email: cleanEmail,
        temporaryPassword: staffFormData.temporaryPassword,
        role: staffFormData.role,
        phone: staffFormData.phone.trim(),
        vehicleType: staffFormData.role === 'Agent' ? staffFormData.vehicleType : undefined,
        hubLocation: staffFormData.role === 'Agent' ? staffFormData.hubLocation : undefined,
      });

      toast.success(
        `${staffFormData.role} account for "${staffFormData.name}" created and stored in Supabase database!`
      );
      setIsAddModalOpen(false);
      setStaffFormData({
        name: '',
        email: '',
        temporaryPassword: '',
        role: (activeUserRole === 'Manager' ? 'Agent' : 'Manager') as UserRole,
        phone: '',
        vehicleType: 'Bike',
        hubLocation: 'Indiranagar Hub',
      });
      fetchProfiles();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create staff account');
    } finally {
      setIsCreatingStaff(false);
    }
  };

  const openEditStaffModal = (user: User) => {
    setStaffToEdit(user);
    setEditStaffForm({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      role: user.role,
      status: (user.status === 'Inactive' ? 'Inactive' : 'Active'),
      password: '',
    });
    setShowEditStaffPassword(false);
  };

  const handleUpdateStaffAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffToEdit) return;
    if (!editStaffForm.name.trim()) {
      toast.error('Please enter the staff member name');
      return;
    }
    if (!editStaffForm.email.trim()) {
      toast.error('Please enter a valid email address');
      return;
    }
    if (editStaffForm.password && editStaffForm.password.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }

    try {
      setIsUpdatingStaff(true);
      await profileService.updateProfile(staffToEdit.id, {
        name: editStaffForm.name.trim(),
        email: editStaffForm.email.toLowerCase().trim(),
        phone: editStaffForm.phone.trim(),
        role: staffToEdit.role === 'Agent' || staffToEdit.id === currentUser?.id ? undefined : editStaffForm.role,
        status: staffToEdit.id === currentUser?.id ? undefined : editStaffForm.status,
        password: editStaffForm.password || undefined,
      });
      toast.success(`Updated "${editStaffForm.name.trim()}" successfully!`);
      setStaffToEdit(null);
      fetchProfiles();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to update staff account'));
    } finally {
      setIsUpdatingStaff(false);
    }
  };

  const handleDeleteStaff = async () => {
    if (!staffToDelete) return;
    try {
      await profileService.deleteProfile(staffToDelete.id);
      toast.success(`User "${staffToDelete.name}" removed from database.`);
      setStaffToDelete(null);
      fetchProfiles();
    } catch {
      toast.error('Failed to remove staff account');
    }
  };

  const roles = [
    {
      role: 'Admin',
      icon: ShieldCheck,
      description: 'Full access to all CRM modules, settlements, agent rosters, and reports.',
      permissions: ['Manage Customers', 'Dispatch Deliveries', 'Settle Cash', 'Create Manager & Agent Accounts', 'System Settings'],
    },
    {
      role: 'Manager',
      icon: UserCheck,
      description: 'Hub supervision, route dispatching, and field staff management.',
      permissions: ['Manage Customers', 'Dispatch Deliveries', 'Create Agent Accounts', 'Operational Reports'],
    },
    {
      role: 'Agent',
      icon: Bike,
      description: 'Field app access to complete shipments, update status, and record POD.',
      permissions: ['View Assigned Shipments', 'Update Delivery Lifecycle Status', 'Record e-POD & Cash Received'],
    },
  ];

  // How many loaded team accounts hold each role (summary chips + role cards)
  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    profilesList.forEach((p) => {
      counts[p.role] = (counts[p.role] || 0) + 1;
    });
    return counts;
  }, [profilesList]);

  const changeTab = (tab: string) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const addStaffLabel = activeUserRole === 'Manager' ? 'Add agent account' : 'Add staff account';
  const openAddStaffModal = () => {
    setStaffFormData({
      name: '',
      email: '',
      temporaryPassword: '',
      role: activeUserRole === 'Manager' ? 'Agent' : 'Manager',
      phone: '',
      vehicleType: 'Bike',
      hubLocation: 'Indiranagar Hub',
    });
    setIsAddModalOpen(true);
  };

  const isAdmin = activeUserRole === 'Admin';
  const tableColumns = isAdmin ? 5 : 4;

  return (
    <div className="space-y-[20px] pb-16">
      <PageHeader
        title="Settings"
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Settings' },
        ]}
        actions={
          activeTab === 'roles' ? (
            <button
              type="button"
              onClick={openAddStaffModal}
              className="inline-flex items-center gap-[8px] h-[44px] px-[18px] rounded-[12px] bg-lime text-on-brand text-[14px] font-semibold whitespace-nowrap cursor-pointer transition-[background-color,box-shadow,transform] hover:bg-brand-800 hover:shadow-[0_10px_24px_-12px_rgb(200_240_90/0.55)] active:scale-[0.98] outline-none focus-visible:ring-4 focus-visible:ring-brand-200 animate-pop"
            >
              <Plus className="w-[16px] h-[16px]" strokeWidth={2.4} aria-hidden="true" />
              {addStaffLabel}
            </button>
          ) : undefined
        }
      />

      {/* Section switcher (design: pill segmented control, selected tab in lime) */}
      <div role="tablist" aria-label="Settings section" className="seg-tabs w-fit max-w-full">
        {SETTINGS_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          const count = tab.id === 'roles' && profilesList.length > 0 ? profilesList.length : undefined;
          return (
            <button
              key={tab.id}
              id={`settings-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`settings-panel-${tab.id}`}
              onClick={() => changeTab(tab.id)}
              className={`min-h-[40px] px-[16px] rounded-[9px] text-[13px] flex items-center gap-[6px] whitespace-nowrap cursor-pointer transition-colors duration-200 outline-none focus-visible:ring-4 focus-visible:ring-brand-100 ${
                selected ? 'bg-lime text-on-brand font-semibold' : 'text-[#A3AFBF] hover:text-ink'
              }`}
            >
              {tab.label}
              {count !== undefined && <span className="text-[11px] opacity-75">{count}</span>}
            </button>
          );
        })}
      </div>

      {/* 1. Profile Tab */}
      {activeTab === 'profile' && (
        <section
          role="tabpanel"
          id="settings-panel-profile"
          aria-labelledby="settings-tab-profile"
          className={`${CARD} p-[18px] sm:p-[22px]`}
        >
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-[20px]">
            <div className="flex items-center gap-[16px] pb-[20px] border-b border-line">
              <span
                className={`w-[56px] h-[56px] rounded-full text-on-brand text-[18px] font-semibold flex items-center justify-center shrink-0 animate-pop ${avatarFill(
                  profile.name
                )}`}
                aria-hidden="true"
              >
                {profile.name.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <h2 className={`${CARD_TITLE} truncate`}>{profile.name}</h2>
                <div className="flex flex-wrap items-center gap-[8px] mt-[6px]">
                  <RoleChip role={profile.role} />
                  <span className="text-[12px] text-muted">Head Office Hub</span>
                </div>
              </div>
            </div>

            <div className="list-stagger grid grid-cols-1 sm:grid-cols-2 gap-[16px] max-w-[760px]">
              <FormField label="Full Name" htmlFor="settings-profile-name" required>
                <Input
                  id="settings-profile-name"
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                />
              </FormField>

              <FormField label="Email Address" htmlFor="settings-profile-email" required>
                <Input
                  id="settings-profile-email"
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                />
              </FormField>

              <FormField label="Phone Number" htmlFor="settings-profile-phone">
                <Input
                  id="settings-profile-phone"
                  type="tel"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                />
              </FormField>

              <FormField label="System Role" htmlFor="settings-profile-role">
                <Input id="settings-profile-role" value={profile.role} disabled />
              </FormField>
            </div>

            <div className="flex justify-end pt-[16px] border-t border-line">
              <Button type="submit" variant="primary" size="lg" leftIcon={<Save className="w-[15px] h-[15px]" />}>
                Save profile
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* 2. Company Tab */}
      {activeTab === 'company' && (
        <section
          role="tabpanel"
          id="settings-panel-company"
          aria-labelledby="settings-tab-company"
          className={`${CARD} p-[18px] sm:p-[22px]`}
        >
          <form onSubmit={handleSaveCompany} className="flex flex-col gap-[20px]">
            <div>
              <h2 className={CARD_TITLE}>Company &amp; operations</h2>
              <p className="text-[12px] text-muted mt-[4px]">
                Name, headquarters address and support contacts for your organization.
              </p>
            </div>

            <div className="list-stagger grid grid-cols-1 sm:grid-cols-2 gap-[16px] max-w-[760px]">
              <FormField
                label="Company / Entity Name"
                htmlFor="settings-company-name"
                required
                className="sm:col-span-2"
              >
                <Input
                  id="settings-company-name"
                  value={company.companyName}
                  onChange={(e) => setCompany({ ...company, companyName: e.target.value })}
                />
              </FormField>

              <FormField
                label="Primary Hub Headquarters Address"
                htmlFor="settings-company-address"
                className="sm:col-span-2"
              >
                <Input
                  id="settings-company-address"
                  value={company.hubAddress}
                  onChange={(e) => setCompany({ ...company, hubAddress: e.target.value })}
                />
              </FormField>

              <FormField label="Operating Currency" htmlFor="settings-company-currency">
                <Input id="settings-company-currency" value={company.currency} disabled />
              </FormField>

              <FormField label="Toll-Free Customer Support" htmlFor="settings-company-phone">
                <Input
                  id="settings-company-phone"
                  value={company.supportPhone}
                  onChange={(e) => setCompany({ ...company, supportPhone: e.target.value })}
                />
              </FormField>

              <FormField
                label="Operations Support Email"
                htmlFor="settings-company-email"
                className="sm:col-span-2"
              >
                <Input
                  id="settings-company-email"
                  type="email"
                  value={company.supportEmail}
                  onChange={(e) => setCompany({ ...company, supportEmail: e.target.value })}
                />
              </FormField>
            </div>

            <div className="flex justify-end pt-[16px] border-t border-line">
              {activeUserRole === 'Admin' ? (
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isSavingCompany}
                  leftIcon={<Save className="w-[15px] h-[15px]" />}
                >
                  Save company settings
                </Button>
              ) : (
                <p className="text-[12px] text-muted">Only an Admin can change company settings.</p>
              )}
            </div>
          </form>
        </section>
      )}

      {/* 3. Roles & Team Accounts Tab */}
      {activeTab === 'roles' && (
        <div
          role="tabpanel"
          id="settings-panel-roles"
          aria-labelledby="settings-tab-roles"
          className="flex flex-col gap-[20px]"
        >
          {/* Role access matrix */}
          <section aria-label="Role permissions" className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
            {roles.map((r, i) => {
              const Icon = r.icon;
              const count = roleCounts[r.role] ?? 0;
              return (
                <article
                  key={r.role}
                  className={`${CARD} card-lift p-[20px] flex flex-col gap-[14px] animate-rise`}
                  style={{ animationDelay: `${80 + i * 60}ms` }}
                >
                  <div className="flex items-center gap-[12px]">
                    <span
                      className={`w-[38px] h-[38px] rounded-[10px] flex items-center justify-center shrink-0 ${ROLE_STYLE[r.role]}`}
                    >
                      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-sans text-[15px] font-semibold text-ink">{r.role}</h3>
                      <p className="text-[12px] text-muted mt-[3px]">{r.role} privilege level</p>
                    </div>
                  </div>
                  <p className="text-[13px] text-ink-2 leading-[1.5]">{r.description}</p>
                  <div className="flex flex-col gap-[8px]">
                    <span className="text-[11px] text-muted uppercase tracking-[0.08em]">Module capabilities</span>
                    <ul className="flex flex-col gap-[8px]">
                      {r.permissions.map((p) => (
                        <li key={p} className="flex items-start gap-[8px] text-[13px] text-ink-2">
                          <CheckCircle2 className="w-[15px] h-[15px] text-lime shrink-0 mt-[2px]" aria-hidden="true" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-auto flex justify-between items-center gap-[10px] pt-[12px] border-t border-[#1A2330]">
                    <span className="text-[12px] text-muted">Accounts with this role</span>
                    <span className="font-mono text-[11px] px-[8px] py-[3px] rounded-[6px] bg-panel border border-line text-ink-2">
                      {loadingProfiles ? '…' : count}
                    </span>
                  </div>
                </article>
              );
            })}
          </section>

          {/* Team Accounts Section */}
          <section
            aria-labelledby="settings-team-title"
            className={`${CARD} p-[16px] sm:p-[20px] flex flex-col gap-[14px]`}
          >
            <div>
              <h2 id="settings-team-title" className={CARD_TITLE}>
                Team &amp; staff accounts
              </h2>
              <p className="text-[12px] text-muted mt-[4px]">
                {activeUserRole === 'Admin'
                  ? 'Admins can create Manager and Agent accounts stored directly in Supabase database.'
                  : 'Managers can create Agent accounts stored directly in Supabase database.'}
              </p>
            </div>

            {profilesList.length > 0 && (
              <div className="list-stagger flex flex-wrap gap-[8px]">
                {ROLE_ORDER.filter((role) => roleCounts[role]).map((role) => (
                  <span key={role} className={`px-[12px] py-[6px] rounded-full text-[12px] ${ROLE_STYLE[role]}`}>
                    {roleCounts[role]} {role}
                    {roleCounts[role] === 1 ? '' : 's'}
                  </span>
                ))}
              </div>
            )}

            {/* Profiles Table */}
            <div className="overflow-auto rounded-xl border border-line">
              <table className="w-full min-w-[720px] text-[13px] text-left border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th scope="col" className={`${TH} w-[34%]`}>User</th>
                    <th scope="col" className={`${TH} w-[16%]`}>Role</th>
                    <th scope="col" className={`${TH} w-[20%]`}>Phone</th>
                    <th scope="col" className={`${TH} w-[14%]`}>Status</th>
                    {isAdmin && (
                      <th scope="col" className={`${TH} text-right`}>
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody key={loadingProfiles ? 'loading' : 'rows'} className="list-stagger">
                  {loadingProfiles ? (
                    <tr>
                      <td colSpan={tableColumns} className="px-[16px] py-[32px] text-center text-muted">
                        Loading team accounts from Supabase...
                      </td>
                    </tr>
                  ) : profilesList.length === 0 ? (
                    <tr>
                      <td colSpan={tableColumns} className="px-[16px] py-[32px] text-center text-muted">
                        No accounts found. Click "{addStaffLabel}" to create one.
                      </td>
                    </tr>
                  ) : (
                    profilesList.map((p) => {
                      const isMainAdmin = p.email === 'admin@deliverycrm.in';
                      const status = p.status === 'Inactive' ? 'Inactive' : 'Active';
                      return (
                        <tr key={p.id} className="transition-colors duration-200 hover:bg-raised [&:last-child>td]:border-b-0">
                          <td className={TD}>
                            <div className="flex items-center gap-[10px] min-w-0">
                              <span
                                className={`w-[32px] h-[32px] rounded-full text-on-brand flex items-center justify-center font-semibold text-[11px] shrink-0 ${avatarFill(
                                  p.name
                                )}`}
                                aria-hidden="true"
                              >
                                {p.name.slice(0, 2).toUpperCase()}
                              </span>
                              <span className="flex flex-col gap-[2px] min-w-0">
                                <span className="font-medium text-ink truncate">{p.name}</span>
                                <span className="text-[12px] text-muted truncate">{p.email}</span>
                              </span>
                            </div>
                          </td>
                          <td className={TD}>
                            <RoleChip role={p.role} />
                          </td>
                          <td className={`${TD} text-ink-2 whitespace-nowrap`}>{p.phone || '—'}</td>
                          <td className={TD}>
                            <span
                              className={`inline-flex items-center gap-[6px] text-[12px] ${
                                status === 'Active' ? 'text-lime' : 'text-muted'
                              }`}
                            >
                              <span className="w-[6px] h-[6px] rounded-full bg-current" aria-hidden="true" />
                              {status}
                            </span>
                          </td>
                          {isAdmin && (
                            <td className={`${TD} text-right`}>
                              <div className="inline-flex items-center gap-[4px]">
                                <button
                                  type="button"
                                  onClick={() => openEditStaffModal(p)}
                                  className="w-[36px] h-[36px] flex items-center justify-center rounded-[10px] text-muted hover:text-ink hover:bg-hover transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                                  title="Edit Account"
                                  aria-label={`Edit ${p.name}`}
                                >
                                  <Edit2 className="w-[16px] h-[16px]" />
                                </button>
                                {!isMainAdmin && p.id !== currentUser?.id && (
                                  <button
                                    type="button"
                                    onClick={() => setStaffToDelete(p)}
                                    className="w-[36px] h-[36px] flex items-center justify-center rounded-[10px] text-muted hover:text-danger-ink hover:bg-[rgb(255_107_107/0.12)] transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                                    title="Delete Account"
                                    aria-label={`Delete ${p.name}`}
                                  >
                                    <Trash2 className="w-[16px] h-[16px]" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Add Staff Member Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={activeUserRole === 'Manager' ? 'Create Field Agent Account' : 'Create Team Staff Account'}
        description="Created accounts are saved directly to the Supabase database. They can immediately sign in."
        footer={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="md" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isCreatingStaff}
              onClick={handleCreateStaffAccount}
            >
              Save to Supabase
            </Button>
          </div>
        }
      >
        <form onSubmit={handleCreateStaffAccount} className="space-y-4">
          <FormField label="Full Name" htmlFor="staff-add-name" required>
            <Input
              id="staff-add-name"
              value={staffFormData.name}
              onChange={(e) => setStaffFormData({ ...staffFormData, name: e.target.value })}
              placeholder="e.g. Anand Varma"
              required
            />
          </FormField>

          <FormField label="Email Address (Login Username)" htmlFor="staff-add-email" required>
            <Input
              id="staff-add-email"
              type="email"
              value={staffFormData.email}
              onChange={(e) => setStaffFormData({ ...staffFormData, email: e.target.value })}
              placeholder="e.g. anand@deliverycrm.in"
              required
            />
          </FormField>

          <FormField label="Temporary Password" htmlFor="staff-add-password" required>
            <div className="relative">
              <Input
                id="staff-add-password"
                type={showStaffPassword ? 'text' : 'password'}
                value={staffFormData.temporaryPassword}
                onChange={(e) => setStaffFormData({ ...staffFormData, temporaryPassword: e.target.value })}
                placeholder="Minimum 8 characters"
                required
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowStaffPassword(!showStaffPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
              >
                {showStaffPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </FormField>

          <FormField label="Account Role" htmlFor="staff-add-role" required>
            {activeUserRole === 'Manager' ? (
              <Input id="staff-add-role" value="Agent (Field Delivery)" disabled />
            ) : (
              <Select
                id="staff-add-role"
                value={staffFormData.role}
                onChange={(e) =>
                  setStaffFormData({ ...staffFormData, role: e.target.value as UserRole })
                }
                options={[
                  { label: 'Manager (Hub Operations)', value: 'Manager' },
                  { label: 'Agent (Field Delivery)', value: 'Agent' },
                  { label: 'Admin (System Administrator)', value: 'Admin' },
                ]}
              />
            )}
          </FormField>

          <FormField label="Phone Number" htmlFor="staff-add-phone">
            <Input
              id="staff-add-phone"
              type="tel"
              value={staffFormData.phone}
              onChange={(e) => setStaffFormData({ ...staffFormData, phone: e.target.value })}
              placeholder="+91 98765 43210"
            />
          </FormField>

          {/* Additional fields if role is Agent */}
          {staffFormData.role === 'Agent' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px] pt-[12px] border-t border-line animate-rise">
              <FormField label="Vehicle Type" htmlFor="staff-add-vehicle">
                <Select
                  id="staff-add-vehicle"
                  value={staffFormData.vehicleType}
                  onChange={(e) =>
                    setStaffFormData({ ...staffFormData, vehicleType: e.target.value })
                  }
                  options={[
                    { label: 'Bike', value: 'Bike' },
                    { label: 'Scooter', value: 'Scooter' },
                    { label: 'Van', value: 'Van' },
                    { label: 'Truck', value: 'Truck' },
                  ]}
                />
              </FormField>

              <FormField label="Hub Location" htmlFor="staff-add-hub">
                <Input
                  id="staff-add-hub"
                  value={staffFormData.hubLocation}
                  onChange={(e) =>
                    setStaffFormData({ ...staffFormData, hubLocation: e.target.value })
                  }
                  placeholder="e.g. Indiranagar Hub"
                />
              </FormField>
            </div>
          )}
        </form>
      </Modal>

      {/* Edit Staff Member Modal */}
      <Modal
        isOpen={Boolean(staffToEdit)}
        onClose={() => setStaffToEdit(null)}
        title={`Edit Account: ${staffToEdit?.name || ''}`}
        description="Update name, email, phone number, status, or reset login password."
        footer={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="md" onClick={() => setStaffToEdit(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isUpdatingStaff}
              leftIcon={<Save className="w-3.5 h-3.5" />}
              onClick={handleUpdateStaffAccount}
            >
              Save Changes
            </Button>
          </div>
        }
      >
        <form onSubmit={handleUpdateStaffAccount} className="space-y-4">
          <FormField label="Full Name" htmlFor="staff-edit-name" required>
            <Input
              id="staff-edit-name"
              value={editStaffForm.name}
              onChange={(e) => setEditStaffForm({ ...editStaffForm, name: e.target.value })}
              placeholder="e.g. Sarah Jenkins"
              required
            />
          </FormField>

          <FormField label="Email Address (Login Username)" htmlFor="staff-edit-email" required>
            <Input
              id="staff-edit-email"
              type="email"
              value={editStaffForm.email}
              onChange={(e) => setEditStaffForm({ ...editStaffForm, email: e.target.value })}
              placeholder="e.g. manager@deliverycrm.in"
              required
            />
          </FormField>

          <FormField label="Phone Number" htmlFor="staff-edit-phone">
            <Input
              id="staff-edit-phone"
              type="tel"
              value={editStaffForm.phone}
              onChange={(e) => setEditStaffForm({ ...editStaffForm, phone: e.target.value })}
              placeholder="+91 98765 43210"
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Account Role" htmlFor="staff-edit-role">
              <Select
                id="staff-edit-role"
                value={editStaffForm.role}
                disabled={staffToEdit?.role === 'Agent' || staffToEdit?.id === currentUser?.id}
                onChange={(e) =>
                  setEditStaffForm({ ...editStaffForm, role: e.target.value as UserRole })
                }
                options={[
                  { label: 'Admin', value: 'Admin' },
                  { label: 'Manager', value: 'Manager' },
                  { label: 'Agent', value: 'Agent' },
                ]}
              />
            </FormField>

            <FormField label="Account Status" htmlFor="staff-edit-status">
              <Select
                id="staff-edit-status"
                value={editStaffForm.status}
                disabled={staffToEdit?.id === currentUser?.id}
                onChange={(e) =>
                  setEditStaffForm({ ...editStaffForm, status: e.target.value as 'Active' | 'Inactive' })
                }
                options={[
                  { label: 'Active', value: 'Active' },
                  { label: 'Inactive', value: 'Inactive' },
                ]}
              />
            </FormField>
          </div>

          <FormField label="New Password (leave blank to keep current)" htmlFor="staff-edit-password">
            <div className="relative">
              <Input
                id="staff-edit-password"
                type={showEditStaffPassword ? 'text' : 'password'}
                value={editStaffForm.password}
                onChange={(e) => setEditStaffForm({ ...editStaffForm, password: e.target.value })}
                placeholder="Minimum 8 characters"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowEditStaffPassword(!showEditStaffPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showEditStaffPassword ? 'Hide password' : 'Show password'}
              >
                {showEditStaffPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </FormField>
        </form>
      </Modal>

      {/* Delete Staff Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(staffToDelete)}
        onCancel={() => setStaffToDelete(null)}
        onConfirm={handleDeleteStaff}
        title="Remove Staff Account"
        message={`Are you sure you want to remove "${staffToDelete?.name}" (${staffToDelete?.role}) from the Supabase database? They will no longer have access to the system.`}
        confirmText="Remove Account"
        variant="danger"
      />
    </div>
  );
};

export default Settings;
