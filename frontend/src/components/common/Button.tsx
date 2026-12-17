import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      className = '',
      variant = 'primary',
      size = 'md',
      isLoading = false,
      leftIcon,
      rightIcon,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-semibold rounded-xl transition-all duration-150 outline-none focus-visible:ring-4 select-none disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer active:translate-y-px whitespace-nowrap';

    const variants = {
      primary:
        'bg-brand-600 hover:bg-brand-700 text-white focus-visible:ring-brand-200 shadow-[0_1px_2px_rgb(16_24_40/0.08),inset_0_1px_0_rgb(255_255_255/0.14)]',
      secondary: 'bg-brand-50 hover:bg-brand-100 text-brand-700 focus-visible:ring-brand-100',
      outline:
        'border border-line bg-white hover:bg-panel hover:border-line-strong text-ink focus-visible:ring-brand-100 shadow-xs',
      ghost: 'text-muted hover:text-ink hover:bg-canvas focus-visible:ring-brand-100',
      danger: 'bg-red-600 hover:bg-red-700 text-white focus-visible:ring-red-200 shadow-xs',
      success: 'bg-emerald-600 hover:bg-emerald-700 text-white focus-visible:ring-emerald-200 shadow-xs',
    };

    const sizes = {
      xs: 'text-[11px] h-7 px-2.5 gap-1.5',
      sm: 'text-[12px] h-9 px-3.5 gap-1.5',
      md: 'text-[13px] h-10 px-4 gap-2',
      lg: 'text-[14px] h-12 px-5 gap-2.5',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
        {!isLoading && leftIcon && <span className="shrink-0 flex">{leftIcon}</span>}
        {children}
        {!isLoading && rightIcon && <span className="shrink-0 flex">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
