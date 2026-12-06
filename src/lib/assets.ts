import obsidianBackdrop from '../assets/images/everydayos_obsidian_backdrop_1796530602869.jpg';
import defaultUserAvatar from '../assets/images/avatar_user_primary_1796527140945.jpg';
import defaultOwnerAvatar from '../assets/images/avatar_admin_owner_1796527141208.jpg';
import type { UserRole } from '../types/everyday';

export { obsidianBackdrop, defaultUserAvatar, defaultOwnerAvatar };

export function resolveAvatarUrl(avatarUrl: string | null | undefined, role?: UserRole): string {
  if (!avatarUrl || avatarUrl === '/src/assets/images/avatar_user_primary_1796527140945.jpg') {
    return role === 'super_admin' ? defaultOwnerAvatar : defaultUserAvatar;
  }
  if (avatarUrl === '/src/assets/images/avatar_admin_owner_1796527141208.jpg') {
    return defaultOwnerAvatar;
  }
  return avatarUrl;
}
