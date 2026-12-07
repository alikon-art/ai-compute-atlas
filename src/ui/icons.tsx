const s = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const IconIso = () => (
  <svg {...s}>
    <path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z" />
    <path d="M8 8v6.2M8 8l5.5-3M8 8 2.5 5" />
  </svg>
)
export const IconFront = () => (
  <svg {...s}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
    <path d="M5.5 11V8M8 11V5.5M10.5 11V7" />
  </svg>
)
export const IconTop = () => (
  <svg {...s}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
    <path d="M2.5 6.2h11M2.5 9.8h11M6.2 2.5v11M9.8 2.5v11" />
  </svg>
)
export const IconTable = () => (
  <svg {...s}>
    <rect x="2" y="3" width="12" height="10" rx="1.5" />
    <path d="M2 6.5h12M6 6.5V13" />
  </svg>
)
export const IconCube = () => (
  <svg {...s}>
    <path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z" />
    <path d="M2.5 5 8 8l5.5-3M8 8v6.2" />
  </svg>
)
export const IconInfo = () => (
  <svg {...s}>
    <circle cx="8" cy="8" r="6.2" />
    <path d="M8 7.2V11M8 5v.1" />
  </svg>
)
export const IconLink = () => (
  <svg {...s}>
    <path d="M6.6 9.4 9.4 6.6M7 4.6l1.2-1.2a2.6 2.6 0 0 1 3.7 3.7L10.7 8.3M9 11.4l-1.2 1.2a2.6 2.6 0 0 1-3.7-3.7l1.2-1.2" />
  </svg>
)
export const IconClose = () => (
  <svg {...s}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
)
export const IconChevron = ({ open }: { open: boolean }) => (
  <svg {...s} style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .18s' }}>
    <path d="M6 4l4 4-4 4" />
  </svg>
)
/** chevron up while the panel is open (fold it away), down while folded */
export const IconFold = ({ open }: { open: boolean }) => (
  <svg {...s}>
    <path d={open ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4'} />
  </svg>
)
export const IconSearch = () => (
  <svg {...s}>
    <circle cx="7" cy="7" r="4.2" />
    <path d="m10.2 10.2 3.3 3.3" />
  </svg>
)
export const IconMenu = () => (
  <svg {...s}>
    <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
  </svg>
)
export const IconExternal = () => (
  <svg {...s} width={12} height={12}>
    <path d="M6.5 3H3.5A1 1 0 0 0 2.5 4v8.5a1 1 0 0 0 1 1H12a1 1 0 0 0 1-1v-3M9.5 2.5h4v4M13.5 2.5 7.5 8.5" />
  </svg>
)

export function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
      <rect x="5" y="17" width="5" height="10" rx="1.2" fill="#6f7a88" />
      <rect x="13.5" y="11" width="5" height="16" rx="1.2" fill="#c9d1dc" />
      <rect x="22" y="4" width="5" height="23" rx="1.2" fill="#e8edf3" />
    </svg>
  )
}
