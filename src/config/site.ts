export interface SiteConfig {
  readonly id: string;
  readonly name: string;
  readonly defaultSiteUrl: string;
  readonly authorName: string;
  readonly contactEmail: string;
  readonly githubUrl: string;
  readonly themeColor: string;
  readonly cookiePrefix: string;
}

/**
 * Single source of truth for site branding and defaults.
 * Edit this file first when creating a new site from mauc-starter.
 */
export const SITE_CONFIG: SiteConfig = {
  id: "mauc-starter",
  name: "mauc-starter",
  defaultSiteUrl: "https://example.com",
  authorName: "Your Name",
  contactEmail: "hello@example.com",
  githubUrl: "https://github.com/Tmauc/mauc-starter",
  themeColor: "#f8f8f6",
  cookiePrefix: "mauc_starter",
};
