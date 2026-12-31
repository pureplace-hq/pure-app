import { isDay, type SavedPost } from './site';

/** A photo in the post editor. */
export interface Photo {
	id: string;
	name: string;
	caption: string;
	source:
		| { kind: 'new'; file: File; preview: string }
		/** Already in the repo. `index` is its place in the post. */
		| { kind: 'saved'; path: string; index: number; day: string };
}

/** One day of a journal post. */
export interface Day {
	id: string;
	/** YYYY-MM-DD */
	date: string;
	photos: Photo[];
}

/** Reads the chosen photos and clears the input, so the same file can be picked again. */
export function takePhotos(input: HTMLInputElement): Photo[] {
	const files = [...(input.files ?? [])].filter((file) => file.type.startsWith('image/'));
	input.value = '';
	return files.map((file) => ({
		id: crypto.randomUUID(),
		name: file.name,
		caption: '',
		source: { kind: 'new', file, preview: URL.createObjectURL(file) }
	}));
}

export function discardPhotos(photos: Photo[]) {
	for (const { source } of photos) {
		if (source.kind === 'new') URL.revokeObjectURL(source.preview);
	}
}

/** Lists a saved post's photos. A photo's day is its folder, or the post's date if that isn't a date. */
export function savedPhotos(post: SavedPost): (Photo & { source: { kind: 'saved' } })[] {
	return post.images.map(({ path, caption }, index) => {
		const parts = path.split('/');
		const folder = parts[parts.length - 2] ?? '';
		return {
			id: crypto.randomUUID(),
			name: parts[parts.length - 1],
			caption: caption ?? '',
			source: {
				kind: 'saved',
				path,
				index,
				day: isDay(folder) ? folder : post.timestamp.slice(0, 10)
			}
		};
	});
}

/** Groups a saved post's photos into days, earliest first. */
export function savedDays(post: SavedPost): Day[] {
	const days = new Map<string, Day>();
	for (const photo of savedPhotos(post)) {
		const { day } = photo.source;
		if (!days.has(day)) days.set(day, newDay(day));
		days.get(day)!.photos.push(photo);
	}
	return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function newDay(date: string): Day {
	return { id: crypto.randomUUID(), date, photos: [] };
}

export function toBase64(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
		reader.onerror = () => reject(new Error(`Couldn't read ${file.name}.`));
		reader.readAsDataURL(file);
	});
}
