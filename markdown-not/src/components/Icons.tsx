import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

function Base({ children, ...props }: P) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const PlusIcon = (p: P) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>;
export const SearchIcon = (p: P) => <Base {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Base>;
export const PinIcon = (p: P) => <Base {...p}><path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4-1-6Z" /></Base>;
export const TrashIcon = (p: P) => <Base {...p}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></Base>;
export const DownloadIcon = (p: P) => <Base {...p}><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></Base>;
export const UploadIcon = (p: P) => <Base {...p}><path d="M12 21V9M7 14l5-5 5 5M5 3h14" /></Base>;
export const BackIcon = (p: P) => <Base {...p}><path d="m15 18-6-6 6-6" /></Base>;
export const SunIcon = (p: P) => <Base {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Base>;
export const MoonIcon = (p: P) => <Base {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></Base>;
export const OfflineIcon = (p: P) => <Base {...p}><path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.3-1.7M12 20h.01" /></Base>;
export const InstallIcon = (p: P) => <Base {...p}><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M12 8v6M9 11l3 3 3-3" /></Base>;
