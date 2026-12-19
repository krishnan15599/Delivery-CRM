import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { layoutViewport, toLayoutRect } from '../../utils/uiZoom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'onChange' | 'value' | 'defaultValue' | 'size'
  > {
  options?: SelectOption[];
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  error?: boolean | string;
  leftIcon?: React.ReactNode;
  wrapperClassName?: string;
  menuClassName?: string;
  size?: 'sm' | 'md';
  placement?: 'auto' | 'bottom' | 'top';
  name?: string;
  required?: boolean;
  children?: React.ReactNode;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  openUpward: boolean;
}

const VIEWPORT_PADDING = 10;
const MENU_GAP = 6;
const MAX_MENU_HEIGHT = 264;

function extractOptionsFromChildren(children: React.ReactNode): SelectOption[] {
  const parsed: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragmentProps = child.props as { children?: React.ReactNode };
      parsed.push(...extractOptionsFromChildren(fragmentProps.children));
      return;
    }
    if (child.type === 'option') {
      const optProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const rawValue = optProps.value ?? (typeof optProps.children === 'string' ? optProps.children : '');
      const label =
        typeof optProps.children === 'string' || typeof optProps.children === 'number'
          ? String(optProps.children)
          : String(rawValue);
      parsed.push({
        value: String(rawValue),
        label,
        disabled: Boolean(optProps.disabled),
      });
    }
  });
  return parsed;
}

function computeMenuCoords(
  rect: DOMRect,
  optionCount: number,
  placement: 'auto' | 'bottom' | 'top'
): MenuCoords {
  const vp = layoutViewport();
  const estimatedHeight = Math.min(MAX_MENU_HEIGHT, Math.max(52, optionCount * 38 + 14));
  const spaceBelow = vp.height - rect.bottom - MENU_GAP - VIEWPORT_PADDING;
  const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PADDING;

  let openUpward = false;
  if (placement === 'top') {
    openUpward = spaceAbove >= 120 || spaceAbove >= spaceBelow;
  } else if (placement === 'bottom') {
    openUpward = spaceBelow < 120 && spaceAbove > spaceBelow;
  } else {
    openUpward = spaceBelow < Math.min(220, estimatedHeight) && spaceAbove > spaceBelow;
  }

  const availableSpace = openUpward ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(110, Math.min(MAX_MENU_HEIGHT, availableSpace));

  const minWidth = Math.max(rect.width, 84);
  let left = rect.left;
  if (left + minWidth > vp.width - VIEWPORT_PADDING) {
    left = Math.max(VIEWPORT_PADDING, vp.width - VIEWPORT_PADDING - minWidth);
  }
  if (left < VIEWPORT_PADDING) {
    left = VIEWPORT_PADDING;
  }

  return openUpward
    ? {
        bottom: vp.height - rect.top + MENU_GAP,
        left,
        minWidth,
        maxHeight,
        openUpward: true,
      }
    : {
        top: rect.bottom + MENU_GAP,
        left,
        minWidth,
        maxHeight,
        openUpward: false,
      };
}

function findNextEnabledIndex(
  options: SelectOption[],
  startIndex: number,
  direction: 1 | -1
): number {
  if (options.length === 0) return -1;
  let idx = startIndex;
  for (let i = 0; i < options.length; i++) {
    idx = (idx + direction + options.length) % options.length;
    if (!options[idx].disabled) return idx;
  }
  return -1;
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    {
      className = '',
      wrapperClassName = 'w-full',
      menuClassName = '',
      options,
      value,
      defaultValue,
      onChange,
      onValueChange,
      placeholder,
      error,
      leftIcon,
      size = 'md',
      placement = 'auto',
      disabled = false,
      name,
      id,
      children,
      onKeyDown,
      ...props
    },
    ref
  ) => {
    const resolvedOptions = useMemo(
      () => options ?? extractOptionsFromChildren(children),
      [options, children]
    );

    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState<string>(() => {
      if (defaultValue !== undefined) return String(defaultValue);
      if (placeholder) return '';
      const firstEnabled = resolvedOptions.find((opt) => !opt.disabled) ?? resolvedOptions[0];
      return firstEnabled ? String(firstEnabled.value) : '';
    });

    const currentValue = isControlled ? String(value) : internalValue;

    const [isOpen, setIsOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
    const [coords, setCoords] = useState<MenuCoords | null>(null);

    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const listboxId = useId();

    const setMergedRef = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref]
    );

    const selectedIndex = useMemo(
      () => resolvedOptions.findIndex((opt) => String(opt.value) === currentValue),
      [resolvedOptions, currentValue]
    );
    const selectedOption = selectedIndex >= 0 ? resolvedOptions[selectedIndex] : undefined;

    const updatePosition = useCallback(() => {
      const triggerEl = triggerRef.current;
      if (!triggerEl || !triggerEl.isConnected) return;
      // Screen pixels → the zoomed page's pixels, since the menu is positioned inside it
      const rect = toLayoutRect(triggerEl.getBoundingClientRect());
      setCoords(computeMenuCoords(rect, resolvedOptions.length, placement));
    }, [resolvedOptions.length, placement]);

    const openMenu = useCallback(
      (initialHighlight?: number) => {
        if (disabled) return;
        const fallbackIdx =
          selectedIndex >= 0 && !resolvedOptions[selectedIndex]?.disabled
            ? selectedIndex
            : findNextEnabledIndex(resolvedOptions, -1, 1);
        setHighlightedIndex(initialHighlight !== undefined ? initialHighlight : fallbackIdx);
        updatePosition();
        setIsOpen(true);
      },
      [disabled, resolvedOptions, selectedIndex, updatePosition]
    );

    const closeMenu = useCallback((restoreFocus = false) => {
      setIsOpen(false);
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    }, []);

    const selectOption = useCallback(
      (option: SelectOption) => {
        if (option.disabled) return;
        const nextValue = String(option.value);

        if (!isControlled) {
          setInternalValue(nextValue);
        }

        if (onChange) {
          const syntheticTarget = {
            value: nextValue,
            name: name ?? '',
            id: id ?? '',
          } as unknown as HTMLSelectElement;
          const syntheticEvent = {
            target: syntheticTarget,
            currentTarget: syntheticTarget,
            preventDefault: () => {},
            stopPropagation: () => {},
          } as React.ChangeEvent<HTMLSelectElement>;
          onChange(syntheticEvent);
        }

        onValueChange?.(nextValue);
        closeMenu(true);
      },
      [isControlled, onChange, onValueChange, name, id, closeMenu]
    );

    useLayoutEffect(() => {
      if (!isOpen) return;
      updatePosition();
    }, [isOpen, updatePosition, resolvedOptions.length]);

    useEffect(() => {
      if (!isOpen || highlightedIndex < 0) return;
      optionRefs.current[highlightedIndex]?.scrollIntoView?.({ block: 'nearest' });
    }, [isOpen, highlightedIndex]);

    useEffect(() => {
      if (!isOpen) return;

      const handlePointerDown = (e: MouseEvent | TouchEvent) => {
        const target = e.target as Node;
        if (wrapperRef.current?.contains(target) || menuRef.current?.contains(target)) {
          return;
        }
        setIsOpen(false);
      };

      const handleScroll = (e: Event) => {
        if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
          return;
        }
        updatePosition();
      };

      const handleResize = () => {
        updatePosition();
      };

      const handleWindowKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          closeMenu(true);
        }
      };

      document.addEventListener('mousedown', handlePointerDown);
      document.addEventListener('touchstart', handlePointerDown);
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', handleResize);
      window.addEventListener('keydown', handleWindowKeyDown, true);

      return () => {
        document.removeEventListener('mousedown', handlePointerDown);
        document.removeEventListener('touchstart', handlePointerDown);
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('keydown', handleWindowKeyDown, true);
      };
    }, [isOpen, updatePosition, closeMenu]);

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented || disabled) return;

      if (!isOpen) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openMenu();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const lastIdx = findNextEnabledIndex(resolvedOptions, 0, -1);
          openMenu(lastIdx);
        }
        return;
      }

      switch (e.key) {
        case 'ArrowDown': {
          e.preventDefault();
          setHighlightedIndex((prev) => findNextEnabledIndex(resolvedOptions, prev, 1));
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          const start = highlightedIndex < 0 ? 0 : highlightedIndex;
          setHighlightedIndex(findNextEnabledIndex(resolvedOptions, start, -1));
          break;
        }
        case 'Home': {
          e.preventDefault();
          setHighlightedIndex(findNextEnabledIndex(resolvedOptions, -1, 1));
          break;
        }
        case 'End': {
          e.preventDefault();
          setHighlightedIndex(findNextEnabledIndex(resolvedOptions, 0, -1));
          break;
        }
        case 'Enter':
        case ' ': {
          e.preventDefault();
          if (highlightedIndex >= 0 && resolvedOptions[highlightedIndex]) {
            selectOption(resolvedOptions[highlightedIndex]);
          } else {
            closeMenu(true);
          }
          break;
        }
        case 'Tab': {
          setIsOpen(false);
          break;
        }
        default: {
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const char = e.key.toLowerCase();
            const start = highlightedIndex >= 0 ? highlightedIndex + 1 : 0;
            for (let offset = 0; offset < resolvedOptions.length; offset++) {
              const idx = (start + offset) % resolvedOptions.length;
              const opt = resolvedOptions[idx];
              if (!opt.disabled && opt.label.toLowerCase().startsWith(char)) {
                setHighlightedIndex(idx);
                break;
              }
            }
          }
        }
      }
    };

    const isSmall = size === 'sm';
    const displayLabel = selectedOption?.label ?? placeholder ?? '';
    const isPlaceholderShown = !selectedOption && Boolean(placeholder);

    const menuElement =
      isOpen && coords ? (
        <div
          ref={menuRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={id}
          style={{
            position: 'fixed',
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            minWidth: coords.minWidth,
            maxWidth: 'min(calc(100vw - 20px), 420px)',
            maxHeight: coords.maxHeight,
          }}
          className={cn(
            'z-[100] bg-white border border-line rounded-2xl shadow-xl p-1.5 overflow-y-auto animate-pop-in',
            coords.openUpward ? 'origin-bottom' : 'origin-top',
            menuClassName
          )}
        >
          {resolvedOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-center text-[12px] text-muted select-none">
              No options available
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {resolvedOptions.map((opt, idx) => {
                const isSelected = String(opt.value) === currentValue;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${String(opt.value)}-${idx}`}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => {
                      if (!opt.disabled) setHighlightedIndex(idx);
                    }}
                    onClick={() => selectOption(opt)}
                    className={cn(
                      'w-full flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer outline-none',
                      isSmall ? 'px-2.5 py-1.5 rounded-lg text-[12px]' : 'px-3 py-2 rounded-xl text-[13px]',
                      isSelected
                        ? 'bg-brand-50 text-brand-700 font-semibold'
                        : isHighlighted
                        ? 'bg-canvas text-ink'
                        : 'text-ink hover:bg-canvas',
                      opt.disabled && 'opacity-45 cursor-not-allowed pointer-events-none text-muted'
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-brand-600 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null;

    return (
      <div ref={wrapperRef} className={cn('relative flex items-center', wrapperClassName)}>
        {name && <input type="hidden" name={name} value={currentValue} />}

        <button
          ref={setMergedRef}
          id={id}
          type="button"
          disabled={disabled}
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-invalid={Boolean(error)}
          onClick={() => (isOpen ? closeMenu() : openMenu())}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            'w-full flex items-center justify-between gap-2 bg-white border border-line text-ink transition-all cursor-pointer shadow-xs hover:border-line-strong text-left select-none',
            isSmall ? 'h-8 rounded-lg text-[12px]' : 'h-10 rounded-xl text-[13px]',
            'focus:outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100',
            isOpen && !error && 'border-brand-400 ring-4 ring-brand-100',
            'disabled:bg-canvas disabled:text-muted disabled:cursor-not-allowed disabled:hover:border-line',
            leftIcon ? (isSmall ? 'pl-8' : 'pl-9') : isSmall ? 'pl-2.5' : 'pl-3.5',
            isSmall ? 'pr-7' : 'pr-9',
            error ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/15' : '',
            className
          )}
          {...props}
        >
          {leftIcon && (
            <span
              className={cn(
                'absolute flex items-center pointer-events-none text-slate-400',
                isSmall ? 'left-2.5' : 'left-3'
              )}
            >
              {leftIcon}
            </span>
          )}

          <span
            className={cn(
              'truncate flex-1 min-w-0',
              isPlaceholderShown && 'text-subtle'
            )}
          >
            {displayLabel}
          </span>

          <ChevronDown
            className={cn(
              'absolute pointer-events-none transition-transform duration-150',
              isSmall ? 'w-3.5 h-3.5 right-2' : 'w-4 h-4 right-3',
              isOpen ? 'rotate-180 text-brand-600' : 'text-slate-400'
            )}
          />
        </button>

        {typeof document !== 'undefined' && menuElement
          ? createPortal(menuElement, document.body)
          : menuElement}
      </div>
    );
  }
);

Select.displayName = 'Select';
