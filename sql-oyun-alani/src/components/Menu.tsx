import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

interface MenuItem {
  label: string;
  detail?: string;
  onSelect: () => void;
}

/** Button that opens a list of actions. Closes on Escape, on a click elsewhere, and after a choice. */
export function Menu({ label, items, disabled, align = 'right', children }: { label: string; items: MenuItem[]; disabled?: boolean; align?: 'left' | 'right'; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector('button')?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(event) => {
        if (!open) return;
        if (event.key === 'Escape') close();
        if (event.key === 'Tab') setOpen(false);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const buttons = [...(list.current?.querySelectorAll('button') ?? [])];
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          buttons.at((index + (event.key === 'ArrowDown' ? 1 : -1)) % buttons.length)?.focus();
        }
      }}
    >
      <button ref={button} type="button" className="btn" aria-haspopup="menu" aria-expanded={open} aria-label={label} disabled={disabled} onClick={() => setOpen(!open)}>
        {children}
        <Icon name="down" className="size-3.5" />
      </button>
      {open && (
        <div ref={list} role="menu" aria-label={label} className={`menu ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.label}
              {item.detail && <span className="block text-xs text-muted">{item.detail}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
