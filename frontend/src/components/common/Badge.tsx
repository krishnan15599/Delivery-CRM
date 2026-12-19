import React from 'react';
import { cn } from '../../utils/cn';

export type BadgeVariant =
  | 'default'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'violet'
  | 'neutral';

export type BadgeSize = 'sm' | 'md' | 'lg';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  dotColor?: string;
}

/* Design v3 chips: translucent tint + bright text, no border, dot in currentColor */
const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-[rgb(139_152_169/0.16)] text-ink-2',
  neutral: 'bg-[rgb(139_152_169/0.16)] text-ink-2',
  primary: 'bg-[rgb(200_240_90/0.12)] text-lime',
  success: 'bg-[rgb(200_240_90/0.12)] text-lime',
  warning: 'bg-[rgb(255_159_67/0.15)] text-warn-ink',
  danger: 'bg-[rgb(255_107_107/0.15)] text-danger-ink',
  info: 'bg-[rgb(90_180_255/0.14)] text-info-ink',
  violet: 'bg-[rgb(167_139_250/0.16)] text-violet-ink',
};

const sizeStyles: Record<BadgeSize, string> = {
  sm: 'text-[11px] px-[8px] py-[2px] gap-[5px] font-medium',
  md: 'text-[12px] px-[10px] py-[4px] gap-[6px] font-medium',
  lg: 'text-[13px] px-[12px] py-[5px] gap-[6px] font-medium',
};

export const Badge = ({
  children,
  variant = 'default',
  size = 'md',
  dot = false,
  dotColor,
  className = '',
  ...props
}: BadgeProps) => {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full whitespace-nowrap transition-colors select-none',
        variantStyles[variant] || variantStyles.default,
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {dot && <span className={cn('w-[6px] h-[6px] rounded-full shrink-0', dotColor || 'bg-current')} />}
      {children}
    </span>
  );
};
