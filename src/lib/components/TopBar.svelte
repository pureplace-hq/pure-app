<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, left, right }: { title: string; left?: Snippet; right?: Snippet } = $props();
</script>

<header>
	<div class="side">{@render left?.()}</div>
	<h1>{title}</h1>
	<div class="side end">{@render right?.()}</div>
</header>

<style>
	header {
		position: sticky;
		top: 0;
		z-index: 1;
		display: grid;
		grid-template-columns: 1fr minmax(0, auto) 1fr;
		align-items: center;
		height: var(--bar);
		padding: 0 4px;
		background: var(--bg);
		border-bottom: 1px solid var(--line);
	}

	h1 {
		overflow: hidden;
		font-size: 16px;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.side {
		display: flex;
		align-items: center;
	}

	.end {
		justify-content: flex-end;
	}
</style>
