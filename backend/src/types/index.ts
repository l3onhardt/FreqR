/**
 * Shared TypeScript Types
 *
 * Common types and interfaces used across the application.
 */

/**
 * Public user data (excludes password hash)
 */
export interface UserPublic {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
}

/**
 * User data with authentication token
 */
export interface UserWithToken extends UserPublic {
  token: string;
}
