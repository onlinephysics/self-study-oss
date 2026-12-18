// Official "Chamfered Fold" mark (self_study_oss_ai_studio_build_specification.md §4).
// Keep this SVG exact. fill="currentColor" adapts to light/dark themes.
export function Logo({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label="Self Study OSS"
      className={className}
    >
      <path
        d="M 13 7 H 31 V 13 H 15.2 V 17.3 L 21.1 23.2 H 13 L 9 19.2 V 11 L 13 7 Z"
        fill="currentColor"
      />
      <path
        d="M 27 33 H 9 V 27 H 24.8 V 22.7 L 18.9 16.8 H 27 L 31 20.8 V 29 L 27 33 Z"
        fill="currentColor"
      />
    </svg>
  );
}
