import React, { createContext, useContext, useMemo, useState } from 'react';

export interface Crumb {
  label: string;
  path?: string;
}

interface PageMetaContextValue {
  /** Breadcrumbs the current page registered via <PageHeader>, or null to use the route */
  crumbs: Crumb[] | null;
  setCrumbs: (crumbs: Crumb[] | null) => void;
}

const PageMetaContext = createContext<PageMetaContextValue | null>(null);

export const PageMetaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [crumbs, setCrumbs] = useState<Crumb[] | null>(null);
  const value = useMemo(() => ({ crumbs, setCrumbs }), [crumbs]);
  return <PageMetaContext.Provider value={value}>{children}</PageMetaContext.Provider>;
};

/** Returns null outside the dashboard layout (e.g. in tests or public pages). */
export const usePageMeta = () => useContext(PageMetaContext);
