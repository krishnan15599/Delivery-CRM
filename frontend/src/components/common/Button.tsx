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
      'inline-flex items-center justify-center font-semibold rounded-xl transition-[background-color,border-color,color,box-shadow,transform] duration-200 outline-none focus-visible:ring-4 select-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:translate-y-px active:scale-[0.98] whitespace-nowrap';

    const variants = {
      primary:
        'bg-brand-600 hover:bg-brand-800 text-on-brand focus-visible:ring-brand-200 hover:shadow-[0_10px_24px_-12px_rgb(200_240_90/0.55)]',
      secondary: 'bg-brand-50 hover:bg-brand-100 text-brand-600 border border-brand-200 focus-visible:ring-brand-100',
      outline:
        'border border-slate-200 bg-surface hover:bg-hover hover:border-line-strong text-ink focus-visible:ring-brand-100',
      ghost: 'text-muted hover:text-ink hover:bg-raised focus-visible:ring-brand-100',
      danger: 'bg-danger hover:bg-danger-ink text-on-brand focus-visible:ring-red-200',
      success: 'bg-lime hover:bg-brand-800 text-on-brand focus-visible:ring-emerald-200',
    };

    const sizes = {
      xs: 'text-[11px] h-[28px] px-2.5 gap-1.5',
      sm: 'text-[12px] h-[34px] px-3.5 gap-1.5',
      md: 'text-[13px] h-[40px] px-4 gap-2',
      lg: 'text-[14px] h-[44px] px-5 gap-2.5',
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
