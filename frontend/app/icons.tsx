const paths = {
  package: "M12 22 3.5 17V7L12 2l8.5 5v10L12 22Zm0 0V12m8.5-5L12 12 3.5 7m4.3-2.5 8.5 5",
  tag: "M2 3h8l11 11-7 7L2 9V3Zm5 4h.01",
  lock: "M5 11h14v10H5V11Zm3 0V7a4 4 0 1 1 8 0v4",
  printer: "M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6v-7Z",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff: "m3 3 18 18M10 5a12 12 0 0 1 2 0c6 0 10 7 10 7a18 18 0 0 1-3 4M6 6a18 18 0 0 0-4 6s4 7 10 7a10 10 0 0 0 5-1",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 4 5 5-5 5m5-5H9",
  plus: "M5 12h14m-7-7v14",
  search: "M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2.3 5.7L21 21",
  previous: "m15 18-6-6 6-6",
  next: "m9 18 6-6-6-6",
  close: "m18 6-12 12M6 6l12 12",
  alert: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-5v6m0 4h.01",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
