import React from 'react';
import { cn } from '../../utils/cn';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  bodyClassName?: string;
  headerClassName?: string;
  footerClassName?: string;
  hoverable?: boolean;
}

export const Card = ({
  title,
  subtitle,
  action,
  footer,
  className = '',
  bodyClassName = '',
  headerClassName = '',
  footerClassName = '',
  hoverable = false,
  children,
  ...props
}: CardProps) => {
  const hasHeader = title || subtitle || action;

  return (
    <div
      className={cn(
        'bg-white rounded-2xl border border-line shadow-sm overflow-hidden transition-all',
        hoverable ? 'hover:shadow-md hover:border-brand-200' : '',
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div
          className={cn(
            'px-5 py-4 border-b border-line flex items-center justify-between gap-4',
            headerClassName
          )}
        >
          <div>
            {title && (
              <h3 className="text-[15px] font-bold text-ink leading-snug tracking-tight">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </div>
      )}

      <div className={cn('p-5', bodyClassName)}>{children}</div>

      {footer && (
        <div
          className={cn(
            'px-5 py-3 bg-panel border-t border-line text-[12px] text-muted',
            footerClassName
          )}
        >
          {footer}
        </div>
      )}
    </div>
  );
};
