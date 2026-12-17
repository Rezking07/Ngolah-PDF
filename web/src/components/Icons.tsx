import type { SVGProps } from 'react'

/** Ikon garis buatan sendiri (24x24, stroke). */
const paths = {
  merge: 'M4 4h6v6H4zM14 14h6v6h-6zM10 7h4a3 3 0 0 1 3 3v4M7 10v4a3 3 0 0 0 3 3h4',
  combine: 'M4 3h8l4 4v6M4 3v14h6M12 3v4h4M14 14h7v7h-7zM16 19l1.5-2 1.5 2',
  split: 'M12 3v18M4 6h5v12H4zM15 6h5v12h-5z',
  rotate: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5',
  organize: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  compress: 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9.5a1.5 1.5 0 1 0 0 .01',
  imageOut: 'M5 3h9l5 5v13H5zM14 3v5h5M8 17l2.5-3 2 2 1.5-1.5 2 2.5',
  word: 'M5 3h9l5 5v13H5zM14 3v5h5M8 12l1.5 6 2.5-5 2.5 5 1.5-6',
  excel: 'M5 3h9l5 5v13H5zM14 3v5h5M8.5 12l7 6M15.5 12l-7 6',
  ppt: 'M5 3h9l5 5v13H5zM14 3v5h5M9 18v-6h3a2 2 0 0 1 0 4H9',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  watermark: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11zM9 15a3 3 0 0 0 3 3',
  numbers: 'M5 3h14v18H5zM9 15h1.5v3M13 15.5a1.5 1.5 0 0 1 3 0c0 1.5-3 1.5-3 2.5h3',
  sign: 'M3 19c3-1 4-5 6-9s4 1 3 4 2 2 4 0M14 18h7M17 4l3 3-8 8H9v-3z',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 15v2',
  unlock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 6.8-1.2M12 15v2',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  x: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  plus: 'M12 5v14M5 12h14',
  rotLeft: 'M4 12a8 8 0 1 0 2.34-5.66M4 4v5h5',
  rotRight: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  device: 'M3 5h18v11H3zM8 20h8M12 16v4',
  cloud: 'M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-1 9z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  check: 'M5 12l5 5 9-10',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.01',
  file: 'M5 3h9l5 5v13H5zM14 3v5h5',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  pen: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  videoSmall: 'M3 6h13v12H3zM16 10l5-3v10l-5-3M7 10l2.5 2L7 14M12 10l-2.5 2 2.5 2',
  audio: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  crop: 'M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M3 12h18',
  settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="rgb(var(--brand-700))" />
      <path d="M10 7h9l5 5v13a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" fill="#fff" />
      <path d="M19 7v5h5" fill="rgb(var(--brand-200))" />
      <path d="M12.5 19.5l3 3 5-6" stroke="rgb(var(--brand-700))" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
