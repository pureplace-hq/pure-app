<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { authStore } from '$lib/auth/store';
	import Spinner from '$lib/components/Spinner.svelte';
	import { getProvider } from '$lib/providers';

	let failed = $state(false);

	onMount(async () => {
		try {
			const params = new URLSearchParams(window.location.search);
			const code = params.get('code');
			const state = params.get('state');
			const storedState = sessionStorage.getItem('oauth_state');
			const codeVerifier = sessionStorage.getItem('code_verifier');

			if (!code || !state) throw new Error('Missing code or state parameter');
			if (state !== storedState) throw new Error('State does not match');
			if (!codeVerifier) throw new Error('Missing code verifier');

			const provider = getProvider('gitlab');
			const token = await provider.exchangeToken(code, codeVerifier);
			const user = await provider.getUser(token.access_token);
			authStore.setAuth('gitlab', token.access_token, token.refresh_token || null, user);

			sessionStorage.removeItem('oauth_state');
			sessionStorage.removeItem('code_verifier');
			await goto(resolve('/repos'), { replaceState: true });
		} catch (err) {
			console.error('Login failed:', err);
			failed = true;
		}
	});
</script>

<main class="center">
	{#if failed}
		<p role="alert">Couldn't log in.</p>
		<a class="button" href={resolve('/')}>Try again</a>
	{:else}
		<Spinner label="Logging in" />
	{/if}
</main>
