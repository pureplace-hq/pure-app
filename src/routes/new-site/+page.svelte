<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Icon from '$lib/components/Icon.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { getProvider } from '$lib/providers';
	import type { Repo } from '$lib/providers/types';
	import { errorText, getToken, openSite } from '$lib/session';
	import { newSiteFiles, slugify, type Template } from '$lib/site';

	const templates: { id: Template; label: string }[] = [
		{ id: 'gallery', label: 'Gallery' },
		{ id: 'journal', label: 'Journal' }
	];

	let name = $state('');
	// Follows the site name until it is typed in
	let repoName = $state<string | null>(null);
	const suggestedRepo = $derived(name.trim() ? slugify(name) : '');
	let template = $state<Template>('gallery');
	let creating = $state(false);
	let error = $state('');
	// Kept if the first commit fails, so trying again doesn't make a second repo.
	let repo = $state.raw<Repo | null>(null);

	onMount(() => {
		if (!getToken()) goto(resolve('/'));
	});

	async function create(event: SubmitEvent) {
		event.preventDefault();
		const siteName = name.trim();
		if (!siteName || creating) return;

		const token = getToken() ?? '';
		const provider = getProvider('gitlab');
		creating = true;
		error = '';

		try {
			repo ??= await provider.createRepo(token, slugify(repoName?.trim() || siteName));
			await provider.createCommit(token, repo.id, {
				branch: repo.default_branch,
				message: 'Create site',
				actions: Object.entries(newSiteFiles(siteName, template)).map(([file_path, content]) => ({
					action: 'create' as const,
					file_path,
					content
				}))
			});
			await openSite(repo);
		} catch (err) {
			error = errorText(err);
			if (!repo && error.includes('already been taken')) {
				error = 'You already have a repo with that name.';
			}
			creating = false;
		}
	}
</script>

<TopBar title="New site">
	{#snippet left()}
		<a class="icon-button" href={resolve('/repos')} aria-label="Cancel"><Icon name="close" /></a>
	{/snippet}
</TopBar>

<form onsubmit={create}>
	<label class="labelled">
		Site name
		<!-- svelte-ignore a11y_autofocus -->
		<input
			class="field"
			bind:value={name}
			placeholder="My Travels"
			maxlength="100"
			autocomplete="off"
			autofocus
			required
			disabled={creating}
		/>
	</label>

	<label class="labelled">
		Repo name
		<input
			class="field"
			bind:value={() => repoName ?? suggestedRepo, (value) => (repoName = value)}
			placeholder="my-travels"
			onblur={() => (repoName = repoName?.trim() ? slugify(repoName) : null)}
			maxlength="100"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			disabled={creating || !!repo}
		/>
	</label>

	<fieldset disabled={creating}>
		<legend class="sr">Template</legend>
		{#each templates as { id, label } (id)}
			<label>
				<input type="radio" name="template" value={id} bind:group={template} />
				<span class="preview {id}" aria-hidden="true">
					{#each { length: id === 'gallery' ? 9 : 5 }, i (i)}<i></i>{/each}
				</span>
				{label}
			</label>
		{/each}
	</fieldset>

	{#if error}<p class="error" role="alert">{error}</p>{/if}

	<button class="button" disabled={!name.trim() || creating}>
		{#if creating}<Spinner size={20} label="Creating" />{:else}Create{/if}
	</button>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 24px;
		padding: 24px 16px;
	}

	fieldset {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
		min-width: 0;
		padding: 0;
		border: 0;
	}

	fieldset label {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		color: var(--muted);
		font-weight: 600;
		cursor: pointer;
	}

	fieldset label:has(:checked) {
		color: var(--text);
	}

	fieldset input,
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		overflow: hidden;
	}

	.preview {
		display: grid;
		width: 100%;
		aspect-ratio: 1;
		padding: 16px;
		border: 2px solid var(--line);
		border-radius: 16px;
	}

	fieldset label:has(:checked) .preview {
		border-color: var(--text);
	}

	fieldset label:has(:focus-visible) .preview {
		outline: 2px solid var(--link);
		outline-offset: 2px;
	}

	.preview i {
		border-radius: 3px;
		background: currentColor;
		opacity: 0.25;
	}

	.gallery {
		grid-template-columns: repeat(3, 1fr);
		gap: 4px;
	}

	.journal {
		grid-template-rows: 6px 1fr 6px 1fr 6px;
		gap: 8px;
		padding: 16px 24%;
	}

	.journal i:nth-child(odd) {
		width: 60%;
		opacity: 0.6;
	}

	.journal i:last-child {
		width: 40%;
	}
</style>
