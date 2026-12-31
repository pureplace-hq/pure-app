import {
	ApiError,
	type OAuthProvider,
	type User,
	type Repo,
	type TokenData,
	type FileTreeItem,
	type CommitData,
	type RepoFile,
	type Pipeline
} from './types';
import { GitLab } from 'arctic';

export class GitLabProvider implements OAuthProvider {
	readonly name = 'gitlab' as const;
	readonly displayName = 'GitLab';

	private clientId: string;
	private baseUrl: string;
	private redirectUri: string;
	private arctic: GitLab;

	constructor(clientId: string, baseUrl: string, redirectUri: string) {
		this.clientId = clientId;
		this.baseUrl = baseUrl;
		this.redirectUri = redirectUri;
		this.arctic = new GitLab(baseUrl, clientId, null, redirectUri);
	}

	createAuthUrl(state: string, codeVerifier: string): URL {
		// Use Arctic for creating auth URL (same as current implementation)
		return (this.arctic as any).client.createAuthorizationURLWithPKCE(
			(this.arctic as any).authorizationEndpoint,
			state,
			0, // CodeChallengeMethod.S256
			codeVerifier,
			['api']
		);
	}

	async exchangeToken(code: string, codeVerifier: string): Promise<TokenData> {
		const response = await fetch(`${this.baseUrl}/oauth/token`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded'
			},
			body: new URLSearchParams({
				client_id: this.clientId,
				code: code,
				grant_type: 'authorization_code',
				redirect_uri: this.redirectUri,
				code_verifier: codeVerifier
			})
		});

		if (!response.ok) {
			const errorData = await response.text();
			throw new Error(`Token exchange failed: ${response.status} ${errorData}`);
		}

		return await response.json();
	}

	private async request(
		token: string,
		path: string,
		params: Record<string, string> = {},
		body?: unknown
	): Promise<Response> {
		const response = await fetch(`${this.baseUrl}/api/v4${path}?${new URLSearchParams(params)}`, {
			method: body ? 'POST' : 'GET',
			headers: {
				Authorization: `Bearer ${token}`,
				...(body ? { 'Content-Type': 'application/json' } : {})
			},
			body: body ? JSON.stringify(body) : undefined
		});

		if (!response.ok) {
			throw new ApiError(await errorMessage(response), response.status);
		}
		return response;
	}

	private async listAll<T>(
		token: string,
		path: string,
		params: Record<string, string>
	): Promise<T[]> {
		const perPage = 100;
		const items: T[] = [];
		for (let page = 1; ; page++) {
			const response = await this.request(token, path, {
				...params,
				per_page: String(perPage),
				page: String(page)
			});
			const batch: T[] = await response.json();
			items.push(...batch);
			if (batch.length < perPage) return items;
		}
	}

	async getUser(token: string): Promise<User> {
		const data = await (await this.request(token, '/user')).json();
		return {
			id: data.id,
			username: data.username,
			name: data.name,
			email: data.email || null,
			avatar_url: data.avatar_url || null,
			web_url: data.web_url
		};
	}

	async listRepos(token: string): Promise<Repo[]> {
		const projects = await this.listAll<GitLabProject>(token, '/projects', {
			membership: 'true',
			archived: 'false',
			order_by: 'last_activity_at'
		});
		return projects.map(toRepo);
	}

	async createRepo(token: string, name: string): Promise<Repo> {
		const response = await this.request(
			token,
			'/projects',
			{},
			{ name, path: name, visibility: 'private', pages_access_level: 'public' }
		);
		return toRepo(await response.json());
	}

	async getFileTree(
		token: string,
		repoId: string | number,
		path: string = '',
		ref?: string
	): Promise<FileTreeItem[]> {
		try {
			return await this.listAll<FileTreeItem>(token, `/projects/${repoId}/repository/tree`, {
				recursive: 'true',
				...(path ? { path } : {}),
				...(ref ? { ref } : {})
			});
		} catch (err) {
			if (err instanceof ApiError && err.status === 404) return [];
			throw err;
		}
	}

	async getFile(
		token: string,
		repoId: string | number,
		filePath: string,
		ref: string = 'HEAD'
	): Promise<RepoFile> {
		const response = await this.request(
			token,
			`/projects/${repoId}/repository/files/${encodeURIComponent(filePath)}`,
			{ ref }
		);
		const data = await response.json();
		const bytes = Uint8Array.from(atob(data.content), (char) => char.charCodeAt(0));
		return { text: new TextDecoder().decode(bytes), last_commit_id: data.last_commit_id };
	}

	async getRawFile(
		token: string,
		repoId: string | number,
		filePath: string,
		ref: string = 'HEAD'
	): Promise<Blob> {
		const response = await this.request(
			token,
			`/projects/${repoId}/repository/files/${encodeURIComponent(filePath)}/raw`,
			{ ref }
		);
		return response.blob();
	}

	async createCommit(token: string, repoId: string | number, commit: CommitData): Promise<void> {
		await this.request(
			token,
			`/projects/${repoId}/repository/commits`,
			{},
			{ branch: commit.branch, commit_message: commit.message, actions: commit.actions }
		);
	}

	async getSiteUrl(token: string, repoId: string | number): Promise<string | null> {
		try {
			const pages = await (await this.request(token, `/projects/${repoId}/pages`)).json();
			return pages.deployments?.length ? pages.url : null;
		} catch (err) {
			// Not published, or not allowed to see the settings
			if (err instanceof ApiError && [403, 404].includes(err.status)) return null;
			throw err;
		}
	}

	async getLatestPipeline(
		token: string,
		repoId: string | number,
		ref: string
	): Promise<Pipeline | null> {
		try {
			const response = await this.request(token, `/projects/${repoId}/pipelines/latest`, { ref });
			const data = await response.json();
			return { status: data.status, web_url: data.web_url };
		} catch (err) {
			// No builds yet, or CI is turned off
			if (err instanceof ApiError && [403, 404].includes(err.status)) return null;
			throw err;
		}
	}
}

interface GitLabProject {
	id: number;
	name: string;
	path_with_namespace: string;
	description: string | null;
	web_url: string;
	default_branch: string | null;
	last_activity_at: string;
}

function toRepo(project: GitLabProject): Repo {
	return {
		id: project.id,
		name: project.name,
		full_name: project.path_with_namespace,
		description: project.description || null,
		web_url: project.web_url,
		default_branch: project.default_branch || 'main',
		last_activity_at: project.last_activity_at
	};
}

// GitLab's message is a string, or lists of problems by field.
async function errorMessage(response: Response): Promise<string> {
	const fallback = `GitLab error (${response.status})`;
	try {
		const data = await response.json();
		const message = data.message ?? data.error;
		if (typeof message === 'string') return message;
		if (!message) return fallback;
		return Object.entries(message)
			.map(([field, problems]) => `${field} ${[problems].flat().join(', ')}`)
			.join('; ');
	} catch {
		return fallback;
	}
}
