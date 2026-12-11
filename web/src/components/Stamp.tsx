import { useId } from 'react'

/**
 * Cap stempel bertinta ungu, seperti cap kantor di atas berkas.
 * Teks lingkar memakai textLength supaya selalu pas satu putaran, apa pun bahasanya.
 */
export function Stamp({ ring, center, label, size = 196 }: { ring: string; center: [string, string]; label: string; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const path = `stamp-path-${uid}`
  const ink = `stamp-ink-${uid}`
  const r = 71
  const circumference = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={label} className="stamp text-brand-700 dark:text-brand-500">
      <defs>
        <path id={path} d={`M100,100 m-${r},0 a${r},${r} 0 1,1 ${r * 2},0 a${r},${r} 0 1,1 -${r * 2},0`} />
        {/* tinta tidak rata: tepi sedikit bergerigi dan bintik yang tidak tercetak */}
        <filter id={ink} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="warp" />
          <feDisplacementMap in="SourceGraphic" in2="warp" scale="1.6" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="2" seed="9" result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -8 5.7" result="holes" />
          <feComposite in="rough" in2="holes" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${ink})`} fill="currentColor" stroke="currentColor" opacity="0.9">
        <circle cx="100" cy="100" r="94" fill="none" strokeWidth="5" />
        <circle cx="100" cy="100" r="84" fill="none" strokeWidth="1.6" />
        <circle cx="100" cy="100" r="54" fill="none" strokeWidth="1.6" />
        <text fontSize="12.5" fontWeight="800" stroke="none" dy="4.4">
          <textPath href={`#${path}`} textLength={circumference - 2} lengthAdjust="spacing">{ring}</textPath>
        </text>
        <text x="100" y="104" textAnchor="middle" fontSize="23" fontWeight="800" letterSpacing="0.5" stroke="none">{center[0]}</text>
        <text x="100" y="124" textAnchor="middle" fontSize="12" fontWeight="800" stroke="none">{center[1]}</text>
      </g>
    </svg>
  )
}
