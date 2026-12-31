<script lang="ts" module>
	import type { Repo } from '$lib/providers/types';
	import type { Site } from '$lib/site';

	interface Entry {
		repo: Repo;
		site: Site;
	}

	// Shown right away when coming back to this page, while the list refreshes.
	const last: { entries: Entry[] } = { entries: [] };
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '$lib/components/Icon.svelte';
	import RepoImage from '$lib/components/RepoImage.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { getProvider } from '$lib/providers';
	import { ApiError } from '$lib/providers/types';
	import { errorText, getToken, isExpired, logout, openSite } from '$lib/session';
	import { parseSite } from '$lib/site';

	let entries = $state.raw<Entry[]>(last.entries);
	let loading = $state(true);
	let error = $state('');

	onMount(() => {
		if (getToken()) load();
		else goto(resolve('/'));
	});

	async function load() {
		const token = getToken() ?? '';
		loading = true;
		error = '';

		try {
			const repos = await getProvider('gitlab').listRepos(token);
			const found: (Entry | null)[] = repos.map(() => null);
			let unchecked = 0;
			let next = 0;

			// A repo is a site if it has a pure.yml. Checks a few repos at a time.
			async function check() {
				while (next < repos.length) {
					const i = next++;
					const repo = repos[i];
					try {
						const file = await getProvider('gitlab').getFile(
							token,
							repo.id,
							'pure.yml',
							repo.default_branch
						);
						found[i] = { repo, site: parseSite(file.text) };
						if (last.entries.length === 0) entries = found.filter((entry) => entry !== null);
					} catch (err) {
						if (isExpired(err)) throw err;
						// 403 and 404: no pure.yml, or the repo's files aren't open to this user
						if (!(err instanceof ApiError && [403, 404].includes(err.status))) unchecked++;
					}
				}
			}
			await Promise.all(Array.from({ length: 8 }, check));

			entries = found.filter((entry) => entry !== null);
			last.entries = entries;
			if (unchecked > 0) error = "Some sites couldn't be loaded.";
		} catch (err) {
			if (isExpired(err)) return logout();
			error = errorText(err);
		}
		loading = false;
	}

	const cover = ({ site }: Entry) => site.avatar ?? site.posts[0]?.images[0]?.path;
</script>

<TopBar title="Sites">
	{#snippet left()}
		<button class="icon-button" onclick={logout} aria-label="Log out"><Icon name="logout" /></button
		>
	{/snippet}
	{#snippet right()}
		<a class="icon-button" href={resolve('/new-site')} aria-label="New site"><Icon name="plus" /></a
		>
	{/snippet}
</TopBar>

{#if error}
	<p class="notice" role="alert">
		<span class="error">{error}</span>
		<button onclick={load}>Retry</button>
	</p>
{/if}

{#if entries.length > 0}
	<ul>
		{#each entries as entry (entry.repo.id)}
			{@const path = cover(entry)}
			<li>
				<button class="site" onclick={() => openSite(entry.repo)}>
					<span class="cover">
						{#if path}<RepoImage repo={entry.repo} {path} />{/if}
					</span>
					<span class="text">
						<strong>{entry.site.name ?? entry.repo.name}</strong>
						<span class="muted">
							{entry.site.posts.length}
							{entry.site.posts.length === 1 ? 'post' : 'posts'}
						</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>
	{#if loading && last.entries.length === 0}
		<div class="more"><Spinner size={22} /></div>
	{/if}
{:else if loading}
	<main class="center"><Spinner /></main>
{:else if !error}
	<main class="center">
		<p class="muted">No sites yet</p>
		<a class="button" href={resolve('/new-site')}>New site</a>
	</main>
{/if}

<style>
	ul {
		padding: 8px 0;
		list-style: none;
	}

	.site {
		display: flex;
		align-items: center;
		gap: 14px;
		width: 100%;
		padding: 10px 16px;
		text-align: left;
	}

	.site:hover {
		background: var(--surface);
	}

	.cover {
		flex: none;
		width: 56px;
		height: 56px;
		overflow: hidden;
		border-radius: 50%;
		background: var(--surface);
	}

	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.text strong {
		overflow: hidden;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.text .muted {
		font-size: 13px;
	}

	.notice {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 12px 16px;
	}

	.notice button {
		font-weight: 600;
	}

	.more {
		display: flex;
		justify-content: center;
		padding: 16px;
	}
</style>
