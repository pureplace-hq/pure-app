const SIZE = 480;

/**
 * Crops a picture to a small square. pure publishes the profile picture as it is, so this also
 * drops details stored in the original, such as where it was taken.
 */
export async function squareAvatar(file: File): Promise<File> {
	const image = await createImageBitmap(file).catch(() => {
		throw new Error("Couldn't read that picture.");
	});
	const side = Math.min(image.width, image.height);
	const size = Math.min(side, SIZE);
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	canvas
		.getContext('2d')!
		.drawImage(
			image,
			(image.width - side) / 2,
			(image.height - side) / 2,
			side,
			side,
			0,
			0,
			size,
			size
		);
	image.close();

	// PNG keeps transparent backgrounds
	const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
	const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));
	if (!blob) throw new Error("Couldn't read that picture.");
	return new File([blob], type === 'image/png' ? 'avatar.png' : 'avatar.jpg', { type });
}
