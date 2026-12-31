import { getProvider } from '$lib/providers';
import type { Repo } from '$lib/providers/types';

const cache = new Map<string, Promise<string>>();

/** Forgets loaded photos, for when a path may now hold a different one. */
export function forgetImages() {
	cache.clear();
}

/** Loads a photo from the repo as an object URL. Private repos need the token, so a plain src won't do. */
export function loadImage(token: string, repo: Repo, path: string): Promise<string> {
	const cleanPath = path.replace(/^(\.?\/)+/, '');
	const key = `${repo.id}:${cleanPath}`;
	let url = cache.get(key);
	if (!url) {
		url = getProvider('gitlab')
			.getRawFile(token, repo.id, cleanPath, repo.default_branch)
			.then((blob) => {
				// Browsers only show an SVG when its type is set.
				const isSvg = cleanPath.toLowerCase().endsWith('.svg');
				return URL.createObjectURL(isSvg ? new Blob([blob], { type: 'image/svg+xml' }) : blob);
			});
		url.catch(() => cache.delete(key));
		cache.set(key, url);
	}
	return url;
}
