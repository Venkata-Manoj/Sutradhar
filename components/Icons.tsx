import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/**
 * Geometric gateway mark inspired by interlocking architectural arcs.
 * Uses Sarvam's blue-to-orange spectrum purely as structural geometry.
 */
export function GatewayMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="omni-spectrum" x1="4" y1="32" x2="32" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2454D8" />
          <stop offset="52%" stopColor="#5D6FEA" />
          <stop offset="100%" stopColor="#D9581E" />
        </linearGradient>
      </defs>
      <path
        d="M6 30V17C6 10.373 11.373 5 18 5C24.627 5 30 10.373 30 17V30"
        stroke="url(#omni-spectrum)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M11.5 30V17.5C11.5 13.91 14.41 11 18 11C21.59 11 24.5 13.91 24.5 17.5V30"
        stroke="url(#omni-spectrum)"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.6" fill="url(#omni-spectrum)" />
    </svg>
  );
}

/**
 * Crisp architectural gateway hero graphic representing the 4-model threshold.
 * Pure specified vector geometry (no sketchy illustration).
 */
export function GatewayThresholdGraphic() {
  return (
    <svg
      viewBox="0 0 380 374"
      fill="none"
      className="h-auto w-full max-w-[380px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gate-stroke-main" x1="40" y1="300" x2="340" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="48%" stopColor="#5A6CE8" />
          <stop offset="78%" stopColor="#E07A3A" />
          <stop offset="100%" stopColor="#C94A17" />
        </linearGradient>
        <linearGradient id="gate-wash" x1="190" y1="40" x2="190" y2="310" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2454D8" stopOpacity="0.09" />
          <stop offset="60%" stopColor="#E07A3A" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#FAF9F6" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Concentric outer doorway arches */}
      <path
        d="M34 316V172C34 85.844 103.844 16 190 16C276.156 16 346 85.844 346 172V316"
        fill="url(#gate-wash)"
        stroke="url(#gate-stroke-main)"
        strokeWidth="1.5"
        strokeOpacity="0.65"
      />
      <path
        d="M66 316V176C66 107.517 121.517 52 190 52C258.483 52 314 107.517 314 176V316"
        stroke="url(#gate-stroke-main)"
        strokeWidth="1.25"
        strokeOpacity="0.5"
        strokeDasharray="4 6"
      />
      <path
        d="M98 316V180C98 129.19 139.19 88 190 88C240.81 88 282 129.19 282 180V316"
        stroke="url(#gate-stroke-main)"
        strokeWidth="1.75"
      />
      <path
        d="M132 316V184C132 151.968 157.968 126 190 126C222.032 126 248 151.968 248 184V316"
        stroke="url(#gate-stroke-main)"
        strokeWidth="1.2"
        strokeOpacity="0.55"
      />

      {/* Base horizon line */}
      <line x1="16" y1="316" x2="364" y2="316" stroke="#141413" strokeOpacity="0.16" strokeWidth="1" />

      {/* 4 model nodes positioned cleanly along the inner arch threshold */}
      <circle cx="98" cy="180" r="6" fill="#FAF9F6" stroke="#1D4ED8" strokeWidth="2.2" />
      <circle cx="144" cy="99" r="6" fill="#FAF9F6" stroke="#4F63DF" strokeWidth="2.2" />
      <circle cx="236" cy="99" r="6" fill="#FAF9F6" stroke="#D96B2B" strokeWidth="2.2" />
      <circle cx="282" cy="180" r="6" fill="#FAF9F6" stroke="#C94A17" strokeWidth="2.2" />

      {/* Central focal ring */}
      <circle cx="190" cy="192" r="26" fill="#FFFFFF" stroke="url(#gate-stroke-main)" strokeWidth="1.75" />
      <circle cx="190" cy="192" r="6" fill="url(#gate-stroke-main)" />

      {/* Subtle signal bars radiating horizontally inside central ring */}
      <line x1="176" y1="192" x2="176" y2="192" stroke="#2454D8" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="173" y1="186" x2="173" y2="198" stroke="#2454D8" strokeWidth="2" strokeLinecap="round" />
      <line x1="207" y1="186" x2="207" y2="198" stroke="#C94A17" strokeWidth="2" strokeLinecap="round" />

      {/* Crisp typographic stage labels */}
      <text x="86" y="206" textAnchor="end" fill="#52504B" fontSize="11" fontWeight="600">
        Vision
      </text>
      <text x="142" y="84" textAnchor="end" fill="#52504B" fontSize="11" fontWeight="600">
        Prism
      </text>
      <text x="238" y="84" textAnchor="start" fill="#52504B" fontSize="11" fontWeight="600">
        105B
      </text>
      <text x="294" y="206" textAnchor="start" fill="#52504B" fontSize="11" fontWeight="600">
        Voice
      </text>
      <text x="190" y="342" textAnchor="middle" fill="#141413" fontSize="12" fontWeight="600">
        5 Dynamic Personas
      </text>
      <text x="190" y="360" textAnchor="middle" fill="#6F6C65" fontSize="10.5">
        Ingest · Route · Reason · Speak
      </text>
    </svg>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M12 16V4m0 0-4 4m4-4 4 4" />
      <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

export function FileDocIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </svg>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

export function VolumeOffIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="m22 9-6 6M16 9l6 6" />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M7 4v16l13-8-13-8z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function StopIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M12 5v14m-6-6 6 6 6-6" />
    </svg>
  );
}

export function EyeScanIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M6 12s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4z" />
      <circle cx="12" cy="12" r="1.5" />
    </svg>
  );
}

export function RouteIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <path d="M8.5 18H13a3 3 0 0 0 3-3V8.5" />
    </svg>
  );
}

export function SparkReasonIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M12 3c.5 4.2 3.8 7.5 8 8-4.2.5-7.5 3.8-8 8-.5-4.2-3.8-7.5-8-8 4.2-.5 7.5-3.8 8-8z" />
    </svg>
  );
}

export function ShieldCheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M12 3 4 6v6c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V6l-8-3z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <path d="m5 12 5 5L20 7" />
    </svg>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...base} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}
