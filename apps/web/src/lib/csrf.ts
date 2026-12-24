import { serverEnv } from "./env";

export function validateSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");

  if (origin && origin !== serverEnv.WEB_ORIGIN) return false;
  if (fetchSite && fetchSite !== "same-origin") return false;
  return Boolean(origin || fetchSite);
}
