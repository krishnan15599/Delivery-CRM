import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Save, ArrowLeft } from 'lucide-react';
import {
  PageHeader,
  FormField,
  Input,
  Select,
  Button,
  useToast,
} from '../../components/common';
import { deliveryService } from '../../services/deliveryService';
import { customerService } from '../../services/customerService';
import { agentService } from '../../services/agentService';
import { cn } from '../../utils/cn';
import type { Customer } from '../../types/customer';
import type { Agent } from '../../types/agent';
import type { CreateDeliveryInput } from '../../types/delivery';
import { CARD, CARD_SUB, CARD_TITLE, formatINR, initials } from './deliveryUi';

/** One numbered form card */
const FormSection: React.FC<{
  step: number;
  title: string;
  subtitle?: string;
  delay: number;
  children: React.ReactNode;
}> = ({ step, title, subtitle, delay, children }) => (
  <section
    className={cn(CARD, 'animate-rise transition-colors duration-300 hover:border-line-strong')}
    style={{ animationDelay: `${delay}ms` }}
    aria-labelledby={`create-delivery-step-${step}`}
  >
    <div className="flex items-start gap-3 mb-5">
      <span
        className="w-[30px] h-[30px] rounded-full bg-[rgb(200_240_90/0.12)] text-lime font-head font-semibold text-[14px] flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        {step}
      </span>
      <div className="min-w-0">
        <h2 id={`create-delivery-step-${step}`} className={CARD_TITLE}>
          {title}
        </h2>
        {subtitle && <p className={CARD_SUB}>{subtitle}</p>}
      </div>
    </div>
    {children}
  </section>
);

export const CreateDelivery: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const preselectedCustomerId = searchParams.get('customerId') || '';

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState<CreateDeliveryInput>({
    customerId: preselectedCustomerId,
    customerName: '',
    customerPhone: '',
    pickupAddress: 'Indiranagar Central Fulfillment Hub, Bengaluru',
    deliveryAddress: '',
    city: 'Bengaluru',
    pincode: '',
    packageType: 'Electronics',
    itemDescription: '',
    amount: 1000,
    codAmount: 1000,
    agentId: '',
    paymentStatus: 'pending',
    notes: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([
      customerService.getCustomers({ pageSize: 50 }),
      agentService.getAgents({ pageSize: 50 }),
    ]).then(([custRes, agentRes]) => {
      setCustomers(custRes.data);
      setAgents(agentRes.data);

      if (preselectedCustomerId) {
        const found = custRes.data.find((c) => c.id === preselectedCustomerId);
        if (found) {
          setFormData((prev) => ({
            ...prev,
            customerId: found.id,
            customerName: found.name,
            customerPhone: found.phone,
            deliveryAddress: found.address,
            city: found.city || 'Bengaluru',
            pincode: found.pincode || '',
          }));
        }
      }
    });
  }, [preselectedCustomerId]);

  const handleCustomerSelect = (customerId: string) => {
    const cust = customers.find((c) => c.id === customerId);
    if (cust) {
      setFormData((prev) => ({
        ...prev,
        customerId: cust.id,
        customerName: cust.name,
        customerPhone: cust.phone,
        deliveryAddress: cust.address,
        city: cust.city || prev.city,
        pincode: cust.pincode || prev.pincode,
      }));
    } else {
      setFormData((prev) => ({ ...prev, customerId: '' }));
    }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!formData.customerName.trim()) errs.customerName = 'Customer recipient name is required';
    if (!formData.customerPhone?.trim()) errs.customerPhone = 'Contact phone number is required';
    if (!formData.pickupAddress.trim()) errs.pickupAddress = 'Pickup hub address is required';
    if (!formData.deliveryAddress.trim()) errs.deliveryAddress = 'Destination address is required';
    if (!formData.itemDescription?.trim()) errs.itemDescription = 'Item description is required';
    if (!formData.amount || formData.amount <= 0) errs.amount = 'Valid package amount is required';

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setIsSubmitting(true);
      const created = await deliveryService.createDelivery(formData);
      toast.success(`Delivery #${created.trackingNumber} dispatched successfully!`);
      navigate(`/deliveries/${created.id}`);
    } catch {
      toast.error('Failed to create delivery order');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedAgent = agents.find((a) => a.id === formData.agentId);
  const destination = [formData.deliveryAddress, [formData.city, formData.pincode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="max-w-[1200px] pb-16">
      <PageHeader
        title="Create New Delivery"
        subtitle="Schedule a package pickup and assign an agent for final delivery."
        showBack
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Deliveries', path: '/deliveries' },
          { label: 'Create Delivery' },
        ]}
      />

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start"
      >
        <div className="flex flex-col gap-4 min-w-0">
          {/* Customer Selection */}
          <FormSection
            step={1}
            title="Recipient information"
            subtitle="Select an existing customer or enter details"
            delay={80}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FormField label="Existing Customer (Optional Autofill)">
                  <Select
                    value={formData.customerId}
                    onChange={(e) => handleCustomerSelect(e.target.value)}
                    placeholder="-- Select existing customer to auto-fill --"
                    options={customers.map((c) => ({
                      value: c.id,
                      label: `${c.name} (${c.phone} - ${c.city})`,
                    }))}
                  />
                </FormField>
              </div>

              <FormField label="Recipient Name" required error={errors.customerName}>
                <Input
                  placeholder="Customer full name"
                  value={formData.customerName}
                  error={Boolean(errors.customerName)}
                  onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                />
              </FormField>

              <FormField label="Recipient Phone" required error={errors.customerPhone}>
                <Input
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={formData.customerPhone}
                  error={Boolean(errors.customerPhone)}
                  onChange={(e) => setFormData({ ...formData, customerPhone: e.target.value })}
                />
              </FormField>
            </div>
          </FormSection>

          {/* Addresses */}
          <FormSection
            step={2}
            title="Route & locations"
            subtitle="Where the agent collects the parcel and where it goes"
            delay={160}
          >
            <div className="space-y-4">
              <FormField label="Pickup Warehouse / Address" required error={errors.pickupAddress}>
                <Input
                  placeholder="Hub address where agent collects parcel"
                  value={formData.pickupAddress}
                  error={Boolean(errors.pickupAddress)}
                  onChange={(e) => setFormData({ ...formData, pickupAddress: e.target.value })}
                />
              </FormField>

              <FormField label="Drop / Delivery Address" required error={errors.deliveryAddress}>
                <Input
                  placeholder="Complete street address, flat/floor, landmark"
                  value={formData.deliveryAddress}
                  error={Boolean(errors.deliveryAddress)}
                  onChange={(e) => setFormData({ ...formData, deliveryAddress: e.target.value })}
                />
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="City">
                  <Input
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  />
                </FormField>
                <FormField label="Pincode">
                  <Input
                    maxLength={6}
                    placeholder="560001"
                    value={formData.pincode}
                    onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  />
                </FormField>
              </div>
            </div>
          </FormSection>

          {/* Package & Payment Details */}
          <FormSection
            step={3}
            title="Item details & COD"
            subtitle="What is being shipped and how much to collect"
            delay={240}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Package Category">
                <Select
                  value={formData.packageType}
                  onChange={(e) => setFormData({ ...formData, packageType: e.target.value })}
                  options={[
                    { value: 'Electronics', label: 'Electronics' },
                    { value: 'Apparel', label: 'Apparel & Clothing' },
                    { value: 'Documents', label: 'Documents & Papers' },
                    { value: 'Home & Kitchen', label: 'Home & Kitchen' },
                    { value: 'Cosmetics', label: 'Cosmetics & Personal Care' },
                    { value: 'Healthcare', label: 'Medicines & Healthcare' },
                  ]}
                />
              </FormField>

              <FormField label="Package Value (₹)" required error={errors.amount}>
                <Input
                  type="number"
                  placeholder="1000"
                  value={formData.amount}
                  error={Boolean(errors.amount)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setFormData({ ...formData, amount: val, codAmount: val });
                  }}
                />
              </FormField>

              <div className="sm:col-span-2">
                <FormField label="Item Description / SKU" required error={errors.itemDescription}>
                  <Input
                    placeholder="e.g. Wireless Gaming Mouse, 2 Years Warranty"
                    value={formData.itemDescription}
                    error={Boolean(errors.itemDescription)}
                    onChange={(e) => setFormData({ ...formData, itemDescription: e.target.value })}
                  />
                </FormField>
              </div>

              <FormField label="COD Collection Amount (₹)">
                <Input
                  type="number"
                  placeholder="Amount to collect upon delivery"
                  value={formData.codAmount}
                  onChange={(e) => setFormData({ ...formData, codAmount: Number(e.target.value) })}
                />
              </FormField>

              <FormField label="Assign Delivery Agent (Optional)">
                <Select
                  value={formData.agentId}
                  onChange={(e) => setFormData({ ...formData, agentId: e.target.value })}
                  placeholder="-- Select an Agent (or leave unassigned) --"
                  options={agents.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.vehicleType} - ${a.hubLocation})`,
                  }))}
                />
              </FormField>
            </div>
          </FormSection>
        </div>

        {/* Live summary + actions */}
        <aside
          className={cn(CARD, 'animate-rise lg:sticky lg:top-4 flex flex-col gap-4')}
          style={{ animationDelay: '200ms' }}
          aria-label="Delivery summary"
        >
          <div>
            <h2 className={CARD_TITLE}>Summary</h2>
            <p className={CARD_SUB}>Updates as you fill the form</p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className="w-[40px] h-[40px] rounded-full bg-info-ink text-on-brand font-semibold text-[13px] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              {formData.customerName.trim() ? initials(formData.customerName) : '?'}
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-muted">Recipient</div>
              <div className="font-semibold text-ink truncate">{formData.customerName.trim() || '—'}</div>
              {formData.customerPhone && (
                <div className="text-[12px] text-muted font-mono truncate">{formData.customerPhone}</div>
              )}
            </div>
          </div>

          <ol className="flex flex-col text-[13px]">
            <li className="flex gap-3">
              <span className="flex flex-col items-center w-[10px] shrink-0" aria-hidden="true">
                <span className="w-[10px] h-[10px] rounded-full bg-info mt-1" />
                <span className="flex-1 w-[2px] my-1 bg-[repeating-linear-gradient(to_bottom,#2E3E52_0_4px,transparent_4px_8px)]" />
              </span>
              <span className="pb-3 min-w-0">
                <span className="block text-[11px] text-muted">Pickup</span>
                <span className="block text-ink break-words">{formData.pickupAddress.trim() || '—'}</span>
              </span>
            </li>
            <li className="flex gap-3">
              <span className="w-[10px] h-[10px] rounded-full bg-warn mt-1 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-[11px] text-muted">Deliver to</span>
                <span className="block text-ink break-words">{destination || '—'}</span>
              </span>
            </li>
          </ol>

          <dl className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-panel border border-line min-w-0">
              <dt className="text-[12px] text-muted">Package value</dt>
              <dd className="font-head text-[18px] font-semibold text-ink mt-0.5 tabular-nums truncate">
                {formatINR(formData.amount)}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-panel border border-line min-w-0">
              <dt className="text-[12px] text-muted">COD to collect</dt>
              <dd className="font-head text-[18px] font-semibold text-warn-ink mt-0.5 tabular-nums truncate">
                {formatINR(formData.codAmount)}
              </dd>
            </div>
            <div className="col-span-2 p-3 rounded-xl bg-panel border border-line min-w-0">
              <dt className="text-[12px] text-muted">Agent</dt>
              <dd className={cn('mt-0.5 truncate', selectedAgent ? 'text-ink font-medium' : 'text-muted italic')}>
                {selectedAgent ? selectedAgent.name : 'Unassigned (assign later)'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2.5 pt-1">
            <Button
              type="submit"
              variant="primary"
              className="w-full min-h-[44px]"
              isLoading={isSubmitting}
              leftIcon={<Save className="w-4 h-4" />}
            >
              Dispatch Delivery
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full min-h-[44px]"
              leftIcon={<ArrowLeft className="w-4 h-4" />}
              onClick={() => navigate('/deliveries')}
            >
              Cancel
            </Button>
          </div>
        </aside>
      </form>
    </div>
  );
};

export default CreateDelivery;
