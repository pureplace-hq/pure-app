<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { squareAvatar } from '$lib/avatar';
	import Icon from '$lib/components/Icon.svelte';
	import RepoImage from '$lib/components/RepoImage.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { toBase64 } from '$lib/photos';
	import { getProvider } from '$lib/providers';
	import type { CommitAction, Repo } from '$lib/providers/types';
	import { errorText, getSelectedRepo, getToken, isExpired, logout } from '$lib/session';
	import { claimPath, parseSite, updateSite, type Site } from '$lib/site';

	let repo = $state.raw<Repo | null>(null);
	let site = $state.raw<Site | null>(null);
	let name = $state('');
	let picture = $state.raw<{ file: File; preview: string } | null>(null);
	let saving = $state(false);
	let error = $state('');

	onMount(() => {
		repo = getSelectedRepo();
		if (!getToken()) goto(resolve('/'));
		else if (!repo) goto(resolve('/repos'));
		else load();
	});

	onDestroy(dropPicture);

	function dropPicture() {
		if (picture) URL.revokeObjectURL(picture.preview);
		picture = null;
	}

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
			name = site.name ?? '';
		} catch (err) {
			if (isExpired(err)) return logout();
			error = errorText(err);
		}
	}

	async function pickPicture(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		error = '';
		try {
			const square = await squareAvatar(file);
			dropPicture();
			picture = { file: square, preview: URL.createObjectURL(square) };
		} catch (err) {
			error = errorText(err);
		}
	}

	async function save() {
		const newName = name.trim();
		if (!repo || !site || !newName || saving) return;
		saving = true;
		error = '';

		try {
			const token = getToken() ?? '';
			const provider = getProvider('gitlab');
			const branch = repo.default_branch;
			const config = await provider.getFile(token, repo.id, 'pure.yml', branch);
			const actions: CommitAction[] = [];
			let avatar: string | undefined;

			if (picture) {
				// A new file name each time, so browsers don't keep showing the old picture.
				const tree = await provider.getFileTree(token, repo.id, 'avatar', branch);
				const taken = new Set(tree.map((item) => item.path.toLowerCase()));
				avatar = claimPath(`avatar/${picture.file.name}`, taken);
				actions.push({
					action: 'create',
					file_path: avatar,
					content: await toBase64(picture.file),
					encoding: 'base64'
				});
			}

			if (avatar || newName !== site.name) {
				actions.push({
					action: 'update',
					file_path: 'pure.yml',
					content: updateSite(config.text, { name: newName, avatar }),
					last_commit_id: config.last_commit_id
				});
				await provider.createCommit(token, repo.id, {
					branch,
					message: 'Update site settings',
					actions
				});
			}
			await goto(resolve('/dashboard'));
		} catch (err) {
			error = errorText(err);
			saving = false;
		}
	}
</script>

<TopBar title="Settings">
	{#snippet left()}
		<a class="icon-button" href={resolve('/dashboard')} aria-label="Cancel"><Icon name="close" /></a
		>
	{/snippet}
	{#snippet right()}
		<button class="text-button" onclick={save} disabled={!site || !name.trim() || saving}>
			{#if saving}<Spinner size={20} label="Saving" />{:else}Save{/if}
		</button>
	{/snippet}
</TopBar>

{#if error}
	<p class="notice" role="alert">
		<span class="error">{error}</span>
		{#if !site}<button onclick={load}>Retry</button>{/if}
	</p>
{/if}

{#if repo && site}
	<main inert={saving}>
		<label class="picture">
			<input type="file" accept="image/*" onchange={pickPicture} />
			<span class="avatar">
				{#if picture}
					<img src={picture.preview} alt="" />
				{:else if site.avatar}
					<RepoImage {repo} path={site.avatar} />
				{:else}
					<Icon name="photo" size={32} />
				{/if}
			</span>
			Change picture
		</label>

		<label class="labelled">
			Site name
			<input class="field" bind:value={name} maxlength="100" autocomplete="off" />
		</label>
	</main>
{:else if !error}
	<main class="center"><Spinner /></main>
{/if}

<style>
	main:not(.center) {
		display: flex;
		flex-direction: column;
		gap: 24px;
		padding: 24px 16px;
	}

	main[inert] {
		opacity: 0.5;
	}

	.picture {
		position: relative;
		align-self: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		color: var(--link);
		font-weight: 600;
		cursor: pointer;
	}

	.picture input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.picture:has(:focus-visible) .avatar {
		outline: 2px solid var(--link);
		outline-offset: 2px;
	}

	.avatar {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 112px;
		height: 112px;
		overflow: hidden;
		border-radius: 50%;
		background: var(--surface);
		color: var(--muted);
	}

	.avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
