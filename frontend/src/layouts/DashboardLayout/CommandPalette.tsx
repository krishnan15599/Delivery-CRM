import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Plus, ScanBarcode, Search, UserPlus, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types/auth';
import { cn } from '../../utils/cn';
import { getNavItemsForRole } from './navConfig';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface Command {
  id: string;
  section: 'Search' | 'Actions' | 'Go to';
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

interface ActionDef {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  roles: UserRole[];
  keywords: string;
}

const ACTIONS: ActionDef[] = [
  {
    id: 'new-delivery',
    label: 'Create delivery',
    path: '/deliveries/new',
    icon: Plus,
    roles: ['Admin', 'Manager'],
    keywords: 'new order shipment parcel',
  },
  {
    id: 'add-customer',
    label: 'Add customer',
    path: '/customers/add',
    icon: UserPlus,
    roles: ['Admin', 'Manager'],
    keywords: 'new client contact',
  },
  {
    id: 'hub-scan',
    label: 'Scan parcels at hub',
    path: '/hub-scan',
    icon: ScanBarcode,
    roles: ['Admin', 'Manager'],
    keywords: 'barcode inbound',
  },
];

const matches = (q: string, ...fields: (string | undefined)[]) =>
  !q || fields.some((f) => f?.toLowerCase().includes(q));

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const { role } = useAuth();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Fresh state each time it opens
  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const q = query.trim().toLowerCase();
    const raw = query.trim();
    const go = (path: string) => () => {
      onClose();
      navigate(path);
    };
    const list: Command[] = [];

    if (raw && role && role !== 'SuperAdmin') {
      list.push({
        id: 'search-deliveries',
        section: 'Search',
        label: `Search deliveries for “${raw}”`,
        hint: 'Tracking no., customer, address',
        icon: Search,
        run: go(`/deliveries?search=${encodeURIComponent(raw)}`),
      });
      if (role === 'Admin' || role === 'Manager') {
        list.push({
          id: 'search-customers',
          section: 'Search',
          label: `Search customers for “${raw}”`,
          hint: 'Name, email, phone, city',
          icon: Search,
          run: go(`/customers?search=${encodeURIComponent(raw)}`),
        });
      }
    }

    for (const a of ACTIONS) {
      if (role && a.roles.includes(role) && matches(q, a.label, a.keywords)) {
        list.push({ id: a.id, section: 'Actions', label: a.label, icon: a.icon, run: go(a.path) });
      }
    }

    for (const item of getNavItemsForRole(role)) {
      if (matches(q, item.name, item.keywords)) {
        list.push({
          id: `nav-${item.path}`,
          section: 'Go to',
          label: item.name,
          icon: item.icon,
          run: go(item.path),
        });
      }
    }
    return list;
  }, [query, role, navigate, onClose]);

  // Keep the highlighted row in range and in view
  useEffect(() => {
    if (activeIndex >= commands.length) setActiveIndex(Math.max(0, commands.length - 1));
  }, [commands.length, activeIndex]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (commands.length ? (i + 1) % commands.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (commands.length ? (i - 1 + commands.length) % commands.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commands[activeIndex]?.run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-brand-950/40 backdrop-blur-sm animate-fade-in" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search and quick navigation"
        className="relative w-full max-w-[600px] bg-white rounded-3xl shadow-xl border border-line overflow-hidden animate-pop-in"
      >
        <div className="flex items-center gap-3 px-4 h-[52px] border-b border-line">
          <Search className="w-[18px] h-[18px] text-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search deliveries, customers, or jump to a page…"
            aria-label="Search"
            aria-controls="command-list"
            aria-activedescendant={commands[activeIndex] ? `cmd-${commands[activeIndex].id}` : undefined}
            className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-ink placeholder:text-muted"
          />
          <kbd className="hidden sm:inline-flex items-center rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-muted">
            Esc
          </kbd>
        </div>

        <div ref={listRef} id="command-list" role="listbox" className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
          {commands.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-muted">No matches for “{query}”.</div>
          ) : (
            commands.map((cmd, index) => {
              const Icon = cmd.icon;
              const showHeading = index === 0 || commands[index - 1].section !== cmd.section;
              const active = index === activeIndex;
              return (
                <React.Fragment key={cmd.id}>
                  {showHeading && (
                    <div className="px-2.5 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                      {cmd.section}
                    </div>
                  )}
                  <div
                    id={`cmd-${cmd.id}`}
                    role="option"
                    aria-selected={active}
                    data-index={index}
                    onMouseMove={() => setActiveIndex(index)}
                    onClick={cmd.run}
                    className={cn(
                      'flex items-center gap-3 px-2.5 py-2 rounded-lg cursor-pointer',
                      active ? 'bg-brand-50 text-ink' : 'text-ink'
                    )}
                  >
                    <span
                      className={cn(
                        'w-7 h-7 rounded-md flex items-center justify-center shrink-0 border',
                        active ? 'bg-white border-brand-100 text-brand-600' : 'bg-canvas border-line text-muted'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-medium truncate">{cmd.label}</span>
                      {cmd.hint && <span className="block text-[11px] text-muted truncate">{cmd.hint}</span>}
                    </span>
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-muted shrink-0" />}
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex items-center gap-4 px-4 py-2 border-t border-line bg-canvas/60 text-[11px] text-muted">
          <span>
            <kbd className="font-sans font-semibold">↑↓</kbd> to move
          </span>
          <span>
            <kbd className="font-sans font-semibold">Enter</kbd> to open
          </span>
          <span className="ml-auto">
            <kbd className="font-sans font-semibold">Ctrl K</kbd> anywhere
          </span>
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
