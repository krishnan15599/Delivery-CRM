import React from 'react';
import { PackageOpen } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface EmptyStateProps {
  icon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className = '',
}) => {
  const renderIcon = () => {
    if (!icon) {
      return (
        <div className="w-14 h-14 rounded-2xl bg-canvas border border-line flex items-center justify-center text-subtle mb-4">
          <PackageOpen className="w-6 h-6" />
        </div>
      );
    }
    if (React.isValidElement(icon)) {
      return <div className="mb-3">{icon}</div>;
    }
    const IconComp = icon as React.ComponentType<{ className?: string }>;
    return (
      <div className="w-14 h-14 rounded-2xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 mb-4">
        <IconComp className="w-6 h-6" />
      </div>
    );
  };

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-12 px-4 text-center max-w-md mx-auto',
        className
      )}
    >
      {renderIcon()}
      <h3 className="text-[15px] font-bold text-ink mb-1">{title}</h3>
      {description && (
        <p className="text-[13px] text-muted mb-5 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div className="flex items-center gap-3 flex-wrap justify-center">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
};
