export function tiep(path?: string | null) {
  if (
    typeof path === "string" &&
    /^\/dashboard(?:[/?#]|$)/.test(path) &&
    !/[\\\s]/.test(path)
  ) {
    const url = new URL(path, "https://local.invalid");
    if (/^\/dashboard(?:\/|$)/.test(url.pathname))
      return url.pathname + url.search + url.hash;
  }
  return "/dashboard";
}
