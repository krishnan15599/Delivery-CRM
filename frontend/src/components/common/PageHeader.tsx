import React, { useEffect } from 'react';
import { ChevronRight, ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { usePageMeta } from '../../context/PageMetaContext';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Shown in the top bar of the dashboard layout (inline only when there is no layout). */
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  showBack?: boolean;
  onBack?: () => void;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  breadcrumbs,
  actions,
  showBack = false,
  onBack,
  className = '',
}) => {
  const navigate = useNavigate();
  const pageMeta = usePageMeta();
  const setCrumbs = pageMeta?.setCrumbs;

  // Pages build the breadcrumbs array inline on every render; compare by content.
  const crumbsKey = breadcrumbs ? JSON.stringify(breadcrumbs) : '';
  useEffect(() => {
    if (!setCrumbs) return;
    setCrumbs(crumbsKey ? (JSON.parse(crumbsKey) as BreadcrumbItem[]) : null);
    return () => setCrumbs(null);
  }, [setCrumbs, crumbsKey]);

  const handleBack = () => (onBack ? onBack() : navigate(-1));
  const showInlineCrumbs = !pageMeta && breadcrumbs && breadcrumbs.length > 0;

  return (
    <div className={cn('mb-5 sm:mb-6 flex flex-col gap-2', className)}>
      {showInlineCrumbs && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-muted">
          {breadcrumbs!.map((crumb, idx) => {
            const isLast = idx === breadcrumbs!.length - 1;
            return (
              <React.Fragment key={idx}>
                {crumb.path && !isLast ? (
                  <Link to={crumb.path} className="hover:text-ink transition-colors">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={isLast ? 'font-medium text-ink' : ''}>{crumb.label}</span>
                )}
                {!isLast && <ChevronRight className="w-3.5 h-3.5 text-muted/60 shrink-0" />}
              </React.Fragment>
            );
          })}
        </nav>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {showBack && (
            <button
              onClick={handleBack}
              type="button"
              className="mt-0.5 w-10 h-10 shrink-0 rounded-xl border border-slate-200 bg-surface hover:bg-hover hover:border-line-strong text-muted hover:text-ink transition-colors cursor-pointer flex items-center justify-center outline-none focus-visible:ring-4 focus-visible:ring-brand-100"
              aria-label="Go back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-head text-[24px] sm:text-[32px] font-semibold text-ink tracking-[-0.03em] leading-tight break-words">
              {title}
            </h1>
            {subtitle && <p className="text-[13px] text-muted mt-1.5 leading-snug max-w-2xl">{subtitle}</p>}
          </div>
        </div>

        {actions && <div className="flex items-center flex-wrap gap-2 shrink-0">{actions}</div>}
      </div>
    </div>
  );
};
