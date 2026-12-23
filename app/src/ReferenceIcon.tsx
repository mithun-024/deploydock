const paths = {
  plus: "M12 4v16M4 12h16",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  chev: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6",
  branch:
    "M6 3v12m12-6c0 6-12 3-12 8M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  list: "M3 5h18M3 12h18M3 19h18",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  redo: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  play: "M6 4l13 8-13 8z",
  pause: "M8 5v14M16 5v14",
  logs: "M3 5l7 7-7 7m10-1h8",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Mark() {
  return (
    <span className="mark">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path fill="#94b5ff" d="M1 21 12 2l11 19h-5L12 11l-6 10z" />
        <circle cx="12" cy="19" r="2" fill="#94b5ff" />
      </svg>
    </span>
  );
}
