<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from './Icon.svelte';
	import RepoImage from './RepoImage.svelte';
	import { formatDate, groupBySection, type SavedPost } from '$lib/site';
	import type { Repo } from '$lib/providers/types';

	let {
		repo,
		post,
		sections = false
	}: { repo: Repo; post: SavedPost; sections?: boolean } = $props();

	const groups = $derived(
		sections ? groupBySection(post.images) : [{ heading: '', images: post.images }]
	);
</script>

<article>
	<div class="heading">
		<div>
			{#if post.title}<h2>{post.title}</h2>{/if}
			<p class="muted">{formatDate(post.timestamp)}</p>
		</div>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the rule misses resolve() with a query -->
		<a
			class="icon-button"
			href="{resolve('/edit-post')}?post={post.index}"
			aria-label="Edit {post.title || 'post'}"
		>
			<Icon name="edit" size={20} />
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</div>

	{#each groups as group (group.heading)}
		{#if group.heading}<h3>{group.heading}</h3>{/if}
		{#each group.images as image, i (i)}
			<figure>
				{#if sections && image.caption}<figcaption class="above">{image.caption}</figcaption>{/if}
				<RepoImage {repo} path={image.path} alt={image.caption || post.title || 'Photo'} natural />
				{#if !sections && image.caption}<figcaption>{image.caption}</figcaption>{/if}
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

	.heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px;
	}

	.heading div {
		min-width: 0;
	}

	.heading a {
		flex: none;
		margin: -4px -12px 0 0;
	}

	/* Heading sizes match pure's journal template on phones. */
	h2 {
		font-size: 28px;
		line-height: 1.2;
	}

	h3 {
		margin-top: 20px;
		font-size: 20px;
		font-weight: 600;
		line-height: 1.3;
	}

	.heading p {
		margin-top: 4px;
		font-size: 14px;
	}

	figcaption {
		padding-top: 8px;
	}

	/* Closer to its own photo than to the one before. */
	figcaption.above {
		padding-top: 4px;
		padding-bottom: 8px;
	}
</style>
