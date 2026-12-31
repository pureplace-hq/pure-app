<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import DayEditor from '$lib/components/DayEditor.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { discardPhotos, newDay, takePhotos, type Day, type Photo } from '$lib/photos';
	import { getProvider } from '$lib/providers';
	import type { CommitAction, Repo } from '$lib/providers/types';
	import { errorText, getSelectedRepo, getToken, isExpired, logout } from '$lib/session';
	import {
		addPost,
		claimPath,
		localDateTime,
		parseSite,
		photoFolder,
		safeName,
		type PostImage,
		type Template
	} from '$lib/site';

	let repo = $state.raw<Repo | null>(null);
	let template = $state<Template | null>(null);
	let title = $state('');
	let datetime = $state(localDateTime());
	// A gallery post has photos, a journal post has days.
	let photos = $state<Photo[]>([]);
	let days = $state<Day[]>([newDay(localDateTime().slice(0, 10))]);
	let sharing = $state(false);
	let error = $state('');

	const allPhotos = $derived(template === 'journal' ? days.flatMap((day) => day.photos) : photos);
	const canShare = $derived(!!template && allPhotos.length > 0 && !!title.trim() && !!datetime);

	onMount(() => {
		repo = getSelectedRepo();
		if (!getToken()) goto(resolve('/'));
		else if (!repo) goto(resolve('/repos'));
		else load();
	});

	onDestroy(() => discardPhotos(allPhotos));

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
			template = parseSite(file.text).template;
		} catch (err) {
			if (isExpired(err)) return logout();
			error = errorText(err);
		}
	}

	function removePhoto(photo: Photo) {
		discardPhotos([photo]);
		photos = photos.filter((other) => other.id !== photo.id);
	}

	async function share() {
		if (!repo || !template || !canShare || sharing) return;
		sharing = true;
		error = '';

		try {
			const token = getToken() ?? '';
			const provider = getProvider('gitlab');
			const branch = repo.default_branch;
			const groups =
				template === 'journal'
					? days
							.filter((day) => day.photos.length > 0)
							.toSorted((a, b) => a.date.localeCompare(b.date))
					: [{ date: datetime.slice(0, 10), photos }];
			// A journal post is dated by its last day.
			const post = { day: groups[groups.length - 1].date, title: title.trim() };
			const time = (template === 'journal' ? localDateTime() : datetime).slice(11, 16);

			// Read again now, so posts added since this page opened are kept.
			const config = await provider.getFile(token, repo.id, 'pure.yml', branch);

			const placed = groups.flatMap((group) => {
				const folder = photoFolder(template!, post, group.date);
				return group.photos.map((photo) => ({ photo, folder }));
			});

			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only used while sharing
			const taken = new Set<string>();
			for (const folder of new Set(placed.map((item) => item.folder))) {
				const tree = await provider.getFileTree(token, repo.id, folder, branch);
				for (const item of tree) taken.add(item.path.toLowerCase());
			}

			const actions: CommitAction[] = [];
			const images: PostImage[] = [];
			for (const { photo, folder } of placed) {
				const path = claimPath(`${folder}/${safeName(photo.file.name) || 'photo'}`, taken);
				const caption = photo.caption.trim();
				images.push(caption ? { path, caption } : { path });
				actions.push({
					action: 'create',
					file_path: path,
					content: await toBase64(photo.file),
					encoding: 'base64'
				});
			}

			actions.push({
				action: 'update',
				file_path: 'pure.yml',
				content: addPost(config.text, {
					timestamp: `${post.day}T${time}:00`,
					title: post.title,
					images
				}),
				last_commit_id: config.last_commit_id
			});

			await provider.createCommit(token, repo.id, {
				branch,
				message: `Add post for ${post.day}`,
				actions
			});
			await goto(resolve('/dashboard'));
		} catch (err) {
			error = errorText(err);
			sharing = false;
		}
	}

	function toBase64(file: File): Promise<string> {
		return new Promise((done, reject) => {
			const reader = new FileReader();
			reader.onload = () => done((reader.result as string).split(',')[1] ?? '');
			reader.onerror = () => reject(new Error(`Couldn't read ${file.name}.`));
			reader.readAsDataURL(file);
		});
	}
</script>

<TopBar title="New post">
	{#snippet left()}
		<a class="icon-button" href={resolve('/dashboard')} aria-label="Cancel"><Icon name="close" /></a
		>
	{/snippet}
	{#snippet right()}
		<button class="share" onclick={share} disabled={!canShare || sharing}>
			{#if sharing}<Spinner size={20} label="Sharing" />{:else}Share{/if}
		</button>
	{/snippet}
</TopBar>

{#if error}
	<p class="notice" role="alert">
		<span class="error">{error}</span>
		{#if !template}<button onclick={load}>Retry</button>{/if}
	</p>
{/if}

{#if template}
	<main inert={sharing}>
		<input
			class="field"
			bind:value={title}
			placeholder="Title"
			aria-label="Title"
			autocomplete="off"
		/>

		{#if template === 'journal'}
			<DayEditor bind:days />
		{:else}
			<input class="field" type="datetime-local" bind:value={datetime} aria-label="Date and time" />

			{#each photos as photo (photo.id)}
				<div class="photo">
					<img src={photo.preview} alt={photo.file.name} />
					<input
						bind:value={photo.caption}
						placeholder="Caption"
						aria-label="Caption for {photo.file.name}"
						autocomplete="off"
					/>
					<button
						class="icon-button"
						onclick={() => removePhoto(photo)}
						aria-label="Remove {photo.file.name}"
					>
						<Icon name="close" size={20} />
					</button>
				</div>
			{/each}

			<label class="picker" class:large={photos.length === 0}>
				<input
					type="file"
					accept="image/*"
					multiple
					onchange={(event) => photos.push(...takePhotos(event.currentTarget))}
				/>
				<Icon name={photos.length === 0 ? 'photo' : 'plus'} size={photos.length === 0 ? 40 : 20} />
				Add photos
			</label>
		{/if}
	</main>
{:else if !error}
	<main class="center"><Spinner /></main>
{/if}

<style>
	main:not(.center) {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px;
	}

	main[inert] {
		opacity: 0.5;
	}

	.share {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 12px;
		color: var(--link);
		font-weight: 600;
	}

	.photo {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.photo img {
		flex: none;
		width: 72px;
		height: 72px;
		border-radius: 8px;
		object-fit: cover;
	}

	.photo .icon-button {
		flex: none;
		color: var(--muted);
	}

	.photo input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		border: 0;
		background: none;
		font-size: 16px;
	}

	.picker {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 48px;
		border: 1px dashed var(--line);
		border-radius: var(--radius);
		color: var(--muted);
		font-weight: 600;
		cursor: pointer;
	}

	.picker:hover {
		background: var(--surface);
	}

	.picker:has(:focus-visible) {
		outline: 2px solid var(--link);
		outline-offset: 2px;
	}

	.picker.large {
		flex-direction: column;
		aspect-ratio: 4 / 3;
	}

	.picker input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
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
</style>
