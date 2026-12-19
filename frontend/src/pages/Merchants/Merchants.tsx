import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Store,
  Plus,
  Key,
  Copy,
  Check,
  Trash2,
  ShieldAlert,
  RefreshCw,
  ShoppingBag,
  Pencil,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  SearchBar,
  Modal,
  FormField,
  Input,
  Select,
  EmptyState,
  SkeletonTable,
  useToast,
} from '../../components/common';
import {
  merchantService,
  type Merchant,
  type MerchantApiKey,
  type CreateMerchantInput,
} from '../../services/merchantService';
import { organizationService } from '../../services/organizationService';
import { customerService } from '../../services/customerService';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';
import { DirectoryTabs } from './DirectoryTabs';
import { MERCHANTS_ALL_KEY } from './merchantKeys';

const LOGO_TINTS = [
  'bg-[rgb(200_240_90/0.14)] text-lime',
  'bg-[rgb(90_180_255/0.16)] text-info-ink',
  'bg-[rgb(167_139_250/0.18)] text-violet-ink',
  'bg-[rgb(255_159_67/0.16)] text-warn-ink',
];

const initials = (name: string) => {
  const letters = name
    .split(/\s+/)
    .filter((w) => /[A-Za-z]/.test(w[0] || ''))
    .map((w) => w[0])
    .join('')
    .slice(0, 2);
  return (letters || name.slice(0, 2)).toUpperCase();
};

const inr = (v: number) => `₹${(v || 0).toLocaleString('en-IN')}`;

/** 12px tinted chip from the design. */
const chip = 'inline-flex items-center px-[10px] py-[3px] rounded-full text-[12px] font-medium whitespace-nowrap';
const CHIP_ACTIVE = 'bg-[rgb(200_240_90/0.12)] text-lime';
const CHIP_NEUTRAL = 'bg-[rgb(139_152_169/0.16)] text-ink-2';
const CHIP_DANGER = 'bg-[rgb(255_107_107/0.15)] text-danger-ink';

const th =
  'px-[16px] py-[12px] bg-panel text-muted font-medium text-[12px] border-b border-line whitespace-nowrap';
const td = 'px-[16px] py-[12px] border-b border-[#18212C] align-middle';

export const Merchants: React.FC = () => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      toast[type](message);
    },
    [toast]
  );
  const { role, user } = useAuth();
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [teams, setTeams] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Summary figures (independent of the search box)
  const { data: allMerchants } = useQuery({
    queryKey: MERCHANTS_ALL_KEY,
    queryFn: () => merchantService.getMerchants(),
  });
  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: customerService.getAllCustomers,
  });

  // Create / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Merchant | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CreateMerchantInput>({
    name: '',
    contactName: '',
    email: '',
    phone: '',
    pickupAddress: '',
    city: 'Chennai',
    pincode: '',
    defaultTeamId: '',
    status: 'Active',
  });

  // API Keys Modal
  const [keyMerchant, setKeyMerchant] = useState<Merchant | null>(null);
  const [apiKeys, setApiKeys] = useState<MerchantApiKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newKeyName, setNewKeyName] = useState('Production Store Key');
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [mList, tList] = await Promise.all([
        merchantService.getMerchants(search ? { search } : undefined),
        organizationService.getTeams().catch(() => []),
      ]);
      setMerchants(mList);
      setTeams((tList || []).map((t: any) => ({ id: t.id, name: t.name })));
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to load merchants', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const reloadAll = async () => {
    queryClient.invalidateQueries({ queryKey: MERCHANTS_ALL_KEY });
    await loadData();
  };

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      name: '',
      contactName: '',
      email: '',
      phone: '',
      pickupAddress: '',
      city: 'Chennai',
      pincode: '',
      defaultTeamId: teams[0]?.id || '',
      status: 'Active',
    });
    setIsFormOpen(true);
  };

  const openEditModal = (m: Merchant) => {
    setEditing(m);
    setForm({
      name: m.name,
      contactName: m.contact_name || '',
      email: m.email || '',
      phone: m.phone,
      pickupAddress: m.pickup_address,
      city: m.city || 'Chennai',
      pincode: m.pincode || '',
      defaultTeamId: m.default_team_id || '',
      status: m.status,
    });
    setIsFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !form.pickupAddress.trim()) {
      showToast('Shop name, phone, and pickup address are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      if (editing) {
        await merchantService.updateMerchant(editing.id, form);
        showToast('Merchant updated successfully', 'success');
      } else {
        await merchantService.createMerchant(form);
        showToast('Merchant created successfully', 'success');
      }
      setIsFormOpen(false);
      await reloadAll();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to save merchant', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: Merchant) => {
    if (!window.confirm(`Delete merchant "${m.name}"? Their API keys will also be removed.`)) {
      return;
    }
    try {
      await merchantService.deleteMerchant(m.id);
      showToast('Merchant deleted', 'success');
      await reloadAll();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to delete merchant', 'error');
    }
  };

  const openKeysModal = async (m: Merchant) => {
    setKeyMerchant(m);
    setGeneratedKey(null);
    setCopiedKey(false);
    setKeysLoading(true);
    try {
      const keys = await merchantService.getApiKeys(m.id);
      setApiKeys(keys);
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to load API keys', 'error');
    } finally {
      setKeysLoading(false);
    }
  };

  const handleGenerateKey = async () => {
    if (!keyMerchant) return;
    try {
      const created = await merchantService.createApiKey(
        keyMerchant.id,
        newKeyName.trim() || 'Default Key'
      );
      setGeneratedKey(created.apiKey || null);
      setCopiedKey(false);
      const keys = await merchantService.getApiKeys(keyMerchant.id);
      setApiKeys(keys);
      showToast('API key generated!', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to generate API key', 'error');
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!keyMerchant) return;
    try {
      await merchantService.revokeApiKey(keyMerchant.id, keyId);
      setApiKeys((prev) =>
        prev.map((k) => (k.id === keyId ? { ...k, status: 'Revoked' } : k))
      );
      showToast('API key revoked', 'info');
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to revoke key', 'error');
    }
  };

  const handleCopyKey = async () => {
    if (!generatedKey) return;
    await navigator.clipboard.writeText(generatedKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  // ── Summary ─────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const list = allMerchants ?? (search ? [] : merchants);
    const total = list.length;
    const active = list.filter((m) => m.status === 'Active').length;
    const webhooks = list.filter((m) => Boolean(m.webhook_url)).length;
    const cities = new Set(
      list.map((m) => (m.city || '').trim().toLowerCase()).filter(Boolean)
    ).size;
    const hubs = new Set(list.map((m) => m.default_team_id).filter(Boolean)).size;
    return { total, active, webhooks, cities, hubs, ready: Boolean(allMerchants) || !loading };
  }, [allMerchants, merchants, search, loading]);

  const customerStats = useMemo(() => {
    if (!customers) return null;
    return {
      count: customers.length,
      spent: customers.reduce((s, c) => s + (c.totalSpent || 0), 0),
      orders: customers.reduce((s, c) => s + (c.totalOrders || 0), 0),
    };
  }, [customers]);

  const summaryCard =
    'card-lift animate-rise p-[18px] bg-surface border border-line rounded-[16px] min-w-0';
  const bigNumber = 'font-head text-[30px] font-semibold text-ink mt-[8px] leading-tight tracking-[-0.02em]';

  return (
    <div className="space-y-[20px] pb-16">
      <PageHeader
        title="Merchants"
        subtitle="Partner shops sending orders into your hubs, and the API keys they use."
        breadcrumbs={[{ label: 'Network' }, { label: 'Merchants' }]}
        actions={
          <>
            <Link
              to={
                user?.organization?.code
                  ? `/demo-shop?store=${encodeURIComponent(user.organization.code)}`
                  : '/demo-shop'
              }
              className="inline-flex items-center gap-2 min-h-[44px] px-[16px] rounded-xl border border-slate-200 bg-surface text-[13px] font-semibold text-ink hover:bg-hover hover:border-line-strong transition-colors outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              Open Demo Shop
            </Link>
            <Button
              variant="primary"
              className="min-h-[44px]"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              Onboard merchant
            </Button>
          </>
        }
      />

      {/* Summary */}
      <section
        aria-label="Summary"
        className="grid gap-[14px] grid-cols-[repeat(auto-fit,minmax(190px,1fr))]"
      >
        <div className={summaryCard} style={{ animationDelay: '50ms' }}>
          <div className="text-[13px] text-muted">Merchants</div>
          <div className={bigNumber}>
            {stats.ready ? stats.active : '—'}
            {stats.ready && (
              <span className="text-[16px] text-muted font-medium"> / {stats.total} active</span>
            )}
          </div>
        </div>

        <div className={summaryCard} style={{ animationDelay: '100ms' }}>
          <div className="text-[13px] text-muted">Webhooks connected</div>
          <div className={bigNumber}>{stats.ready ? stats.webhooks : '—'}</div>
          <div className="h-[4px] rounded-[2px] bg-slate-200 mt-[10px] overflow-hidden">
            {stats.ready && stats.total > 0 && (
              <div
                className="h-full bg-lime animate-grow-x origin-left [animation-delay:300ms]"
                style={{ width: `${(stats.webhooks / stats.total) * 100}%` }}
              />
            )}
          </div>
        </div>

        <div className={summaryCard} style={{ animationDelay: '150ms' }}>
          <div className="text-[13px] text-muted">Cities served</div>
          <div className={bigNumber}>
            {stats.ready ? stats.cities : '—'}
            {stats.ready && (
              <span className="text-[14px] text-muted font-medium">
                {' '}
                · {stats.hubs} {stats.hubs === 1 ? 'hub' : 'hubs'}
              </span>
            )}
          </div>
        </div>

        <div className={summaryCard} style={{ animationDelay: '200ms' }}>
          <div className="text-[13px] text-muted">Customer lifetime spend</div>
          <div className={cn(bigNumber, 'tabular-nums')}>
            {customerStats ? inr(customerStats.spent) : '—'}
          </div>
          {customerStats && (
            <div className="text-[12px] text-muted mt-[4px]">
              {customerStats.orders} orders · {customerStats.count}{' '}
              {customerStats.count === 1 ? 'customer' : 'customers'}
            </div>
          )}
        </div>
      </section>

      {/* Directory */}
      <section
        aria-label="Merchant directory"
        className="p-[16px] sm:p-[20px] bg-surface border border-line rounded-[18px] flex flex-col gap-[16px]"
      >
        <DirectoryTabs
          active="merchants"
          merchantCount={stats.ready ? stats.total : undefined}
          customerCount={customerStats?.count}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search merchant name, phone, city..."
            className="w-full sm:w-80"
          />
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={loadData}
          >
            Refresh
          </Button>
        </div>

        {loading ? (
          <SkeletonTable rows={5} columns={6} />
        ) : merchants.length === 0 ? (
          <EmptyState
            icon={Store}
            title="No merchants yet"
            description="Add an e-commerce shop so they can send orders directly via API."
            action={
              <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
                Add First Merchant
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[1060px] text-left text-[13px] text-ink border-separate border-spacing-0">
              <thead>
                <tr>
                  <th scope="col" className={cn(th, 'text-left')}>Merchant</th>
                  <th scope="col" className={cn(th, 'text-left')}>Contact</th>
                  <th scope="col" className={cn(th, 'text-left')}>Pickup · city</th>
                  <th scope="col" className={cn(th, 'text-left')}>Default hub</th>
                  <th scope="col" className={cn(th, 'text-left')}>Webhook</th>
                  <th scope="col" className={cn(th, 'text-left')}>Status</th>
                  <th scope="col" className={cn(th, 'text-right')}>Actions</th>
                </tr>
              </thead>
              <tbody className="list-stagger [&>tr:last-child>td]:border-b-0">
                {merchants.map((m, i) => {
                  const hubName =
                    teams.find((t) => t.id === m.default_team_id)?.name || 'Default Hub';
                  return (
                    <tr key={m.id} className="transition-colors hover:bg-raised">
                      <td className={td}>
                        <div className="flex items-center gap-[10px] min-w-0">
                          <span
                            className={cn(
                              'w-[34px] h-[34px] rounded-[10px] shrink-0 flex items-center justify-center text-[12px] font-semibold',
                              LOGO_TINTS[i % LOGO_TINTS.length]
                            )}
                            aria-hidden="true"
                          >
                            {initials(m.name)}
                          </span>
                          <span className="flex flex-col gap-[2px] min-w-0">
                            <span className="font-medium text-ink">{m.name}</span>
                            <span className="font-mono text-[11px] text-muted truncate max-w-[200px]" title={m.id}>
                              {m.id}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className={td}>
                        <div className="flex flex-col gap-[2px]">
                          <span>{m.contact_name || '-'}</span>
                          <span className="text-[12px] text-muted">{m.phone}</span>
                        </div>
                      </td>
                      <td className={cn(td, 'max-w-[260px]')}>
                        <div className="flex flex-col gap-[2px] min-w-0">
                          <span className="truncate" title={m.pickup_address}>
                            {m.pickup_address}
                          </span>
                          <span className="text-[12px] text-muted">
                            {m.city}
                            {m.pincode ? ` - ${m.pincode}` : ''}
                          </span>
                        </div>
                      </td>
                      <td className={td}>{hubName}</td>
                      <td className={td}>
                        <span
                          className={cn(
                            'inline-flex items-center gap-[6px] text-[12px]',
                            m.webhook_url ? 'text-lime' : 'text-muted'
                          )}
                          title={m.webhook_url || undefined}
                        >
                          <span className="w-[7px] h-[7px] rounded-full bg-current" aria-hidden="true" />
                          {m.webhook_url ? 'Connected' : 'Not set up'}
                        </span>
                      </td>
                      <td className={td}>
                        <span className={cn(chip, m.status === 'Active' ? CHIP_ACTIVE : CHIP_NEUTRAL)}>
                          {m.status}
                        </span>
                      </td>
                      <td className={cn(td, 'text-right whitespace-nowrap')}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Key className="w-3.5 h-3.5" />}
                            onClick={() => openKeysModal(m)}
                          >
                            API Keys
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Pencil className="w-3.5 h-3.5" />}
                            onClick={() => openEditModal(m)}
                          >
                            Edit
                          </Button>
                          {role === 'Admin' && (
                            <button
                              type="button"
                              aria-label={`Delete ${m.name}`}
                              title="Delete merchant"
                              className="inline-flex items-center justify-center h-[36px] w-[36px] rounded-xl text-danger-ink hover:bg-[rgb(255_107_107/0.12)] transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                              onClick={() => handleDelete(m)}
                            >
                              <Trash2 className="w-[15px] h-[15px]" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create / Edit Merchant Modal */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Merchant'}
        description="Configure the e-commerce shop details and default sorting hub."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Shop / Merchant Name" required>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. FreshKart Store"
                required
              />
            </FormField>
            <FormField label="Phone Number" required>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98400 12345"
                required
              />
            </FormField>
            <FormField label="Contact Person">
              <Input
                value={form.contactName || ''}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                placeholder="Store Manager"
              />
            </FormField>
            <FormField label="Email">
              <Input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ops@freshkart.in"
              />
            </FormField>
          </div>

          <FormField label="Pickup Address" required>
            <Input
              value={form.pickupAddress}
              onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })}
              placeholder="Warehouse / Shop address for first-mile pickup"
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="City">
              <Input
                value={form.city || ''}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Chennai"
              />
            </FormField>
            <FormField label="Pincode">
              <Input
                value={form.pincode || ''}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                placeholder="600032"
              />
            </FormField>
            <FormField label="Default Hub (Team)">
              <Select
                value={form.defaultTeamId || ''}
                onChange={(e) => setForm({ ...form, defaultTeamId: e.target.value })}
                options={[
                  { value: '', label: 'Organization Default Hub' },
                  ...teams.map((t) => ({ value: t.id, label: t.name })),
                ]}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              {editing ? 'Save Changes' : 'Create Merchant'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* API Keys Modal */}
      <Modal
        isOpen={Boolean(keyMerchant)}
        onClose={() => setKeyMerchant(null)}
        title={`API Keys — ${keyMerchant?.name || ''}`}
        description="Generate API keys for POST /api/integrations/orders"
        size="lg"
      >
        <div className="space-y-5">
          {/* Generate new key bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key label (e.g. Shopify Prod)"
              className="flex-1"
            />
            <Button variant="primary" leftIcon={<Key className="w-4 h-4" />} onClick={handleGenerateKey}>
              Generate Key
            </Button>
          </div>

          {/* Newly generated raw key (shown once) */}
          {generatedKey && (
            <div className="animate-rise p-4 rounded-xl bg-[rgb(255_159_67/0.10)] border border-[rgb(255_159_67/0.28)] space-y-2">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-warn-ink">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                Copy this API key now — it will not be shown again!
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[12px] text-ink bg-panel px-3 py-2 rounded-lg border border-line font-mono break-all">
                  {generatedKey}
                </code>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={copiedKey ? <Check className="w-3.5 h-3.5 text-lime" /> : <Copy className="w-3.5 h-3.5" />}
                  onClick={handleCopyKey}
                >
                  {copiedKey ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <div className="text-[11px] text-warn-ink font-mono pt-1 break-all">
                Test command: <code>node backend/scripts/test-merchant-order.js {generatedKey}</code>
              </div>
            </div>
          )}

          {/* Existing keys list */}
          <div className="border border-line rounded-xl overflow-hidden">
            {keysLoading ? (
              <div className="p-6 text-center text-[13px] text-muted">Loading keys...</div>
            ) : apiKeys.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-muted">
                No API keys yet. Generate one above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] text-ink">
                  <thead className="bg-panel border-b border-line text-[12px] text-muted">
                    <tr>
                      <th scope="col" className="py-[10px] px-[12px] font-medium">Name</th>
                      <th scope="col" className="py-[10px] px-[12px] font-medium">Key</th>
                      <th scope="col" className="py-[10px] px-[12px] font-medium">Status</th>
                      <th scope="col" className="py-[10px] px-[12px] font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="list-stagger divide-y divide-[#18212C]">
                    {apiKeys.map((k) => {
                      const revoked = k.status !== 'Active';
                      return (
                        <tr key={k.id} className="transition-colors hover:bg-raised">
                          <td className="py-[10px] px-[12px] font-medium">{k.name}</td>
                          <td className="py-[10px] px-[12px]">
                            <span
                              className={cn(
                                'font-mono text-[12px]',
                                revoked ? 'text-danger-ink line-through' : 'text-ink'
                              )}
                            >
                              {k.key_prefix}••••
                            </span>
                            <span className="block text-[11px] text-muted">
                              {k.last_used_at
                                ? `used ${new Date(k.last_used_at).toLocaleString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: false,
                                  })}`
                                : 'never used'}
                            </span>
                          </td>
                          <td className="py-[10px] px-[12px]">
                            <span className={cn(chip, revoked ? CHIP_DANGER : CHIP_ACTIVE)}>
                              {revoked ? 'Revoked' : 'Active'}
                            </span>
                          </td>
                          <td className="py-[10px] px-[12px] text-right">
                            {k.status === 'Active' && (
                              <button
                                type="button"
                                className="min-h-[30px] px-[10px] rounded-lg text-[12px] font-semibold text-danger-ink hover:bg-[rgb(255_107_107/0.12)] transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
                                onClick={() => handleRevokeKey(k.id)}
                              >
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Merchants;
