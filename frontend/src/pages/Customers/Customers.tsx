import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Eye, Edit2, Trash2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  PageHeader,
  DataTable,
  SearchBar,
  FilterBar,
  Button,
  ConfirmDialog,
  useToast,
  type Column,
} from '../../components/common';
import { customerService } from '../../services/customerService';
import { merchantService } from '../../services/merchantService';
import type { Customer } from '../../types/customer';
import { DirectoryTabs } from '../Merchants/DirectoryTabs';
import { MERCHANTS_ALL_KEY } from '../Merchants/merchantKeys';
import { customerAvatarColor, customerInitials } from './customerAvatar';

const inr = (v: number) => `₹${Math.round(v || 0).toLocaleString('en-IN')}`;

const iconBtn =
  'inline-flex items-center justify-center w-[34px] h-[34px] rounded-lg text-muted transition-colors cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-100';

export const Customers: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // ?search= comes from the top-bar search (Ctrl+K)
  useEffect(() => {
    setSearch(searchParams.get('search') || '');
    setPage(1);
  }, [searchParams]);

  // Delete modal state
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);

  // 🚀 TanStack Query: Replaces manual useEffect, useState, loading, error handling!
  const {
    data: customers = [],
    isLoading: loading,
    isError,
    error,
  } = useQuery({
    queryKey: ['customers'],
    queryFn: customerService.getAllCustomers,
  });

  // Only for the "Merchants · N" count in the directory switch
  const { data: merchants } = useQuery({
    queryKey: MERCHANTS_ALL_KEY,
    queryFn: () => merchantService.getMerchants(),
  });

  useEffect(() => {
    if (isError) {
      toast.error((error as Error)?.message || 'Failed to load customers from API');
    }
  }, [isError, error, toast]);

  // Search on real API data
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const q = search.trim().toLowerCase();
      return (
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.city && c.city.toLowerCase().includes(q))
      );
    });
  }, [customers, search]);

  const totalItems = filteredCustomers.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;

  const paginatedCustomers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredCustomers.slice(start, start + pageSize);
  }, [filteredCustomers, page, pageSize]);

  // Spend bars are scaled to the biggest spender in the current result set
  const maxSpent = useMemo(
    () => filteredCustomers.reduce((m, c) => Math.max(m, c.totalSpent || 0), 0),
    [filteredCustomers]
  );

  const stats = useMemo(() => {
    const total = customers.length;
    const active = customers.filter((c) => (c.status || 'Active') === 'Active').length;
    const spent = customers.reduce((s, c) => s + (c.totalSpent || 0), 0);
    const orders = customers.reduce((s, c) => s + (c.totalOrders || 0), 0);
    const repeat = customers.filter((c) => (c.totalOrders || 0) > 1).length;
    const byCity = new Map<string, number>();
    customers.forEach((c) => {
      const city = (c.city || '').trim();
      if (city) byCity.set(city, (byCity.get(city) || 0) + 1);
    });
    const topCity = [...byCity.entries()].sort((a, b) => b[1] - a[1])[0];
    return { total, active, spent, orders, repeat, cities: byCity.size, topCity };
  }, [customers]);

  const handleDelete = async () => {
    if (!customerToDelete) return;
    try {
      await customerService.deleteCustomer(customerToDelete.id);
      queryClient.setQueryData<Customer[]>(['customers'], (prev = []) =>
        prev.filter((c) => c.id !== customerToDelete.id)
      );
      toast.success(`Customer "${customerToDelete.name}" deleted successfully.`);
      setCustomerToDelete(null);
    } catch {
      toast.error('Failed to delete customer');
    }
  };

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: 'Customer',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-[10px] min-w-0">
          <span
            className="w-[32px] h-[32px] rounded-full shrink-0 flex items-center justify-center text-[11px] font-semibold text-on-brand"
            style={{ background: customerAvatarColor(row.id || row.name) }}
            aria-hidden="true"
          >
            {customerInitials(row.name)}
          </span>
          <span className="flex flex-col gap-[2px] min-w-0">
            <span className="font-medium text-ink">{row.name}</span>
            <span className="text-[12px] text-muted truncate max-w-[200px]" title={row.email}>
              {row.email}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (row) => <span className="text-ink-2 whitespace-nowrap tabular-nums">{row.phone}</span>,
    },
    {
      key: 'address',
      header: 'Address',
      render: (row) => (
        <div className="flex flex-col gap-[2px] min-w-0 max-w-[240px]">
          <span className="truncate" title={row.address}>
            {row.address}
          </span>
          {(row.city || row.pincode) && (
            <span className="text-[12px] text-muted">
              {[row.city, row.pincode].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'totalOrders',
      header: 'Orders',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-semibold text-ink tabular-nums">{row.totalOrders || 0}</span>
      ),
    },
    {
      key: 'totalSpent',
      header: 'Total spent',
      sortable: true,
      className: 'min-w-[180px]',
      render: (row, index) => {
        const pct = maxSpent ? ((row.totalSpent || 0) / maxSpent) * 100 : 0;
        return (
          <div className="flex items-center gap-[10px]">
            <span className="flex-1 h-[6px] rounded-[3px] bg-slate-200 overflow-hidden">
              <span
                className="block h-full bg-lime rounded-[3px] animate-grow-x origin-left"
                style={{ width: `${pct.toFixed(1)}%`, animationDelay: `${120 + index * 40}ms` }}
              />
            </span>
            <span className="w-[76px] text-right font-medium text-ink tabular-nums">
              {inr(row.totalSpent || 0)}
            </span>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const status = row.status || 'Active';
        return (
          <span
            className={
              'inline-flex items-center px-[10px] py-[3px] rounded-full text-[12px] font-medium whitespace-nowrap ' +
              (status === 'Active'
                ? 'bg-[rgb(200_240_90/0.12)] text-lime'
                : 'bg-[rgb(139_152_169/0.16)] text-ink-2')
            }
          >
            {status}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => navigate(`/customers/${row.id}`)}
            className={`${iconBtn} hover:text-lime hover:bg-brand-50`}
            title="View Details"
            aria-label={`View ${row.name}`}
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => navigate(`/customers/edit/${row.id}`)}
            className={`${iconBtn} hover:text-warn-ink hover:bg-[rgb(255_159_67/0.12)]`}
            title="Edit Customer"
            aria-label={`Edit ${row.name}`}
          >
            <Edit2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setCustomerToDelete(row)}
            className={`${iconBtn} hover:text-danger-ink hover:bg-[rgb(255_107_107/0.12)]`}
            title="Delete Customer"
            aria-label={`Delete ${row.name}`}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];

  const summaryCard =
    'card-lift animate-rise p-[18px] bg-surface border border-line rounded-[16px] min-w-0';
  const bigNumber =
    'font-head text-[30px] font-semibold text-ink mt-[8px] leading-tight tracking-[-0.02em] tabular-nums';
  const ready = !loading && !isError;

  return (
    <div className="space-y-[20px] pb-12">
      <PageHeader
        title="Customers"
        subtitle="Manage customer directories, delivery histories, and profiles."
        breadcrumbs={[{ label: 'Network' }, { label: 'Customers' }]}
        actions={
          <Button
            variant="primary"
            className="min-h-[44px]"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/customers/add')}
          >
            Add Customer
          </Button>
        }
      />

      {/* Summary */}
      <section
        aria-label="Summary"
        className="grid gap-[14px] grid-cols-[repeat(auto-fit,minmax(190px,1fr))]"
      >
        <div className={summaryCard} style={{ animationDelay: '50ms' }}>
          <div className="text-[13px] text-muted">Customers</div>
          <div className={bigNumber}>
            {ready ? stats.active : '—'}
            {ready && (
              <span className="text-[16px] text-muted font-medium"> / {stats.total} active</span>
            )}
          </div>
        </div>

        <div className={summaryCard} style={{ animationDelay: '100ms' }}>
          <div className="text-[13px] text-muted">Lifetime spend</div>
          <div className={bigNumber}>{ready ? inr(stats.spent) : '—'}</div>
          {ready && (
            <div className="text-[12px] text-muted mt-[4px]">
              {stats.orders} {stats.orders === 1 ? 'order' : 'orders'}
              {stats.orders > 0 && ` · ${inr(stats.spent / stats.orders)} avg.`}
            </div>
          )}
        </div>

        <div className={summaryCard} style={{ animationDelay: '150ms' }}>
          <div className="text-[13px] text-muted">Repeat customers</div>
          <div className={bigNumber}>{ready ? stats.repeat : '—'}</div>
          <div className="h-[4px] rounded-[2px] bg-slate-200 mt-[10px] overflow-hidden">
            {ready && stats.total > 0 && (
              <div
                className="h-full bg-lime animate-grow-x origin-left [animation-delay:300ms]"
                style={{ width: `${(stats.repeat / stats.total) * 100}%` }}
              />
            )}
          </div>
        </div>

        <div className={summaryCard} style={{ animationDelay: '200ms' }}>
          <div className="text-[13px] text-muted">Cities</div>
          <div className={bigNumber}>{ready ? stats.cities : '—'}</div>
          {ready && stats.topCity && (
            <div className="text-[12px] text-muted mt-[4px] truncate">
              Most in {stats.topCity[0]} · {stats.topCity[1]}
            </div>
          )}
        </div>
      </section>

      {/* Directory */}
      <section
        aria-label="Customer directory"
        className="p-[16px] sm:p-[20px] bg-surface border border-line rounded-[18px] space-y-[16px]"
      >
        <DirectoryTabs
          active="customers"
          merchantCount={merchants?.length}
          customerCount={loading ? undefined : customers.length}
        />

        <FilterBar
          totalResults={totalItems}
          onClearAll={() => {
            setSearch('');
            setPage(1);
          }}
          activeFilters={[
            ...(search ? [{ id: 'search', label: 'Search', value: search }] : []),
          ]}
          onRemoveFilter={(id) => {
            if (id === 'search') setSearch('');
          }}
        >
          <SearchBar
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search by name, email, phone, city..."
            className="max-w-xs"
          />
        </FilterBar>

        <DataTable
          data={paginatedCustomers}
          columns={columns}
          loading={loading}
          emptyText="No customers found. Try adjusting your filters or add a new customer."
          onRowClick={(row) => navigate(`/customers/${row.id}`)}
          pagination={{
            currentPage: page,
            totalPages,
            totalItems,
            pageSize,
            onPageChange: (p) => setPage(p),
            onPageSizeChange: (s) => {
              setPageSize(s);
              setPage(1);
            },
          }}
        />
      </section>

      <ConfirmDialog
        isOpen={Boolean(customerToDelete)}
        onCancel={() => setCustomerToDelete(null)}
        onConfirm={handleDelete}
        title="Delete Customer?"
        message={`Are you sure you want to remove "${customerToDelete?.name}"? All associated order historical links will remain preserved.`}
        confirmText="Delete Customer"
        variant="danger"
      />
    </div>
  );
};

export default Customers;
