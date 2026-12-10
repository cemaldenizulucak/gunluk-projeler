/** The subset of the GitHub REST API user object this app uses. */
export interface GitHubUser {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  bio: string | null;
  company: string | null;
  blog: string | null;
  location: string | null;
  twitter_username: string | null;
  public_repos: number;
  public_gists: number;
  followers: number;
  following: number;
  created_at: string;
  type: 'User' | 'Organization' | string;
}

/** The subset of the GitHub REST API repository object this app uses. */
export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  fork: boolean;
  archived: boolean;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  topics?: string[];
  homepage: string | null;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
}

export interface RateLimit {
  limit: number;
  remaining: number;
  /** Unix time (ms) when the quota resets. */
  resetAt: number;
}
