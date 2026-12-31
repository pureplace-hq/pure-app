import { parse, parseDocument, stringify, isSeq } from 'yaml';

export type Template = 'gallery' | 'journal';

export interface PostImage {
	path: string;
	caption?: string;
}

export interface Post {
	timestamp: string;
	title?: string;
	images: PostImage[];
}

export interface Site {
	name: string | null;
	avatar: string | null;
	template: Template;
	baseUrl: string | null;
	/** Path of the first published copy, relative to the site root. */
	prefix: string;
	/** Newest first. */
	posts: Post[];
}

// Builds the site with pure and publishes it to GitLab Pages.
const GITLAB_CI = `pages:
  image: node:24
  stage: deploy
  script:
    - npm install github:pureplace-hq/pure
    - npx pure build
  artifacts:
    paths:
      - public
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
`;

/** The files a new site starts with. */
export function newSiteFiles(name: string, template: Template): Record<string, string> {
	// pure calls the gallery "default", which is what it uses when template is left out.
	const config = template === 'journal' ? { name, template, posts: [] } : { name, posts: [] };
	return { 'pure.yml': stringify(config), '.gitlab-ci.yml': GITLAB_CI };
}

export function parseSite(yml: string): Site {
	const config = parse(yml) ?? {};
	const posts: Post[] = (Array.isArray(config.posts) ? config.posts : []).map((post: Post) => ({
		timestamp: String(post?.timestamp ?? ''),
		title: post?.title ? String(post.title) : undefined,
		images: (Array.isArray(post?.images) ? post.images : []).filter((image) => image?.path)
	}));
	posts.sort((a, b) => sortKey(b) - sortKey(a));

	return {
		name: config.name ? String(config.name) : null,
		avatar: config.avatar ? String(config.avatar) : null,
		template: config.template === 'journal' ? 'journal' : 'gallery',
		baseUrl: config.baseUrl ? String(config.baseUrl) : null,
		prefix: Array.isArray(config.prefixes) ? String(config.prefixes[0] ?? '') : '',
		posts
	};
}

/** Adds a post to the top of pure.yml, leaving everything else in the file alone. */
export function addPost(yml: string, post: Post): string {
	const doc = parseDocument(yml);
	if (doc.errors.length > 0) throw new Error("This site's pure.yml has a mistake in it.");

	const posts = doc.get('posts');
	if (posts === undefined || posts === null) {
		doc.set('posts', doc.createNode([post]));
	} else if (isSeq(posts)) {
		posts.items.unshift(doc.createNode(post));
		posts.flow = false; // A new site's list is written as []
	} else {
		throw new Error("This site's pure.yml has a mistake in it: posts should be a list.");
	}
	return doc.toString({ lineWidth: 0 });
}

function sortKey(post: Post): number {
	return new Date(post.timestamp).getTime() || 0;
}

export function formatDate(timestamp: string): string {
	const day = /^\d{4}-\d{2}-\d{2}/.exec(timestamp)?.[0];
	if (!day) return '';
	return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}

/** The current local time in the format of a datetime-local input. */
export function localDateTime(now = new Date()): string {
	const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
	return local.toISOString().slice(0, 16);
}

/** Makes a file or folder name safe to use in a repo path and a URL. */
export function safeName(name: string): string {
	return name
		.normalize('NFC')
		.replace(/[\p{Cc}\\/#?%:*"<>|]+/gu, '-')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/^\.+/, '');
}

/** Returns the path, numbered if it is already taken, and marks it as taken. */
export function claimPath(path: string, taken: Set<string>): string {
	const dot = path.lastIndexOf('.');
	const split = dot > path.lastIndexOf('/') ? dot : path.length;
	let result = path;
	for (let n = 2; taken.has(result.toLowerCase()); n++) {
		result = `${path.slice(0, split)}-${n}${path.slice(split)}`;
	}
	taken.add(result.toLowerCase());
	return result;
}

/** The folder for a post's photos. Journals keep each post together, split by day. */
export function photoFolder(
	template: Template,
	post: { day: string; title: string },
	photoDay: string
): string {
	if (template === 'gallery') return post.day;
	const title = post.title
		.normalize('NFC')
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-');
	const slug = [...title]
		.slice(0, 60)
		.join('')
		.replace(/^-+|-+$/g, '');
	return `${slug ? `${post.day}-${slug}` : post.day}/${photoDay}`;
}

/** Makes a repo name from a site name. */
export function slugify(name: string): string {
	return (
		name
			.normalize('NFKD')
			.replace(/[\u0300-\u036f'’]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'my-site'
	);
}

/** Groups photos by folder, matching how pure makes journal headings. */
export function groupBySection(images: PostImage[]): { heading: string; images: PostImage[] }[] {
	const folders = images.map((image) =>
		image.path
			.split('/')
			.slice(0, -1)
			.filter((part) => part && part !== '.')
	);
	let shared = folders[0]?.length ?? 0;
	for (const folder of folders) {
		let i = 0;
		while (i < shared && folder[i] === folders[0][i]) i++;
		shared = i;
	}

	const groups = new Map<string, PostImage[]>();
	images.forEach((image, i) => {
		const heading = folders[i].slice(shared).join('/');
		groups.set(heading, [...(groups.get(heading) ?? []), image]);
	});
	return [...groups]
		.map(([heading, images]) => ({ heading, images }))
		.sort((a, b) => compareSections(a.heading, b.heading));
}

function compareSections(a: string, b: string): number {
	if (!a || !b) return Number(!!a) - Number(!!b);
	return a.localeCompare(b, 'en', { numeric: true });
}
