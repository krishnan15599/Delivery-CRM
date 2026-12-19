import React, { useState, useEffect } from 'react';
import { Save, Eye, EyeOff, UserRound, Bike, Languages } from 'lucide-react';
import {
  Modal,
  FormField,
  Input,
  Select,
  Button,
} from '../../components/common';
import type { Agent, CreateAgentInput, AgentStatus, VehicleType } from '../../types/agent';
import { LANGUAGE_OPTIONS } from '../../constants/languages';

export interface AddEditAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: CreateAgentInput) => Promise<void>;
  agentToEdit?: Agent | null;
}

/** Section heading inside the form (the legend of its fieldset) */
const SectionTitle: React.FC<{ icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }> = ({
  icon: Icon,
  children,
}) => (
  <legend className="w-full flex items-center gap-2 pb-2 mb-1 border-b border-line text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
    <span className="w-6 h-6 rounded-md bg-brand-50 text-lime flex items-center justify-center" aria-hidden="true">
      <Icon className="w-3.5 h-3.5" />
    </span>
    {children}
  </legend>
);

export const AddEditAgentModal: React.FC<AddEditAgentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  agentToEdit,
}) => {
  const [formData, setFormData] = useState<CreateAgentInput>({
    name: '',
    phone: '',
    email: '',
    temporaryPassword: '',
    vehicleType: 'Bike',
    vehicleNumber: '',
    hubLocation: 'Indiranagar Hub',
    status: 'Active',
    preferredLanguage: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (agentToEdit) {
      setFormData({
        name: agentToEdit.name,
        phone: agentToEdit.phone,
        email: agentToEdit.email,
        password: '',
        vehicleType: agentToEdit.vehicleType,
        vehicleNumber: agentToEdit.vehicleNumber,
        hubLocation: agentToEdit.hubLocation,
        status: agentToEdit.status,
        preferredLanguage: agentToEdit.preferredLanguage || '',
      });
    } else {
      setFormData({
        name: '',
        phone: '',
        email: '',
        temporaryPassword: '',
        vehicleType: 'Bike',
        vehicleNumber: '',
        hubLocation: 'Indiranagar Hub',
        status: 'Active',
        preferredLanguage: '',
      });
    }
    setShowPassword(false);
    setErrors({});
  }, [agentToEdit, isOpen]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!formData.name.trim()) errs.name = 'Courier name is required';
    if (!formData.phone.trim()) errs.phone = 'Contact phone number is required';
    if (!formData.email.trim()) errs.email = 'Email address is required';
    if (!agentToEdit && formData.email.trim()) {
      if (!formData.temporaryPassword || formData.temporaryPassword.length < 8) {
        errs.temporaryPassword = 'Temporary password is required (minimum 8 characters)';
      }
    }
    if (agentToEdit && formData.password && formData.password.length < 8) {
      errs.password = 'New password must be at least 8 characters';
    }
    if (!formData.vehicleNumber.trim()) errs.vehicleNumber = 'Vehicle plate number is required';
    if (!formData.hubLocation.trim()) errs.hubLocation = 'Assigned hub location is required';

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      setIsSubmitting(true);
      await onSave(formData);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={agentToEdit ? `Edit courier: ${agentToEdit.name}` : 'Add courier'}
      description="Login, vehicle and hub for a delivery courier."
      footer={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            leftIcon={<Save className="w-3.5 h-3.5" />}
            onClick={handleSubmit}
          >
            {agentToEdit ? 'Save changes' : 'Add courier'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <fieldset className="space-y-4 min-w-0">
          <SectionTitle icon={UserRound}>Account</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Full Name" required error={errors.name}>
              <Input
                placeholder="e.g. Ramesh Kumar"
                value={formData.name}
                error={Boolean(errors.name)}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </FormField>

            <FormField label="Phone Number" required error={errors.phone}>
              <Input
                type="tel"
                placeholder="+91 98765 11001"
                value={formData.phone}
                error={Boolean(errors.phone)}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Email Address" required error={errors.email}>
            <Input
              type="email"
              placeholder="agent@deliverycrm.in"
              value={formData.email}
              error={Boolean(errors.email)}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </FormField>

          {!agentToEdit ? (
            <FormField
              label="Temporary Password"
              required={Boolean(formData.email.trim())}
              error={errors.temporaryPassword}
            >
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Minimum 8 characters"
                  value={formData.temporaryPassword || ''}
                  error={Boolean(errors.temporaryPassword)}
                  onChange={(e) => setFormData({ ...formData, temporaryPassword: e.target.value })}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 w-10 flex items-center justify-center rounded-r-xl text-muted hover:text-ink transition-colors cursor-pointer outline-none focus-visible:text-lime"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </FormField>
          ) : (
            <FormField
              label="New Password (leave blank to keep current)"
              error={errors.password}
            >
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Minimum 8 characters"
                  value={formData.password || ''}
                  error={Boolean(errors.password)}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 w-10 flex items-center justify-center rounded-r-xl text-muted hover:text-ink transition-colors cursor-pointer outline-none focus-visible:text-lime"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </FormField>
          )}
        </fieldset>

        <fieldset className="space-y-4 min-w-0">
          <SectionTitle icon={Bike}>Vehicle &amp; hub</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Vehicle Type" required>
              <Select
                value={formData.vehicleType}
                onChange={(e) =>
                  setFormData({ ...formData, vehicleType: e.target.value as VehicleType })
                }
                options={[
                  { value: 'Bike', label: 'Motorbike' },
                  { value: 'Scooter', label: 'Scooter' },
                  { value: 'Van', label: 'Delivery Van' },
                  { value: 'Truck', label: 'Mini Truck' },
                ]}
              />
            </FormField>

            <FormField label="Vehicle Number" required error={errors.vehicleNumber}>
              <Input
                placeholder="e.g. KA-01-EQ-4421"
                value={formData.vehicleNumber}
                error={Boolean(errors.vehicleNumber)}
                onChange={(e) => setFormData({ ...formData, vehicleNumber: e.target.value })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Assigned Hub / Depot" required error={errors.hubLocation}>
              <Select
                value={formData.hubLocation}
                onChange={(e) => setFormData({ ...formData, hubLocation: e.target.value })}
                options={[
                  { value: 'Indiranagar Hub', label: 'Indiranagar Hub' },
                  { value: 'Koramangala Hub', label: 'Koramangala Hub' },
                  { value: 'Whitefield Hub', label: 'Whitefield Hub' },
                  { value: 'Banjara Hub', label: 'Banjara Hub' },
                ]}
              />
            </FormField>

            <FormField label="Staff Status">
              <Select
                value={formData.status}
                onChange={(e) =>
                  setFormData({ ...formData, status: e.target.value as AgentStatus })
                }
                options={[
                  { value: 'Active', label: 'Active (Available)' },
                  { value: 'On Delivery', label: 'On Delivery' },
                  { value: 'Off Duty', label: 'Off Duty' },
                  { value: 'Inactive', label: 'Inactive' },
                ]}
              />
            </FormField>
          </div>
        </fieldset>

        <fieldset className="space-y-4 min-w-0">
          <SectionTitle icon={Languages}>Preferences</SectionTitle>
          <FormField label="Preferred Voice Language">
            <Select
              value={formData.preferredLanguage || ''}
              onChange={(e) =>
                setFormData({ ...formData, preferredLanguage: e.target.value })
              }
              options={[
                { value: '', label: 'Not set (Ask agent on first login)' },
                ...LANGUAGE_OPTIONS.map((lang) => ({
                  value: lang.code,
                  label: lang.nativeLabel,
                })),
              ]}
            />
          </FormField>
        </fieldset>
      </form>
    </Modal>
  );
};
