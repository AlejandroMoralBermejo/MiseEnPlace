// What both sides need to know about uploaded images. Reusable: nothing here is about shopping.

export const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageMime = (typeof IMAGE_MIMES)[number];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const uploadUrl = (id: string) => `/api/uploads/${encodeURIComponent(id)}`;
