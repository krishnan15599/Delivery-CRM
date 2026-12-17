import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import CommandPalette from './CommandPalette';
import { useAuth } from '../../context/AuthContext';
import { PageMetaProvider } from '../../context/PageMetaContext';
import { LocationSharingProvider } from '../../context/LocationSharingContext';
import type { UserRole } from '../../types/auth';
import AiAssistant from '../../components/common/AiAssistant';
import AgentLanguagePromptModal from '../../components/common/AgentLanguagePromptModal';

// Add more roles here when rolling out AI Assistant to other logins
const AI_ASSISTANT_ENABLED_ROLES: UserRole[] = ['SuperAdmin', 'Admin', 'Manager', 'Agent'];

const COLLAPSE_KEY = 'dcrm.sidebar.collapsed';

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

const DashboardLayout = () => {
  const location = useLocation();
  const { role } = useAuth();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(readCollapsed);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const isFullBleedPage = location.pathname.startsWith('/chat') || location.pathname.startsWith('/live-map');

  const toggleCollapsed = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        /* private mode: keep it in memory only */
      }
      return next;
    });
  }, []);

  const closeSearch = useCallback(() => setIsSearchOpen(false), []);

  // Close the mobile drawer whenever the page changes
  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  // Mobile drawer: lock background scroll, close on Escape
  useEffect(() => {
    if (!isMobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [isMobileOpen]);

  // Ctrl+K / ⌘K opens search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <PageMetaProvider>
      <LocationSharingProvider>
      <div className="flex h-dvh bg-canvas font-sans text-ink overflow-hidden md:py-2.5 md:pr-2.5">
        {/* Desktop sidebar (sits on the canvas) */}
        <div className="hidden md:flex h-full shrink-0 relative z-20">
          <Sidebar collapsed={isCollapsed} onToggleCollapsed={toggleCollapsed} />
        </div>

        {/* Mobile drawer */}
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <div
              className="absolute inset-0 bg-brand-950/40 backdrop-blur-sm animate-fade-in"
              onClick={() => setIsMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative h-full w-fit shadow-xl animate-slide-in-left">
              <Sidebar isMobile onCloseMobile={() => setIsMobileOpen(false)} />
            </div>
          </div>
        )}

        {/* Main panel: floats beside the sidebar on desktop */}
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-panel md:rounded-[22px] md:border md:border-line md:shadow-sm">
          <Header
            onToggleMobileMenu={() => setIsMobileOpen((v) => !v)}
            onOpenSearch={() => setIsSearchOpen(true)}
          />
          <main
            id="main-content"
            className={isFullBleedPage ? 'flex-1 overflow-hidden min-h-0' : 'flex-1 overflow-y-auto'}
          >
            {isFullBleedPage ? (
              <div className="h-full w-full">
                <Outlet />
              </div>
            ) : (
              <div
                key={location.pathname}
                className="page-stagger mx-auto w-full max-w-[1320px] px-4 py-5 sm:px-7 sm:py-7 pb-14"
              >
                <Outlet />
              </div>
            )}
          </main>
        </div>

        <CommandPalette open={isSearchOpen} onClose={closeSearch} />

        {role && AI_ASSISTANT_ENABLED_ROLES.includes(role) && <AiAssistant key={role} role={role} />}
        <AgentLanguagePromptModal />
      </div>
      </LocationSharingProvider>
    </PageMetaProvider>
  );
};

export default DashboardLayout;
