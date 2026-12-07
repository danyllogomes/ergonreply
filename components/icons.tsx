/**
 * Line icons for the dashboard, on the identity's grid: 24 px, a 1.5 px
 * stroke, round ends and joins. The navigation icons carry one detail in red
 * (the `A` paths), and that detail is always the part that acts: the arrow
 * that delivers, the line of a comment, the bar that stands out.
 */

type IconProps = { className?: string };

function Icon({ className = "h-[18px] w-[18px]", children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

/** The one detail in the accent colour. */
const A = (props: React.SVGProps<SVGPathElement>) => <path {...props} className="stroke-accent" />;

export const HomeIcon = (p: IconProps) => (
  <Icon {...p}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /><A d="M10 20v-6h4v6" /></Icon>
);
export const ChartIcon = (p: IconProps) => (
  <Icon {...p}><rect x="4" y="3" width="16" height="18" rx="2.5" /><path d="M8 7.5h8" /><path d="M8.5 17v-3" /><A d="M12 17v-5.5" /><path d="M15.5 17v-2" /></Icon>
);
export const InboxIcon = (p: IconProps) => (
  <Icon {...p}><path d="M3 13.5h5l1.5 3h5l1.5-3h5" /><path d="M6 8 3 13.5V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4.5L18 8" /><A d="M12 3v8" /><A d="m8.8 8 3.2 3.2L15.2 8" /></Icon>
);
export const CommentIcon = (p: IconProps) => (
  <Icon {...p}><path d="M6 4.5h12a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2H9.5L5 19.5V16a1 1 0 0 1-1-1V6.5a2 2 0 0 1 2-2Z" /><A d="M8.5 10.2h7" /></Icon>
);
export const MegaphoneIcon = (p: IconProps) => (
  <Icon {...p}><rect x="2.5" y="6.5" width="19" height="11" rx="3" /><path d="M6.5 12h5" /><A d="M16 9.5v5" /><A d="M14.6 9.5h2.8" /><A d="M14.6 14.5h2.8" /></Icon>
);
export const ListIcon = (p: IconProps) => (
  <Icon {...p}><path d="M10 6h11" /><path d="M10 12h11" /><path d="M10 18h11" /><A d="m3 6 1.3 1.3L6.6 5" /><A d="m3 12 1.3 1.3L6.6 11" /><A d="m3 18 1.3 1.3L6.6 17" /></Icon>
);
export const GearIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></Icon>
);
export const PlugIcon = (p: IconProps) => (
  <Icon {...p}><path d="M9 3v5M15 3v5" /><path d="M6 8h12v3a6 6 0 0 1-12 0V8Z" /><path d="M12 17v4" /></Icon>
);
export const TargetIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><A d="M12 12h.01" /></Icon>
);
export const FunnelIcon = (p: IconProps) => (
  <Icon {...p}><path d="M3.5 4.5h17l-6.5 8v6l-4 1.5v-7.5l-6.5-8Z" /><A d="M7 8.5h10" /></Icon>
);
export const BulbIcon = (p: IconProps) => (
  <Icon {...p}><path d="M9 17.5h6" /><path d="M10 20.5h4" /><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3.5Z" /><A d="M12 8v3" /></Icon>
);
export const PulseIcon = (p: IconProps) => (
  <Icon {...p}><path d="M2 12h4l3-8" /><A d="m9 4 4 16" /><path d="m13 20 3-8h6" /></Icon>
);
export const SendIcon = (p: IconProps) => (
  <Icon {...p}><path d="M21 3 10 14" /><path d="M21 3 14 21l-4-7-7-4 18-7Z" /></Icon>
);
export const SkipIcon = (p: IconProps) => (
  <Icon {...p}><path d="M5 5v14l10-7L5 5Z" /><path d="M19 5v14" /></Icon>
);
export const AlertIcon = (p: IconProps) => (
  <Icon {...p}><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4" /><path d="M12 17h.01" /></Icon>
);
export const CursorIcon = (p: IconProps) => (
  <Icon {...p}><path d="M5 3l14 7-6 2-2 6L5 3Z" /></Icon>
);
export const PercentIcon = (p: IconProps) => (
  <Icon {...p}><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></Icon>
);
export const BackIcon = (p: IconProps) => (
  <Icon {...p}><path d="M15 5l-7 7 7 7" /></Icon>
);
export const MenuIcon = (p: IconProps) => (
  <Icon {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
);
export const UsersIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></Icon>
);
export const HeartIcon = (p: IconProps) => (
  <Icon {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></Icon>
);
export const EyeIcon = (p: IconProps) => (
  <Icon {...p}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Icon>
);
export const BookmarkIcon = (p: IconProps) => (
  <Icon {...p}><path d="M6 3h12v18l-6-4-6 4V3Z" /></Icon>
);
export const FlameIcon = (p: IconProps) => (
  <Icon {...p}><path d="M3 20.5h18" /><path d="M5.5 17v-4" /><path d="M10 17V9" /><path d="M14.5 17v-6" /><A d="M19 17V4" /></Icon>
);
export const SparkIcon = (p: IconProps) => (
  <Icon {...p}><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /><A d="M6.5 10v4.5a3 3 0 0 0 3 3H14" /><A d="m11.6 15.1 2.4 2.4-2.4 2.4" /></Icon>
);
