interface EscrowGateLogoProps {
  className?: string;
}

export function EscrowGateLogo({ className = 'w-6 h-6' }: EscrowGateLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M10 54V26C10 13.85 19.85 4 32 4C44.15 4 54 13.85 54 26V54"
        stroke="#C6F432"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M20 54V28C20 21.37 25.37 16 32 16C38.63 16 44 21.37 44 28V54"
        stroke="#8B5CF6"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M32 30V50" stroke="#F5F5F7" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="30" r="3.5" fill="#F5F5F7" />
    </svg>
  );
}
