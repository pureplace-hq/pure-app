<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '$lib/components/Icon.svelte';
	import PostView from '$lib/components/PostView.svelte';
	import RepoImage from '$lib/components/RepoImage.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { getProvider } from '$lib/providers';
	import type { Pipeline, Repo } from '$lib/providers/types';
	import { errorText, getSelectedRepo, getToken, isExpired, logout } from '$lib/session';
	import { parseSite, type SavedPost, type Site } from '$lib/site';

	const BUILD_CHECK_MS = 8000;
	const FINISHED = ['success', 'failed', 'canceled', 'skipped', 'manual'];

	let repo = $state.raw<Repo | null>(null);
	let site = $state.raw<Site | null>(null);
	let pagesUrl = $state<string | null>(null);
	let pipeline = $state.raw<Pipeline | null>(null);
	let openPost = $state.raw<SavedPost | null>(null);
	let dialog = $state<HTMLDialogElement>();
	let error = $state('');

	let timer: ReturnType<typeof setTimeout>;
	let active = true;

	const publishing = $derived(!!pipeline && !FINISHED.includes(pipeline.status));
	const siteUrl = $derived.by(() => {
		const root = site?.baseUrl ?? pagesUrl;
		if (!root || !/^https?:\/\//.test(root)) return null;
		return `${root.replace(/\/+$/, '')}/${site?.prefix ? `${site.prefix}/` : ''}`;
	});

	onMount(() => {
		repo = getSelectedRepo();
		if (!getToken()) goto(resolve('/'));
		else if (!repo) goto(resolve('/repos'));
		else {
			load();
			checkBuild();
		}
		return () => {
			active = false;
			clearTimeout(timer);
		};
	});

	async function load() {
		if (!repo) return;
		error = '';
		try {
			const file = await getProvider('gitlab').getFile(
				getToken() ?? '',
				repo.id,
				'pure.yml',
				repo.default_branch
			);
			site = parseSite(file.text);
		} catch (err) {
			if (isExpired(err)) return logout();
			error = errorText(err);
		}
	}

	async function checkBuild() {
		if (!repo) return;
		const token = getToken() ?? '';
		const provider = getProvider('gitlab');
		try {
			pipeline = await provider.getLatestPipeline(token, repo.id, repo.default_branch);
			pagesUrl = await provider.getSiteUrl(token, repo.id);
		} catch (err) {
			// Posts still work without this, so it isn't worth an error on screen.
			console.error('Could not check the build:', err);
		}
		if (active && publishing) timer = setTimeout(checkBuild, BUILD_CHECK_MS);
	}

	function show(post: SavedPost) {
		openPost = post;
		dialog?.showModal();
	}
</script>

<TopBar title={site?.name ?? repo?.name ?? ''}>
	{#snippet left()}
		<a class="icon-button" href={resolve('/repos')} aria-label="Back to sites"
			><Icon name="back" /></a
		>
	{/snippet}
	{#snippet right()}
		{#if site}
			<a class="icon-button" href={resolve('/settings')} aria-label="Settings">
				<Icon name="settings" />
			</a>
			<a class="icon-button" href={resolve('/new-post')} aria-label="New post"
				><Icon name="plus" /></a
			>
		{/if}
	{/snippet}
</TopBar>

{#if error}
	<main class="center">
		<p class="error" role="alert">{error}</p>
		<button class="button quiet" onclick={load}>Retry</button>
	</main>
{:else if !repo || !site}
	<main class="center"><Spinner /></main>
{:else}
	<section class="profile">
		<div class="avatar">
			{#if site.avatar}<RepoImage {repo} path={site.avatar} />{/if}
		</div>
		<div class="info">
			<p><strong>{site.posts.length}</strong> {site.posts.length === 1 ? 'post' : 'posts'}</p>
			{#if siteUrl}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="live" href={siteUrl} target="_blank" rel="noopener">
					<span>{siteUrl.replace(/^https?:\/\/|\/$/g, '')}</span>
					<Icon name="link" size={16} />
				</a>
			{/if}
			{#if publishing}
				<p class="muted" role="status">Publishing…</p>
			{:else if pipeline?.status === 'failed'}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="error" href={pipeline.web_url} target="_blank" rel="noopener">
					Couldn't publish. See why on GitLab
				</a>
			{/if}
		</div>
	</section>

	{#if site.posts.length === 0}
		<main class="center">
			<p class="muted">No posts yet</p>
			<a class="button" href={resolve('/new-post')}>New post</a>
		</main>
	{:else if site.template === 'journal'}
		<main class="feed">
			{#each site.posts as post, i (i)}
				<PostView {repo} {post} sections />
			{/each}
		</main>
	{:else}
		<main class="grid">
			{#each site.posts as post, i (i)}
				<button onclick={() => show(post)} aria-label={post.title || `Post ${i + 1}`}>
					{#if post.images[0]}<RepoImage {repo} path={post.images[0].path} />{/if}
					{#if post.images.length > 1}
						<span class="many"><Icon name="stack" size={18} /></span>
					{/if}
				</button>
			{/each}
		</main>
	{/if}

	<dialog bind:this={dialog} onclose={() => (openPost = null)} aria-label="Post">
		{#if openPost}
			<div class="close">
				<button class="icon-button" onclick={() => dialog?.close()} aria-label="Close">
					<Icon name="close" />
				</button>
			</div>
			<PostView {repo} post={openPost} />
		{/if}
	</dialog>
{/if}

<style>
	.profile {
		display: flex;
		align-items: center;
		gap: 20px;
		padding: 20px 16px;
	}

	.avatar {
		flex: none;
		width: 80px;
		height: 80px;
		overflow: hidden;
		border-radius: 50%;
		background: var(--surface);
	}

	.info {
		min-width: 0;
	}

	.live {
		display: flex;
		align-items: center;
		gap: 4px;
		color: var(--link);
	}

	.live span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 2px;
	}

	.grid button {
		position: relative;
		aspect-ratio: 1;
		overflow: hidden;
		background: var(--surface);
	}

	.grid button:focus-visible {
		outline-offset: -3px;
	}

	.many {
		position: absolute;
		top: 6px;
		right: 6px;
		color: #fff;
		filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.7));
	}

	.many :global(svg) {
		display: block;
	}

	.feed > :global(article) {
		border-top: 1px solid var(--line);
	}

	dialog {
		width: 100%;
		max-width: 600px;
		height: 100dvh;
		max-height: none;
		margin: 0 auto;
		padding: 0;
		border: 0;
		background: var(--bg);
		color: var(--text);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.6);
	}

	.close {
		position: sticky;
		top: 0;
		z-index: 1;
		padding: 4px;
		background: var(--bg);
	}
</style>
