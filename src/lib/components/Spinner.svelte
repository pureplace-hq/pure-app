<script lang="ts">
	let { size = 28, label = 'Loading' }: { size?: number; label?: string } = $props();
</script>

<span
	class="spinner"
	style:width="{size}px"
	style:height="{size}px"
	role="status"
	aria-label={label}
></span>

<style>
	.spinner {
		display: inline-block;
		flex: none;
		border: 2.5px solid var(--line);
		border-top-color: var(--muted);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}
</style>
