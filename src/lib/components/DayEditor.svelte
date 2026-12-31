<script lang="ts">
	import Icon from './Icon.svelte';
	import PhotoThumb from './PhotoThumb.svelte';
	import { discardPhotos, newDay, takePhotos, type Day, type Photo } from '$lib/photos';
	import type { Repo } from '$lib/providers/types';
	import { moveItem, reorder, slide } from '$lib/reorder';

	let { repo, days = $bindable() }: { repo: Repo; days: Day[] } = $props();

	let dialog = $state<HTMLDialogElement>();
	let open = $state<{ day: Day; photo: Photo } | null>(null);
	let caption = $state('');
	let pressedOutside = false;

	function formatDay(date: string): string {
		const thisYear = date.startsWith(`${new Date().getFullYear()}-`);
		return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			year: thisYear ? undefined : 'numeric',
			timeZone: 'UTC'
		});
	}

	function addDay() {
		tidyDays();
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only used for the sum
		const next = new Date(`${days[days.length - 1].date}T00:00:00Z`);
		next.setUTCDate(next.getUTCDate() + 1);
		days.push(newDay(next.toISOString().slice(0, 10)));
	}

	function removeDay(day: Day) {
		if (day.photos.length > 0 && !confirm('Remove this day and its photos?')) return;
		discardPhotos(day.photos);
		days = days.filter((other) => other.id !== day.id);
	}

	// Sorts days by date and joins any that share one. Runs once a date is settled,
	// so a day doesn't move while its date is being typed.
	function tidyDays() {
		const byDate: Day[] = [];
		for (const day of days.toSorted((a, b) => a.date.localeCompare(b.date))) {
			const last = byDate[byDate.length - 1];
			if (last?.date === day.date) last.photos.push(...day.photos);
			else byDate.push(day);
		}
		days = byDate;
	}

	function openDatePicker(input: HTMLInputElement) {
		try {
			input.showPicker();
		} catch {
			// Not supported here. The date can still be typed.
		}
	}

	function show(day: Day, photo: Photo) {
		open = { day, photo };
		caption = photo.caption;
		dialog?.showModal();
	}

	// Outside the dialog's box, the target is the dialog itself. The press has to start there
	// too, so selecting text and letting go outside doesn't close it.
	function cancelOutside(event: MouseEvent) {
		if (pressedOutside && event.target === dialog) dialog?.close();
	}

	function removeOpenPhoto() {
		if (!open) return;
		const { day, photo } = open;
		dialog?.close();
		discardPhotos([photo]);
		day.photos = day.photos.filter((other) => other.id !== photo.id);
	}
</script>

{#each days as day (day.id)}
	<section aria-label={formatDay(day.date)}>
		<div class="heading">
			<div class="date">
				<h2>{formatDay(day.date)}</h2>
				<input
					type="date"
					value={day.date}
					oninput={(event) => (day.date = event.currentTarget.value || day.date)}
					onblur={(event) => {
						event.currentTarget.value = day.date;
						tidyDays();
					}}
					onclick={(event) => openDatePicker(event.currentTarget)}
					aria-label="Change date"
				/>
			</div>
			{#if days.length > 1}
				<button class="icon-button" onclick={() => removeDay(day)} aria-label="Remove day">
					<Icon name="close" size={20} />
				</button>
			{/if}
		</div>

		<div class="photos" {@attach reorder((from, to) => moveItem(day.photos, from, to))}>
			{#each day.photos as photo (photo.id)}
				<button
					class="photo"
					data-item
					animate:slide
					onclick={() => show(day, photo)}
					aria-label="Edit {photo.caption || photo.name}"
				>
					<PhotoThumb {repo} {photo} />
					{#if photo.caption.trim()}
						<span class="captioned"><Icon name="text" size={16} /></span>
					{/if}
				</button>
			{/each}
			<label class="add">
				<input
					type="file"
					accept="image/*"
					multiple
					onchange={(event) => day.photos.push(...takePhotos(event.currentTarget))}
					aria-label="Add photos to {formatDay(day.date)}"
				/>
				<Icon name="plus" />
			</label>
		</div>
	</section>
{/each}

<button class="button quiet" onclick={addDay}><Icon name="plus" size={20} /> Add day</button>

<dialog
	bind:this={dialog}
	onclose={() => (open = null)}
	onpointerdown={(event) => (pressedOutside = event.target === dialog)}
	onclick={cancelOutside}
	aria-label="Photo"
>
	{#if open}
		<form method="dialog" onsubmit={() => open && (open.photo.caption = caption)}>
			<div class="large"><PhotoThumb {repo} photo={open.photo} natural /></div>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				class="field"
				bind:value={caption}
				placeholder="Caption"
				aria-label="Caption"
				autocomplete="off"
				autofocus
			/>
			<div class="actions">
				<button type="button" class="button quiet error" onclick={removeOpenPhoto}>Remove</button>
				<button class="button">Done</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	section {
		padding-top: 8px;
	}

	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 44px;
	}

	.heading .icon-button {
		margin-right: -12px;
		color: var(--muted);
	}

	/* The date input covers the heading, so tapping the date opens the picker. */
	.date {
		position: relative;
		border-radius: 6px;
	}

	.date:has(:focus-visible) {
		outline: 2px solid var(--link);
		outline-offset: 4px;
	}

	.date input {
		position: absolute;
		inset: -8px 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
	}

	h2 {
		font-size: 17px;
	}

	.photos {
		position: relative;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
		gap: 6px;
	}

	.photo,
	.add {
		position: relative;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: 8px;
	}

	.captioned {
		position: absolute;
		right: 5px;
		bottom: 5px;
		display: flex;
		padding: 2px;
		border-radius: 5px;
		background: rgb(0 0 0 / 0.6);
		color: #fff;
	}

	.add {
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--surface);
		color: var(--muted);
		cursor: pointer;
	}

	.add:has(:focus-visible) {
		outline: 2px solid var(--link);
		outline-offset: 2px;
	}

	.add input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	dialog {
		width: min(100% - 32px, 480px);
		max-height: calc(100dvh - 32px);
		margin: auto;
		padding: 0;
		border: 0;
		border-radius: 16px;
		background: var(--bg);
		color: var(--text);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 0.6);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px;
	}

	.large {
		overflow: hidden;
		border-radius: 8px;
	}

	.large :global(img) {
		max-height: 50dvh;
	}

	.actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}
</style>
