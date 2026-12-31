import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { authStore } from '$lib/auth/store';
import { ApiError, type Repo } from '$lib/providers/types';

export function getToken(): string | null {
	return sessionStorage.getItem('gitlab_access_token');
}

export function getSelectedRepo(): Repo | null {
	const data = sessionStorage.getItem('selected_repo');
	return data ? JSON.parse(data) : null;
}

export function openSite(repo: Repo) {
	sessionStorage.setItem('selected_repo', JSON.stringify(repo));
	return goto(resolve('/dashboard'));
}

export function logout() {
	authStore.logout();
	// A full page load also clears photos and sites held in memory.
	window.location.assign(resolve('/'));
}

export function isExpired(err: unknown): boolean {
	return err instanceof ApiError && err.status === 401;
}

export function errorText(err: unknown): string {
	if (isExpired(err)) return 'Your session expired. Log in again.';
	return err instanceof Error ? err.message : 'Something went wrong.';
}
