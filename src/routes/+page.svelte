<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getProvider, generateCodeVerifier, generateState } from '$lib/providers';
	import { errorText, getToken } from '$lib/session';

	let ready = $state(false);
	let error = $state('');

	onMount(() => {
		if (getToken()) {
			goto(resolve('/repos'), { replaceState: true });
		} else {
			ready = true;
		}
	});

	async function login() {
		try {
			// State guards against CSRF; the verifier is for PKCE. The callback page checks both.
			const state = generateState();
			const codeVerifier = generateCodeVerifier();
			sessionStorage.setItem('oauth_state', state);
			sessionStorage.setItem('code_verifier', codeVerifier);

			const url = await getProvider('gitlab').createAuthUrl(state, codeVerifier);
			window.location.href = url.toString();
		} catch (err) {
			error = errorText(err);
		}
	}
</script>

{#if ready}
	<main class="center">
		<h1 class="wordmark">pure</h1>
		<button class="button" onclick={login}>Log in with GitLab</button>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
	</main>
{/if}

<style>
	.wordmark {
		margin-bottom: 24px;
	}

	.button {
		width: 100%;
		max-width: 300px;
	}
</style>
