import React from 'react';

/** v3 card used by the add / edit customer forms: icon tile, title, subtitle, optional side slot. */
export interface FormSectionProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  /** Rendered on the right of the header (e.g. a status picker). */
  aside?: React.ReactNode;
  /** Entrance delay in ms. */
  delay?: number;
  children: React.ReactNode;
}

export const FormSection: React.FC<FormSectionProps> = ({
  icon: Icon,
  title,
  subtitle,
  aside,
  delay = 0,
  children,
}) => (
  <section
    className="animate-rise bg-surface border border-line rounded-[18px] p-[18px] sm:p-[22px] flex flex-col gap-[18px]"
    style={{ animationDelay: `${delay}ms` }}
  >
    <div className="flex flex-wrap items-start justify-between gap-[12px] pb-[16px] border-b border-line">
      <div className="flex items-center gap-[12px] min-w-0">
        <span className="w-[38px] h-[38px] rounded-xl bg-brand-50 border border-brand-100 text-lime flex items-center justify-center shrink-0">
          <Icon className="w-[18px] h-[18px]" />
        </span>
        <div className="min-w-0">
          <h2 className="font-head text-[18px] font-semibold text-ink">{title}</h2>
          {subtitle && <p className="text-[12px] text-muted mt-[4px]">{subtitle}</p>}
        </div>
      </div>
      {aside}
    </div>
    {children}
  </section>
);

export default FormSection;
