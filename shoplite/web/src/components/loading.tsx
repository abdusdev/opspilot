/** Shown while a page waits for the shop. Screen readers are told too. */
export function Loading({ children }: { children: string }) {
  return (
    <p role="status" className="loading">
      {children}
    </p>
  );
}
