import type { GlyphId } from '../../shared/cipherEngine';

interface GlyphIconProps {
  id: GlyphId;
  size?: number;
  color?: string;
}

export function GlyphIcon({ id, size = 26, color = 'currentColor' }: GlyphIconProps) {
  switch (id) {
    case 1:
      // Circle (Weight 1)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7.5" stroke={color} strokeWidth="2.1" />
        </svg>
      );
    case 2:
      // Triangle (Weight 2)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <polygon
            points="12,4.5 19.5,18.5 4.5,18.5"
            stroke={color}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 3:
      // Diamond (Weight 3)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <polygon
            points="12,3.5 20.5,12 12,20.5 3.5,12"
            stroke={color}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 4:
      // Hexagon (Weight 4)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <polygon
            points="12,3.5 19.2,7.7 19.2,16.3 12,20.5 4.8,16.3 4.8,7.7"
            stroke={color}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 5:
      // Cross (Weight 5)
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 4.5V19.5M4.5 12H19.5"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
