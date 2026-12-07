const paths = {
  package: "M12 22 3.5 17V7L12 2l8.5 5v10L12 22Zm0 0V12m8.5-5L12 12 3.5 7m4.3-2.5 8.5 5",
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
