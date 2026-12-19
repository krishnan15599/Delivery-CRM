/** Avatar fills from the v3 design (dark initials on a bright fill). */
const AVATAR_COLORS = ['#C8F05A', '#7CC4FF', '#B9A5FF', '#FFB570', '#7EE0C3', '#FF8F8F'];

/** Stable colour per customer, so it doesn't change when the table is sorted or paged. */
export const customerAvatarColor = (key: string): string => {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

export const customerInitials = (name: string): string =>
  (
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0] || '')
      .join('')
      .slice(0, 2) || '?'
  ).toUpperCase();
