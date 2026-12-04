export function returnTo(value) {
  if (typeof value !== "string" || !/^\/(?![\/\\])/.test(value)) return "/dashboard";
  try {
    const origin = "https://welthiq.invalid";
    const url = new URL(value, origin);
    if (url.origin !== origin || !/^\/(dashboard|reports|profile|billing|onboarding|goals|settings|account\/[^/]+|transaction\/create)\/?$/.test(url.pathname)) return "/dashboard";
    return url.pathname + url.search;
  } catch {
    return "/dashboard";
  }
}

export function signInFor(path) {
  return "/sign-in?returnTo=" + encodeURIComponent(returnTo(path));
}
