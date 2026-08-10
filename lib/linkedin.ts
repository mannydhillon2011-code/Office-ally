/**
 * LinkedIn does not allow third-party apps to auto-send connection
 * requests or scrape profiles — doing so risks account bans and violates
 * their Terms of Service. Instead we build a prefilled LinkedIn people-search
 * URL so the user can find and connect with the contact themselves in one click.
 */
export function linkedinSearchUrl(name: string, company?: string | null) {
  const query = [name, company].filter(Boolean).join(" ");
  const params = new URLSearchParams({ keywords: query });
  return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
}
