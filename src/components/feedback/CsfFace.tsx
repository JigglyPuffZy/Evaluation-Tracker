type CsfFaceProps = {
  /** 5 = Strongly Agree … 1 = Strongly Disagree */
  value: number
  size?: number
}

const HEART = 'M0 -1.2 C-1 -3.4 -4.6 -2.8 -4.4 0.2 C-4.2 2.4 -1.6 3.6 0 5 C1.6 3.6 4.2 2.4 4.4 0.2 C4.6 -2.8 1 -3.4 0 -1.2Z'

/** Black line-art faces matching the paper QMS 06-F03 rating header. */
export function CsfFace({ value, size = 30 }: CsfFaceProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-3 -3 46 46"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {value === 5 ? (
        <>
          <circle cx="20" cy="20" r="16.5" />
          <path d="M10.5 18.5q3-4 6 0M23.5 18.5q3-4 6 0" />
          <path d="M12 24.5q8 8 16 0" />
          <g fill="currentColor" stroke="#fff200" strokeWidth="2.5" paintOrder="stroke">
            <path transform="translate(9 9.5) scale(1.25)" d={HEART} />
            <path transform="translate(31.5 31) scale(1.25)" d={HEART} />
          </g>
        </>
      ) : null}
      {value === 4 ? (
        <>
          <circle cx="20" cy="20" r="16.5" />
          <ellipse cx="13.5" cy="16" rx="2" ry="3" fill="currentColor" stroke="none" />
          <ellipse cx="26.5" cy="16" rx="2" ry="3" fill="currentColor" stroke="none" />
          <path d="M9.5 23c1.5 8.5 19.5 8.5 21 0Z" fill="currentColor" />
        </>
      ) : null}
      {value === 3 ? (
        <>
          <circle cx="20" cy="20" r="16.5" />
          <circle cx="13.5" cy="16" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="26.5" cy="16" r="2.2" fill="currentColor" stroke="none" />
          <path d="M11.5 24q8.5 8 17 0" />
        </>
      ) : null}
      {value === 2 ? (
        <>
          <circle cx="20" cy="20" r="16.5" />
          <circle cx="13.5" cy="18" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="26.5" cy="18" r="2.2" fill="currentColor" stroke="none" />
          <path d="M9 14l7-3.5M31 14l-7-3.5" />
          <path d="M13.5 29q6.5-6 13 0" />
        </>
      ) : null}
      {value === 1 ? (
        <>
          <circle cx="20" cy="20" r="16.5" />
          <circle cx="13.5" cy="19" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="26.5" cy="19" r="2.2" fill="currentColor" stroke="none" />
          <path d="M9 11.5l8 4M31 11.5l-8 4" />
          <path d="M13 30q7-7 14 0" />
        </>
      ) : null}
    </svg>
  )
}
