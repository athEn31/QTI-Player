import { useEffect, useId, useRef, useState } from 'react';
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
  const [dropUp, setDropUp] = useState(placement === 'up');
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find((opt) => opt.value === value && !opt.disabled);
  const displayLabel = selected ? selected.label : placeholder ?? options[0]?.label ?? '';

  function handleToggle() {
    if (!open) {
      if (placement === 'up') {
        setDropUp(true);
      } else if (placement === 'down') {
        setDropUp(false);
      } else if (rootRef.current) {
        const rect = rootRef.current.getBoundingClientRect();
        let clipBottom = window.innerHeight;
        let clipTop = 0;
        let el: HTMLElement | null = rootRef.current.parentElement;
        while (el) {
          const ov = getComputedStyle(el).overflowY;
          if (ov === 'hidden' || ov === 'auto' || ov === 'scroll') {
            const r = el.getBoundingClientRect();
            clipBottom = Math.min(clipBottom, r.bottom);
            clipTop = Math.max(clipTop, r.top);
          }
          el = el.parentElement;
        }
        const spaceBelow = clipBottom - rect.bottom;
        const spaceAbove = rect.top - clipTop;
        setDropUp(spaceBelow < 220 && spaceAbove > spaceBelow);
      }
    }
    setOpen((prev) => !prev);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`custom-select ${open ? 'is-open' : ''} ${dropUp ? 'is-up' : ''} ${className}`.trim()}>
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

      {open && (
        <ul id={listId} className="custom-select-menu" role="listbox" aria-label={ariaLabel}>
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
        </ul>
      )}
    </div>
  );
}
