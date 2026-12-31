<script lang="ts">
	import RepoImage from './RepoImage.svelte';
	import type { Photo } from '$lib/photos';
	import type { Repo } from '$lib/providers/types';

	let { repo, photo, natural = false }: { repo: Repo; photo: Photo; natural?: boolean } = $props();
</script>

{#if photo.source.kind === 'new'}
	<img class:natural src={photo.source.preview} alt={photo.name} />
{:else}
	<RepoImage {repo} path={photo.source.path} alt={photo.name} {natural} />
{/if}

<style>
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.natural {
		width: auto;
		height: auto;
		max-height: 80vh;
		margin: 0 auto;
	}
</style>
