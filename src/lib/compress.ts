const QUALITY = 0.8;
const SETTING = 'photo_size';

// Others are left alone: they can be animated or have transparent parts.
const TYPES = ['image/jpeg', 'image/heic', 'image/heif'];

export type PhotoSize = 'standard' | 'high' | 'original';

/** The longest side in pixels. Originals aren't compressed. */
const MAX_SIDE = { standard: 1600, high: 2560 };

/** The size last chosen on this device. */
export function getPhotoSize(): PhotoSize {
	try {
		const size = localStorage.getItem(SETTING);
		return size === 'high' || size === 'original' ? size : 'standard';
	} catch {
		return 'standard';
	}
}

export function setPhotoSize(size: PhotoSize) {
	try {
		localStorage.setItem(SETTING, size);
	} catch {
		// Storage is blocked. It still applies to this post.
	}
}

/**
 * Makes a smaller JPEG of a photo, without details such as where it was taken.
 * Returns the original if it can't be read or wouldn't get smaller.
 */
export async function compressPhoto(file: File, size: PhotoSize): Promise<File> {
	if (size === 'original' || !TYPES.includes(file.type)) return file;
	try {
		const image = await createImageBitmap(file);
		const scale = Math.min(1, MAX_SIDE[size] / Math.max(image.width, image.height));
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(image.width * scale);
		canvas.height = Math.round(image.height * scale);
		const context = canvas.getContext('2d')!;
		context.imageSmoothingQuality = 'high';
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		image.close();

		const blob = await new Promise<Blob | null>((done) =>
			canvas.toBlob(done, 'image/jpeg', QUALITY)
		);
		if (!blob || blob.size >= file.size) return file;
		const name = /\.jpe?g$/i.test(file.name)
			? file.name
			: `${file.name.replace(/\.[^.]*$/, '')}.jpg`;
		return new File([blob], name, { type: 'image/jpeg' });
	} catch {
		return file;
	}
}
