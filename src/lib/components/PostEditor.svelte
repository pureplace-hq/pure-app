<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import DayEditor from './DayEditor.svelte';
	import Icon from './Icon.svelte';
	import PhotoThumb from './PhotoThumb.svelte';
	import Spinner from './Spinner.svelte';
	import TopBar from './TopBar.svelte';
	import { forgetImages } from '$lib/images';
	import {
		discardPhotos,
		newDay,
		savedDays,
		savedPhotos,
		takePhotos,
		type Day,
		type Photo
	} from '$lib/photos';
	import { getProvider } from '$lib/providers';
	import type { CommitAction, Repo } from '$lib/providers/types';
	import { errorText, getSelectedRepo, getToken, isExpired, logout } from '$lib/session';
	import {
		addPost,
		claimPath,
		editPost,
		localDateTime,
		parseSite,
		photoFolder,
		postFolder,
		safeName,
		type PostEdit,
		type SavedPost,
		type Template
	} from '$lib/site';

	let { editing = false }: { editing?: boolean } = $props();

	let repo = $state.raw<Repo | null>(null);
	let template = $state<Template | null>(null);
	// The post being edited, as it was when opened
	let original = $state.raw<SavedPost | null>(null);
	let title = $state('');
	let datetime = $state(localDateTime());
	// A gallery post has photos, a journal post has days.
	let photos = $state<Photo[]>([]);
	let days = $state<Day[]>([newDay(localDateTime().slice(0, 10))]);
	let sharing = $state(false);
	let error = $state('');

	const allPhotos = $derived(template === 'journal' ? days.flatMap((day) => day.photos) : photos);
	const canShare = $derived(
		!!template &&
			allPhotos.length > 0 &&
			(!!title.trim() || (!!original && !original.title)) &&
			!!datetime
	);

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
			const site = parseSite(file.text);
			if (editing) {
				const index = Number(new URLSearchParams(window.location.search).get('post') ?? NaN);
				const post = site.posts.find((other) => other.index === index);
				if (!post) throw new Error("Couldn't find that post.");
				original = post;
				title = post.title ?? '';
				datetime = toInput(post.timestamp);
				if (site.template === 'journal') {
					const saved = savedDays(post);
					if (saved.length > 0) days = saved;
				} else {
					photos = savedPhotos(post);
				}
			}
			template = site.template;
		} catch (err) {
			if (isExpired(err)) return logout();
			error = errorText(err);
		}
	}

	// Timestamps may be only a date, or have seconds and a time zone.
	function toInput(timestamp: string): string {
		return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(timestamp)
			? timestamp.slice(0, 16)
			: `${timestamp.slice(0, 10)}T00:00`;
	}

	/** The post's new timestamp. Stays exactly as written unless its date was changed. */
	function newTimestamp(lastDay: string): string {
		if (template === 'gallery') {
			if (original && datetime === toInput(original.timestamp)) return original.timestamp;
			return `${datetime.slice(0, 16)}:00`;
		}
		// A journal post is dated by its last day.
		if (original) {
			const savedLastDay = savedDays(original).at(-1)?.date;
			if (lastDay === savedLastDay) return original.timestamp;
			return `${lastDay}T${toInput(original.timestamp).slice(11)}:00`;
		}
		return `${lastDay}T${localDateTime().slice(11, 16)}:00`;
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
			const timestamp = newTimestamp(groups[groups.length - 1].date);
			const post = { day: timestamp.slice(0, 10), title: title.trim() };

			// Read again now, so changes made since this page opened are kept.
			const config = await provider.getFile(token, repo.id, 'pure.yml', branch);

			// A saved photo stays where it is unless it was put on another day of a journal.
			const placed = groups.flatMap(({ date, photos }) => {
				let folder = photoFolder(template!, post, date);
				if (template === 'journal' && original) {
					folder = [postFolder(original), date].filter(Boolean).join('/');
				}
				return photos.map((photo) => {
					const stays =
						photo.source.kind === 'saved' && (template === 'gallery' || photo.source.day === date);
					return { photo, folder: stays ? null : folder };
				});
			});

			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only used while sharing
			const taken = new Set<string>();
			for (const folder of new Set(placed.map((item) => item.folder))) {
				if (folder === null) continue;
				const tree = await provider.getFileTree(token, repo.id, folder, branch);
				for (const item of tree) taken.add(item.path.toLowerCase());
			}

			const actions: CommitAction[] = [];
			const images: PostEdit['images'] = [];
			for (const { photo, folder } of placed) {
				const { source } = photo;
				const caption = photo.caption.trim() || undefined;
				const index = source.kind === 'saved' ? source.index : null;
				if (source.kind === 'saved' && folder === null) {
					images.push({ index, path: source.path, caption });
					continue;
				}

				const path = claimPath(`${folder}/${safeName(photo.name) || 'photo'}`, taken);
				images.push({ index, path, caption });
				actions.push(
					source.kind === 'saved'
						? { action: 'move', file_path: path, previous_path: source.path.replace(/^\.\//, '') }
						: {
								action: 'create',
								file_path: path,
								content: await toBase64(source.file),
								encoding: 'base64'
							}
				);
			}

			const content = original
				? editPost(config.text, original, { timestamp, title: post.title, images })
				: addPost(config.text, {
						timestamp,
						title: post.title,
						images: images.map(({ path, caption }) => (caption ? { path, caption } : { path }))
					});
			// Nothing to save
			if (content === config.text) return await goto(resolve('/dashboard'));
			actions.push({
				action: 'update',
				file_path: 'pure.yml',
				content,
				last_commit_id: config.last_commit_id
			});

			await provider.createCommit(token, repo.id, {
				branch,
				message: `${original ? 'Edit' : 'Add'} post for ${post.day}`,
				actions
			});
			if (actions.some((action) => action.action === 'move')) forgetImages();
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

<TopBar title={editing ? 'Edit post' : 'New post'}>
	{#snippet left()}
		<a class="icon-button" href={resolve('/dashboard')} aria-label="Cancel"><Icon name="close" /></a
		>
	{/snippet}
	{#snippet right()}
		<button class="share" onclick={share} disabled={!canShare || sharing}>
			{#if sharing}<Spinner size={20} label={editing ? 'Saving' : 'Sharing'} />{:else}{editing
					? 'Save'
					: 'Share'}{/if}
		</button>
	{/snippet}
</TopBar>

{#if error}
	<p class="notice" role="alert">
		<span class="error">{error}</span>
		{#if !template}<button onclick={load}>Retry</button>{/if}
	</p>
{/if}

{#if repo && template}
	<main inert={sharing}>
		<input
			class="field"
			bind:value={title}
			placeholder="Title"
			aria-label="Title"
			autocomplete="off"
		/>

		{#if template === 'journal'}
			<DayEditor {repo} bind:days />
		{:else}
			<input class="field" type="datetime-local" bind:value={datetime} aria-label="Date and time" />

			{#each photos as photo (photo.id)}
				<div class="photo">
					<div class="thumb"><PhotoThumb {repo} {photo} /></div>
					<input
						bind:value={photo.caption}
						placeholder="Caption"
						aria-label="Caption for {photo.name}"
						autocomplete="off"
					/>
					<button
						class="icon-button"
						onclick={() => removePhoto(photo)}
						aria-label="Remove {photo.name}"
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

	.thumb {
		flex: none;
		width: 72px;
		height: 72px;
		overflow: hidden;
		border-radius: 8px;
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
