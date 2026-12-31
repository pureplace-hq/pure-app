<script lang="ts" module>
	const icons = {
		back: 'M15 5l-7 7 7 7',
		close: 'M6 6l12 12M18 6L6 18',
		plus: 'M12 5v14M5 12h14',
		logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
		link: 'M14 5h5v5M19 5l-9 9M17 14v5H5V7h5',
		photo: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01',
		edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
		text: 'M5 7h14M5 12h14M5 17h8',
		settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5',
		stack: 'M8 8h12v12H8zM16 8V4H4v12h4'
	};

	export type IconName = keyof typeof icons;
</script>

<script lang="ts">
	let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={icons[name]} />
</svg>
