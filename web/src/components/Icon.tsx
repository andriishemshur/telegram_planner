/**
 * A small stroked icon set, inline so there's no network cost and no external
 * asset to theme. Everything draws in `currentColor`, which is what lets the
 * grayscale palette control them — emoji couldn't be tinted, and rendered
 * differently on every OS.
 */
export type IconName =
  | 'home'
  | 'inbox'
  | 'check'
  | 'folder'
  | 'settings'
  | 'bolt'
  | 'chevron'
  | 'flame'
  | 'alert';

const PATHS: Record<IconName, string> = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5',
  inbox: 'M3 13h4l1.5 3h7L17 13h4M3 13l2.5-8h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  check: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM8.5 12l2.5 2.5 4.5-5',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2.5h6a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.1a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9 2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.5 1z',
  bolt: 'M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12z',
  chevron: 'm9 5 7 7-7 7',
  flame: 'M12 23a7 7 0 0 0 7-7c0-2.1-1-4-3-5.6-.4 1.4-1.4 2.1-2.4 2.1 1-3.1-1-6.1-4.1-7.5.6 3-1 4.6-2.5 6.1A7.4 7.4 0 0 0 5 16a7 7 0 0 0 7 7z',
  alert: 'M12 8v5m0 3.5v.5M10.3 3.9 2.6 17.2A1.6 1.6 0 0 0 4 19.6h16a1.6 1.6 0 0 0 1.4-2.4L13.7 3.9a1.6 1.6 0 0 0-2.8 0z',
};

/** Icons that read better filled than stroked. */
const FILLED: Partial<Record<IconName, boolean>> = { bolt: true, flame: true };

export function Icon({
  name,
  size = 20,
  className = '',
  strokeWidth = 1.7,
}: {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const filled = FILLED[name] ?? false;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 0 : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
