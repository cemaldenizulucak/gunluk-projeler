const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const PlayIcon = () => (<svg {...base}><path d="M7 4v16l13-8z" fill="currentColor" /></svg>);
export const PauseIcon = () => (<svg {...base}><path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor" /></svg>);
export const StepBackIcon = () => (<svg {...base}><path d="M18 5 9 12l9 7zM6 5v14" /></svg>);
export const StepFwdIcon = () => (<svg {...base}><path d="m6 5 9 7-9 7zM18 5v14" /></svg>);
export const StartIcon = () => (<svg {...base}><path d="M19 5 12 12l7 7M12 5l-7 7 7 7" /></svg>);
export const EndIcon = () => (<svg {...base}><path d="m5 5 7 7-7 7M12 5l7 7-7 7" /></svg>);
export const ShuffleIcon = () => (<svg {...base}><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" /></svg>);
export const SunIcon = () => (<svg {...base}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>);
export const MoonIcon = () => (<svg {...base}><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" /></svg>);
export const LinkIcon = () => (<svg {...base}><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>);
