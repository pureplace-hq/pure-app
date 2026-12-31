/** A photo picked for a new post. */
export interface Photo {
	id: string;
	file: File;
	preview: string;
	caption: string;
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
		file,
		preview: URL.createObjectURL(file),
		caption: ''
	}));
}

export function discardPhotos(photos: Photo[]) {
	for (const photo of photos) URL.revokeObjectURL(photo.preview);
}

export function newDay(date: string): Day {
	return { id: crypto.randomUUID(), date, photos: [] };
}
