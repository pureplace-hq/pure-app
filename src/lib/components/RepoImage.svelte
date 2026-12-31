<script lang="ts">
	import { loadImage } from '$lib/images';
	import { getToken } from '$lib/session';
	import type { Repo } from '$lib/providers/types';

	let {
		repo,
		path,
		alt = '',
		natural = false
	}: {
		repo: Repo;
		path: string;
		alt?: string;
		/** Keep the photo's own shape instead of filling the space. */
		natural?: boolean;
	} = $props();

	let src = $state<string | null>(null);
	let failed = $state(false);

	// Waits until the photo is near the screen, since these are full-size files.
	function loadWhenNear(node: HTMLElement) {
		const target = { repo, path };
		let active = true;
		src = null;
		failed = false;

		const observer = new IntersectionObserver(
			async (entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				observer.disconnect();
				try {
					const url = await loadImage(getToken() ?? '', target.repo, target.path);
					if (active) src = url;
				} catch {
					if (active) failed = true;
				}
			},
			{ rootMargin: '400px' }
		);
		observer.observe(node);

		return () => {
			active = false;
			observer.disconnect();
		};
	}
</script>

<div class="frame" class:natural class:loaded={!!src} {@attach loadWhenNear}>
	{#if src}
		<img {src} {alt} />
	{:else if failed}
		<span class="muted">Couldn't load photo</span>
	{/if}
</div>

<style>
	.frame {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		overflow: hidden;
		background: var(--surface);
		font-size: 12px;
		text-align: center;
	}

	.natural:not(.loaded) {
		aspect-ratio: 4 / 3;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.natural img {
		width: auto;
		height: auto;
		max-height: 80vh;
	}
</style>
