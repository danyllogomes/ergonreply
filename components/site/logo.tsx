/**
 * The Tessera symbol: a square split in two pieces. The lower one, in red, has
 * a tooth that enters the upper one: the keyword fitting the rule.
 *
 * Built on the identity's grid (u = a tenth of the side, here 10): outer
 * corners of radius 1.4 u, cut at 6 u from the top, a tooth 3 u wide and 2 u
 * tall on the axis, 0.7 u of clearance between the pieces. Under 32 px the
 * reduced version opens the clearance to 1.1 u and widens the tooth to 4 u, so
 * the fit still reads in a favicon.
 */
const NORMAL = {
  top: "M14 0H86A14 14 0 0 1 100 14V56.5H72V36.5H28V56.5H0V14A14 14 0 0 1 14 0Z",
  bottom: "M0 63.5H35V43.5H65V63.5H100V86A14 14 0 0 1 86 100H14A14 14 0 0 1 0 86Z",
};
const REDUCED = {
  top: "M14 0H86A14 14 0 0 1 100 14V54.5H81V34.5H19V54.5H0V14A14 14 0 0 1 14 0Z",
  bottom: "M0 65.5H30V45.5H70V65.5H100V86A14 14 0 0 1 86 100H14A14 14 0 0 1 0 86Z",
};

export const LOGO_VIEWBOX = "0 0 100 100";
export const LOGO_PATHS = { normal: NORMAL, reduced: REDUCED };

/**
 * The upper piece takes the text colour and the lower one the accent, so on a
 * light ground it is the positive version (basalt and Pompeian red) and on a
 * dark one the negative (marble and cinnabar) with no extra work. `mono`
 * draws both pieces in the text colour, for one-colour uses.
 */
export function LogoMark({
  className,
  reduced = false,
  mono = false,
}: {
  className?: string;
  /** Use under 32 px. */
  reduced?: boolean;
  mono?: boolean;
}) {
  const paths = reduced ? REDUCED : NORMAL;
  return (
    <svg viewBox={LOGO_VIEWBOX} aria-hidden="true" className={className}>
      <path d={paths.top} fill="currentColor" />
      <path d={paths.bottom} fill={mono ? "currentColor" : "var(--color-accent, #a5321f)"} />
    </svg>
  );
}

/** The logotype without "by Ergon": inside the product and in small spaces. */
/** The signature under the logotype: Tessera is a product by Ergon. */
export function ByErgon() {
  return <span className="wordmark-by">by Ergon</span>;
}

export function Logotype({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.38em] ${className}`}>
      <LogoMark className="h-[1.28em] w-[1.28em] shrink-0" />
      <span className="flex flex-col">
        <span className="font-[640] lowercase leading-none tracking-[-0.03em]">tessera</span>
        <ByErgon />
      </span>
    </span>
  );
}
