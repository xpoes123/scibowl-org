// Temporary: three type-only options for the /tournaments list, chosen with ?design=1, 2 or 3.
export type TypeOption = "1" | "2" | "3";

export function parseTypeOption(value: string | null): TypeOption | null {
  return value === "1" || value === "2" || value === "3" ? value : null;
}

/** The switcher belongs on previews and local builds, never on the production domain. */
export function showTypeSwitcher(): boolean {
  const { hostname } = window.location;
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".vercel.app");
}
