import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './CustomSelect.css';

export interface CustomSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  value: string;
  options: CustomSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  placement?: 'auto' | 'up' | 'down';
  onChange: (value: string) => void;
}

export function CustomSelect({
  value,
  options,
  placeholder,
  ariaLabel,
  id,
  disabled = false,
  className = '',
  placement = 'auto',
  onChange,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected = options.find((opt) => opt.value === value && !opt.disabled);
  const displayLabel = selected ? selected.label : placeholder ?? options[0]?.label ?? '';

  const updatePosition = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const up =
      placement === 'up'
        ? true
        : placement === 'down'
          ? false
          : spaceBelow < 220 && spaceAbove > spaceBelow;

    const maxH = Math.max(120, Math.min(260, (up ? spaceAbove : spaceBelow) - 14));
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - 8));

    setMenuStyle({
      position: 'fixed',
      left,
      minWidth: rect.width,
      maxHeight: maxH,
      ...(up
        ? { bottom: window.innerHeight - rect.top + 6, top: 'auto' }
        : { top: rect.bottom + 6, bottom: 'auto' }),
    });
  }, [placement]);

  function handleToggle() {
    if (!open) updatePosition();
    setOpen((prev) => !prev);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !rootRef.current?.contains(e.target) &&
        !menuRef.current?.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => updatePosition();

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePosition]);

  const portalTarget =
    typeof document !== 'undefined' ? document.fullscreenElement || document.body : null;

  return (
    <div ref={rootRef} className={`custom-select ${open ? 'is-open' : ''} ${className}`.trim()}>
      <button
        id={id}
        type="button"
        className="custom-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={handleToggle}
      >
        <span className="custom-select-label">{displayLabel}</span>
        <svg
          className="custom-select-chevron"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open &&
        portalTarget &&
        createPortal(
          <ul
            ref={menuRef}
            id={listId}
            className="custom-select-menu custom-select-menu-portal"
            style={menuStyle}
            role="listbox"
            aria-label={ariaLabel}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value && !opt.disabled;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    className={`custom-select-option ${isSelected ? 'is-selected' : ''}`}
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    <span>{opt.label}</span>
                    {isSelected && (
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>,
          portalTarget,
        )}
    </div>
  );
}
