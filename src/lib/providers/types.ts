// Shared types for OAuth providers

export interface User {
	id: string | number;
	username: string;
	name: string;
	email: string | null;
	avatar_url: string | null;
	web_url: string;
}

export interface Repo {
	id: string | number;
	name: string;
	full_name: string;
	description: string | null;
	web_url: string;
	default_branch: string;
	last_activity_at?: string;
	updated_at?: string;
}

export interface TokenData {
	access_token: string;
	refresh_token?: string;
	token_type: string;
	scope?: string;
}

export interface FileTreeItem {
	id?: string;
	name: string;
	type: 'tree' | 'blob';
	path: string;
	mode?: string;
}

export interface CommitData {
	branch: string;
	message: string;
	actions: CommitAction[];
}

export interface CommitAction {
	action: 'create' | 'update' | 'delete' | 'move';
	file_path: string;
	/** Where a moved file was. */
	previous_path?: string;
	content?: string;
	encoding?: 'text' | 'base64';
	/** Rejects an update if the file changed after this commit. */
	last_commit_id?: string;
}

export interface RepoFile {
	/** Decoded text. */
	text: string;
	last_commit_id: string;
}

export interface Pipeline {
	status: string;
	web_url: string;
}

export class ApiError extends Error {
	readonly status: number;

	constructor(message: string, status: number) {
		super(message);
		this.status = status;
	}
}

export interface OAuthProvider {
	readonly name: 'gitlab' | 'github';
	readonly displayName: string;

	// OAuth flow
	createAuthUrl(state: string, codeVerifier: string): URL | Promise<URL>;
	exchangeToken(code: string, codeVerifier: string): Promise<TokenData>;

	// User operations
	getUser(token: string): Promise<User>;

	// Repository operations
	listRepos(token: string): Promise<Repo[]>;
	/** Creates an empty private repo whose website is public. */
	createRepo(token: string, name: string): Promise<Repo>;
	/** Lists every file under a folder. Empty if the folder doesn't exist. */
	getFileTree(
		token: string,
		repoId: string | number,
		path?: string,
		ref?: string
	): Promise<FileTreeItem[]>;
	getFile(
		token: string,
		repoId: string | number,
		filePath: string,
		ref?: string
	): Promise<RepoFile>;
	getRawFile(token: string, repoId: string | number, filePath: string, ref?: string): Promise<Blob>;
	createCommit(token: string, repoId: string | number, commit: CommitData): Promise<void>;

	// Publishing
	/** The address of the published website, or null if it isn't published yet. */
	getSiteUrl(token: string, repoId: string | number): Promise<string | null>;
	getLatestPipeline(token: string, repoId: string | number, ref: string): Promise<Pipeline | null>;
}
