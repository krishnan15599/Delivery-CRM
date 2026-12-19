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
        'bg-surface rounded-2xl border border-line overflow-hidden',
        hoverable ? 'card-lift' : 'transition-[border-color] duration-300 hover:border-slate-300',
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div
          className={cn(
            'px-5 pt-5 pb-1 flex items-center justify-between gap-4',
            headerClassName
          )}
        >
          <div>
            {title && (
              <h3 className="font-head text-[17px] font-semibold text-ink leading-snug tracking-tight">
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

      <div className={bodyClassName || (hasHeader ? 'px-5 pt-3 pb-5' : 'p-5')}>{children}</div>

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
