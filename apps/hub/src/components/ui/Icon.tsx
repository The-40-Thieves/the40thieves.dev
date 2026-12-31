import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';

// Label the control or link itself. Its decorative SVG never adds to its accessible name.
export function Icon({
  icon,
  size = 16,
  className,
}: {
  icon: IconSvgElement;
  size?: number;
  className?: string;
}) {
  return (
    <HugeiconsIcon
      className={className ? 'ui-icon ' + className : 'ui-icon'}
      icon={icon}
      size={size}
      strokeWidth={size < 20 ? 1.5 : 1.75}
      absoluteStrokeWidth
      aria-hidden="true"
    />
  );
}
