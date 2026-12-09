const paths = {
  up: <><path d="M4 16l6-6 4 4 6-6" /><path d="M15 8h5v5" /></>,
  down: <><path d="M4 8l6 6 4-4 6 6" /><path d="M15 16h5v-5" /></>,
  repeat: <><path d="M17 2l3 3-3 3" /><path d="M4 11V9a4 4 0 0 1 4-4h12" /><path d="M7 22l-3-3 3-3" /><path d="M20 13v2a4 4 0 0 1-4 4H4" /></>,
  tag: <><path d="M12 9v4" /><path d="M12 17h.01" /><path d="M10.3 3.9L2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
  plane: <path d="M10.5 13.5L3 11l1.5-1.5 8 .5 4-4a2.1 2.1 0 0 1 3 3l-4 4 .5 8L14.5 22 12 14.5" />,
  spark: <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="3" /><path d="M3 10h18" /><path d="M16 15h2" /></>,
  inflow: <><path d="M12 4v12" /><path d="M7 11l5 5 5-5" /><path d="M5 20h14" /></>,
  piggy: <><path d="M19 9c1 0 2 1 2 2.5S20 14 19 14l-1 3h-3v-2H10v2H7l-1-3c-1.5-1-2-2.5-2-4a6 6 0 0 1 6-6h4c2 0 3.5 1 4.5 2.5" /><path d="M15 9h.01" /></>,
  leaf: <><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" /><path d="M5 19l7-7" /></>,
};
export type IconName = keyof typeof paths;

export function Icon({ name, tone }: { name: IconName; tone: string }) {
  return (
    <span className={`ic ${tone}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>
    </span>
  );
}
