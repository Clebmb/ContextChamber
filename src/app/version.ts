/**
 * version — what this build calls itself, and where it comes from.
 *
 * The number lives here and in `package.json`; the check script asserts they
 * agree, because a version an updater reports while the package says something
 * else is worse than no updater.
 */

export const VERSION = '0.9.0';

/** The repository the updater asks about. */
export const REPO = 'Clebmb/ContextChamber';

export const REPO_URL = `https://github.com/${REPO}`;

/** Releases endpoint — the one thing we read from GitHub without a token. */
export const LATEST_RELEASE = `https://api.github.com/repos/${REPO}/releases/latest`;
export const TAGS = `https://api.github.com/repos/${REPO}/tags`;
