import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Mail,
  Phone,
  MapPin,
  Calendar,
  Edit2,
  Plus,
  ArrowRight,
} from 'lucide-react';
import {
  PageHeader,
  DataTable,
  StatusBadge,
  Badge,
  Button,
  Skeleton,
  useToast,
  type Column,
} from '../../components/common';
import { customerService } from '../../services/customerService';
import type { Customer } from '../../types/customer';
import type { Delivery } from '../../types/delivery';
import { customerAvatarColor, customerInitials } from './customerAvatar';

const inr = (v: number) => `₹${(v || 0).toLocaleString('en-IN')}`;

/** "17 Dec 2026" when the value parses as a date, otherwise the raw text. */
const fmtDate = (value: unknown): string => {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const card = 'bg-surface border border-line rounded-[18px] p-[22px]';
const cardTitle = 'font-head text-[18px] font-semibold text-ink';
const cardSub = 'text-[12px] text-muted mt-[4px]';

export const CustomerDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);

  useEffect(() => {
    if (!id) return;

    const loadData = async () => {
      try {
        setLoading(true);
        const [cust, delivs] = await Promise.all([
          customerService.getCustomerById(id),
          customerService.getCustomerDeliveries(id),
        ]);

        if (!cust) {
          toast.error(`Customer with ID ${id} not found.`);
          navigate('/customers');
          return;
        }

        setCustomer(cust);
        setDeliveries(delivs);
      } catch {
        toast.error('Failed to load customer profile');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id, navigate, toast]);

  if (loading || !customer) {
    return (
      <div className="space-y-[20px] pb-16">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-[14px] grid-cols-[repeat(auto-fit,minmax(190px,1fr))]">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  const activeDeliveries = deliveries.filter(
    (d) => d.status === 'Out for Delivery' || d.status === 'Picked Up'
  ).length;
  const totalOrders = customer.totalOrders || deliveries.length;
  const status = customer.status || 'Active';

  const deliveryColumns: Column<Delivery>[] = [
    {
      key: 'trackingNumber',
      header: 'Tracking No',
      render: (row) => (
        <span className="font-mono text-[12px] text-ink">{row.trackingNumber}</span>
      ),
    },
    {
      key: 'packageType',
      header: 'Item Type',
      render: (row) => (
        <div className="flex flex-col gap-[2px]">
          <span className="font-medium text-ink">{row.packageType}</span>
          {row.itemDescription && (
            <span className="text-[12px] text-muted truncate max-w-xs">
              {row.itemDescription}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'agentName',
      header: 'Courier',
      render: (row) =>
        row.agentName ? (
          <span className="text-ink">{row.agentName}</span>
        ) : (
          <span className="italic text-muted">Unassigned</span>
        ),
    },
    {
      key: 'date',
      header: 'Date',
      render: (row) => (
        <span className="text-[12px] text-muted whitespace-nowrap">{fmtDate(row.date)}</span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-ink tabular-nums">{inr(row.amount)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          variant="ghost"
          size="xs"
          rightIcon={<ArrowRight className="w-3 h-3" />}
          onClick={() => navigate(`/deliveries/${row.id}`)}
        >
          Details
        </Button>
      ),
    },
  ];

  const kpis: { label: string; value: React.ReactNode; sub?: string }[] = [
    { label: 'Total orders', value: totalOrders },
    { label: 'Total spent', value: inr(customer.totalSpent || 0) },
    {
      label: 'Active deliveries',
      value: activeDeliveries,
      sub: activeDeliveries > 0 ? 'Picked up or out for delivery' : 'Nothing on the road',
    },
    {
      label: 'Account status',
      value: (
        <span
          className={`inline-flex items-center gap-[8px] px-[14px] py-[5px] rounded-full font-sans text-[15px] font-semibold tracking-normal align-middle animate-pop [animation-delay:300ms] ${
            status === 'Inactive'
              ? 'bg-[rgb(139_152_169/0.16)] text-ink-2'
              : 'bg-[rgb(200_240_90/0.12)] text-lime'
          }`}
        >
          <span className="w-[8px] h-[8px] rounded-full bg-current" aria-hidden="true" />
          {status}
        </span>
      ),
    },
  ];

  const contactRows = [
    { icon: Mail, label: 'Email address', value: customer.email },
    { icon: Phone, label: 'Phone number', value: customer.phone },
    { icon: Calendar, label: 'Member since', value: fmtDate(customer.createdAt) },
  ];

  return (
    <div className="space-y-[20px] pb-16">
      <PageHeader
        title={customer.name}
        subtitle={`Customer Account ID: ${customer.id}`}
        showBack
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Customers', path: '/customers' },
          { label: customer.name },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="min-h-[44px]"
              leftIcon={<Edit2 className="w-3.5 h-3.5" />}
              onClick={() => navigate(`/customers/edit/${customer.id}`)}
            >
              Edit Profile
            </Button>
            <Button
              variant="primary"
              className="min-h-[44px]"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => navigate(`/deliveries/new?customerId=${customer.id}`)}
            >
              Create Delivery
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <section
        aria-label="Customer summary"
        className="grid gap-[14px] grid-cols-[repeat(auto-fit,minmax(190px,1fr))]"
      >
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className="card-lift animate-rise p-[18px] bg-surface border border-line rounded-[16px] min-w-0"
            style={{ animationDelay: `${50 + i * 50}ms` }}
          >
            <div className="text-[13px] text-muted">{k.label}</div>
            <div className="font-head text-[30px] font-semibold text-ink mt-[8px] leading-tight tracking-[-0.02em] tabular-nums">
              {k.value}
            </div>
            {k.sub && <div className="text-[12px] text-muted mt-[4px]">{k.sub}</div>}
          </div>
        ))}
      </section>

      {/* Profile Overview & Address Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
        {/* Contact Info Card */}
        <section
          aria-labelledby="contact-title"
          className={`${card} card-lift animate-rise [animation-delay:150ms] md:col-span-1 flex flex-col gap-[16px]`}
        >
          <div className="flex items-center gap-[12px] min-w-0">
            <span
              className="w-[44px] h-[44px] rounded-full shrink-0 flex items-center justify-center text-[14px] font-semibold text-on-brand animate-pop"
              style={{ background: customerAvatarColor(customer.id || customer.name) }}
              aria-hidden="true"
            >
              {customerInitials(customer.name)}
            </span>
            <div className="min-w-0">
              <h2 id="contact-title" className={cardTitle}>
                Contact information
              </h2>
              <p className={cardSub}>How to reach {customer.name.split(' ')[0]}</p>
            </div>
          </div>

          <ul className="list-stagger flex flex-col gap-[10px]">
            {contactRows.map(({ icon: Icon, label, value }) => (
              <li
                key={label}
                className="flex items-center gap-[12px] p-[12px] rounded-xl bg-panel border border-line min-w-0"
              >
                <span className="w-[32px] h-[32px] rounded-lg bg-brand-50 text-lime flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] text-muted">{label}</span>
                  <span className="block text-[13px] font-medium text-ink break-all">
                    {value || '—'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Address Card */}
        <section
          aria-labelledby="address-title"
          className={`${card} card-lift animate-rise [animation-delay:200ms] md:col-span-2 flex flex-col gap-[16px]`}
        >
          <div>
            <h2 id="address-title" className={cardTitle}>
              Default delivery address
            </h2>
            <p className={cardSub}>Primary address on file for this customer</p>
          </div>
          <div className="flex items-start gap-[14px] p-[16px] rounded-xl bg-panel border border-line">
            <span className="relative w-[40px] h-[40px] rounded-xl bg-brand-50 text-lime flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5 animate-pop [animation-delay:350ms]" aria-hidden="true" />
            </span>
            <div className="space-y-[6px] min-w-0">
              <h3 className="text-[14px] font-semibold text-ink">
                {customer.city || 'Bengaluru'}, {customer.state || 'Karnataka'}
              </h3>
              <p className="text-[13px] text-ink-2 leading-relaxed max-w-lg">{customer.address}</p>
              {customer.pincode && (
                <span className="inline-block text-[11px] font-mono text-ink-2 bg-raised border border-line px-[8px] py-[2px] rounded-md">
                  PIN: {customer.pincode}
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Delivery History Section */}
      <section
        aria-labelledby="history-title"
        className="p-[16px] sm:p-[20px] bg-surface border border-line rounded-[18px] space-y-[16px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="history-title" className={cardTitle}>
              Delivery history
            </h2>
            <p className={cardSub}>
              All package dispatches and shipments associated with this customer
            </p>
          </div>
          <Badge variant="neutral" size="lg">
            {deliveries.length} {deliveries.length === 1 ? 'delivery' : 'deliveries'}
          </Badge>
        </div>

        <DataTable
          data={deliveries}
          columns={deliveryColumns}
          emptyText="No shipments found for this customer."
          onRowClick={(row) => navigate(`/deliveries/${row.id}`)}
        />
      </section>
    </div>
  );
};

export default CustomerDetails;
