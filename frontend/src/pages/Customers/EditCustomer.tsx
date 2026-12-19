import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, ArrowLeft, UserRound, MapPin } from 'lucide-react';
import {
  PageHeader,
  FormField,
  Input,
  Select,
  Button,
  useToast,
  Skeleton,
} from '../../components/common';
import { customerService } from '../../services/customerService';
import type { Customer, CustomerStatus } from '../../types/customer';
import { FormSection } from './FormSection';

export const EditCustomer: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customer, setCustomer] = useState<Customer | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    status: 'Active' as CustomerStatus,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!id) return;

    customerService
      .getCustomerById(id)
      .then((data) => {
        if (!data) {
          toast.error(`Customer with ID ${id} not found.`);
          navigate('/customers');
          return;
        }
        setCustomer(data);
        setFormData({
          name: data.name,
          email: data.email,
          phone: data.phone,
          address: data.address,
          city: data.city || '',
          state: data.state || '',
          pincode: data.pincode || '',
          status: data.status || 'Active',
        });
      })
      .catch(() => {
        toast.error('Failed to load customer profile');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [id, navigate, toast]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!formData.name.trim()) errs.name = 'Customer name is required';
    if (!formData.email.trim()) errs.email = 'Email address is required';
    if (!formData.phone.trim()) errs.phone = 'Phone number is required';
    if (!formData.address.trim()) errs.address = 'Street address is required';

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !validate()) return;

    try {
      setIsSubmitting(true);
      await customerService.updateCustomer(id, formData);
      toast.success('Customer profile updated successfully!');
      navigate(`/customers/${id}`);
    } catch {
      toast.error('Failed to update customer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-[20px] max-w-4xl pb-16">
        <Skeleton className="h-8 w-64" />
        <div className="bg-surface border border-line rounded-[18px] p-[22px]">
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-[20px] max-w-4xl pb-16">
      <PageHeader
        title={`Edit Customer: ${customer?.name || ''}`}
        subtitle={`Editing account profile and delivery address for ${id}`}
        showBack
        breadcrumbs={[
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Customers', path: '/customers' },
          { label: customer?.name || 'Customer', path: `/customers/${id}` },
          { label: 'Edit' },
        ]}
      />

      <form onSubmit={handleSubmit} className="space-y-[16px]">
        <FormSection
          icon={UserRound}
          title="Profile details"
          subtitle="Update basic customer contact records"
          delay={60}
          aside={
            <div className="w-full sm:w-40">
              <FormField label="Account Status">
                <Select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value as CustomerStatus })
                  }
                  options={[
                    { value: 'Active', label: 'Active' },
                    { value: 'Inactive', label: 'Inactive' },
                  ]}
                />
              </FormField>
            </div>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[16px]">
            <FormField label="Full Name" htmlFor="customer-name" required error={errors.name}>
              <Input
                id="customer-name"
                value={formData.name}
                error={Boolean(errors.name)}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </FormField>

            <FormField label="Email Address" htmlFor="customer-email" required error={errors.email}>
              <Input
                id="customer-email"
                type="email"
                value={formData.email}
                error={Boolean(errors.email)}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </FormField>

            <FormField label="Phone Number" htmlFor="customer-phone" required error={errors.phone}>
              <Input
                id="customer-phone"
                type="tel"
                value={formData.phone}
                error={Boolean(errors.phone)}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection icon={MapPin} title="Address information" delay={140}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[16px]">
            <div className="sm:col-span-2">
              <FormField
                label="Street Address"
                htmlFor="customer-address"
                required
                error={errors.address}
              >
                <Input
                  id="customer-address"
                  value={formData.address}
                  error={Boolean(errors.address)}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
              </FormField>
            </div>

            <FormField label="City" htmlFor="customer-city">
              <Input
                id="customer-city"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              />
            </FormField>

            <FormField label="State" htmlFor="customer-state">
              <Input
                id="customer-state"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
              />
            </FormField>

            <FormField label="Pincode" htmlFor="customer-pincode">
              <Input
                id="customer-pincode"
                value={formData.pincode}
                onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
              />
            </FormField>
          </div>
        </FormSection>

        <div className="animate-rise [animation-delay:220ms] flex flex-wrap items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
            onClick={() => navigate('/customers')}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            className="min-h-[44px]"
            isLoading={isSubmitting}
            leftIcon={<Save className="w-3.5 h-3.5" />}
          >
            Update Customer
          </Button>
        </div>
      </form>
    </div>
  );
};

export default EditCustomer;
