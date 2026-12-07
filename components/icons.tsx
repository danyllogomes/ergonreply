/**
 * Line icons for the dashboard, on the identity's grid: 24 px, a 1.5 px
 * stroke, round ends and joins. Where the identity has the icon (marca/icones,
 * copied to public/brand/icones) the paths are its paths. The navigation icons carry one detail in red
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
  <Icon {...p}><rect x="4" y="2.75" width="16" height="18.5" rx="2" /><path d="M7.5 7h9" /><A d="M8 17.5v-3M12 17.5v-6M16 17.5v-4.5" /></Icon>
);
export const InboxIcon = (p: IconProps) => (
  <Icon {...p}><path d="M3 13.5v4.75a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V13.5M3 13.5L5.25 8M21 13.5L18.75 8" /><path d="M3 13.5h4.75l1.25 2.5h6l1.25-2.5H21" /><A d="M12 3v8.25M9.25 8.5L12 11.25l2.75-2.75" /></Icon>
);
export const CommentIcon = (p: IconProps) => (
  <Icon {...p}><path d="M5.25 3.75h13.5a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H9.5l-4.75 4v-4a2 2 0 0 1-1.5-1.95V5.75a2 2 0 0 1 2-2z" /><A d="M8 10h8" /></Icon>
);
export const MegaphoneIcon = (p: IconProps) => (
  <Icon {...p}><rect x="2.75" y="6.75" width="18.5" height="10.5" rx="2.25" /><path d="M6.5 12h5" /><A d="M15.25 9.25v5.5M14 9.25h2.5M14 14.75h2.5" /></Icon>
);
export const ListIcon = (p: IconProps) => (
  <Icon {...p}><path d="M9.5 6h11M9.5 12h11M9.5 18h11" /><A d="M3.25 6l1.25 1.25L6.75 5M3.25 12l1.25 1.25L6.75 11M3.25 18l1.25 1.25L6.75 17" /></Icon>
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
  <Icon {...p}><path d="M3.25 20.75h17.5" /><path d="M5.5 17.25v-4M10 17.25V8.5M14.5 17.25v-6" /><A d="M19 17.25V4.75" /></Icon>
);
export const SparkIcon = (p: IconProps) => (
  <Icon {...p}><rect x="2.75" y="3.75" width="7.5" height="7.5" rx="1.75" /><rect x="13.75" y="12.75" width="7.5" height="7.5" rx="1.75" /><A d="M6.5 11.25v3.5a2 2 0 0 0 2 2h5.25M11.5 14.5l2.25 2.25L11.5 19" /></Icon>
);
