<script lang="ts">
	import RepoImage from './RepoImage.svelte';
	import { formatDate, groupBySection, type Post } from '$lib/site';
	import type { Repo } from '$lib/providers/types';

	let { repo, post, sections = false }: { repo: Repo; post: Post; sections?: boolean } = $props();

	const groups = $derived(
		sections ? groupBySection(post.images) : [{ heading: '', images: post.images }]
	);

	const formatDay = (heading: string) =>
		/^\d{4}-\d{2}-\d{2}$/.test(heading) ? formatDate(heading) : heading;
</script>

<article>
	<div class="heading">
		{#if post.title}<h2>{post.title}</h2>{/if}
		<p class="muted">{formatDate(post.timestamp)}</p>
	</div>

	{#each groups as group (group.heading)}
		{#if group.heading}<h3>{formatDay(group.heading)}</h3>{/if}
		{#each group.images as image, i (i)}
			<figure>
				<RepoImage {repo} path={image.path} alt={image.caption || post.title || 'Photo'} natural />
				{#if image.caption}<figcaption>{image.caption}</figcaption>{/if}
			</figure>
		{/each}
	{/each}
</article>

<style>
	article {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px 0 28px;
	}

	.heading,
	h3,
	figcaption {
		padding: 0 16px;
		overflow-wrap: anywhere;
	}

	h2 {
		font-size: 17px;
		line-height: 1.3;
	}

	h3 {
		margin-top: 8px;
		font-size: 15px;
	}

	.heading p {
		font-size: 13px;
	}

	figcaption {
		padding-top: 8px;
	}
</style>
