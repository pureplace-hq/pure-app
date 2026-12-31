import { parse, parseDocument, stringify, isMap, isSeq, type Document, type YAMLSeq } from 'yaml';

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

export interface SavedPost extends Post {
	/** Place in pure.yml's list of posts. */
	index: number;
}

export interface PostEdit {
	timestamp: string;
	title: string;
	/** `index` is the photo's place in the saved post, or null for a new photo. */
	images: (PostImage & { index: number | null })[];
}

export interface Site {
	name: string | null;
	avatar: string | null;
	template: Template;
	baseUrl: string | null;
	/** Path of the first published copy, relative to the site root. */
	prefix: string;
	/** Newest first. */
	posts: SavedPost[];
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
	const posts: SavedPost[] = (Array.isArray(config.posts) ? config.posts : []).map(
		(post: unknown, index: number) => ({ ...readPost(post), index })
	);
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

function readPost(data: unknown): Post {
	const post = data as Partial<Post> | null;
	return {
		timestamp: String(post?.timestamp ?? ''),
		title: post?.title ? String(post.title) : undefined,
		images: (Array.isArray(post?.images) ? post.images : [])
			.filter((image) => image?.path)
			.map(({ path, caption }) => ({
				path: String(path),
				...(caption ? { caption: String(caption) } : {})
			}))
	};
}

/** Changes a post in pure.yml, touching only what is different. Fails if the post isn't as it was. */
export function editPost(yml: string, original: SavedPost, edit: PostEdit): string {
	const doc = parseDocument(yml);
	if (doc.errors.length > 0) throw new Error("This site's pure.yml has a mistake in it.");

	const posts = doc.get('posts');
	const { index, ...content } = original;
	const same = (item: unknown) =>
		isMap(item) && JSON.stringify(readPost(item.toJS(doc))) === JSON.stringify(content);
	const items = isSeq(posts) ? posts.items : [];
	// Posts added since then will have pushed it down the list.
	const post = same(items[index]) ? items[index] : items.find(same);
	if (!isMap(post)) throw new Error('This post has changed since you opened it.');

	const unchanged =
		edit.timestamp === original.timestamp &&
		edit.title === (original.title ?? '') &&
		edit.images.length === original.images.length &&
		edit.images.every(({ index, path, caption }, i) => {
			const before = original.images[i];
			return index === i && path === before.path && caption === before.caption;
		});
	if (unchanged) return yml;

	if (edit.timestamp !== original.timestamp) post.set('timestamp', edit.timestamp);
	if (edit.title !== (original.title ?? '')) {
		if (edit.title) post.set('title', edit.title);
		else post.delete('title');
	}

	const list = post.get('images') as YAMLSeq;
	const saved = list.items.filter((item) => isMap(item) && item.get('path'));
	list.items = edit.images.map((image) => editImage(doc, saved, original, image));
	return doc.toString({ lineWidth: 0 });
}

function editImage(
	doc: Document,
	saved: unknown[],
	original: SavedPost,
	{ index, path, caption }: PostEdit['images'][number]
) {
	if (index === null) return doc.createNode(caption ? { path, caption } : { path });
	const node = saved[index];
	if (!isMap(node)) throw new Error('This post has changed since you opened it.');
	const before = original.images[index];
	if (path !== before.path) node.set('path', path);
	if (caption !== before.caption) {
		if (caption) node.set('caption', caption);
		else node.delete('caption');
	}
	return node;
}

/** Changes the site's name, and its picture if one is given. */
export function updateSite(yml: string, { name, avatar }: { name: string; avatar?: string }) {
	const doc = parseDocument(yml);
	if (doc.errors.length > 0 || !isMap(doc.contents)) {
		throw new Error("This site's pure.yml has a mistake in it.");
	}
	const { items } = doc.contents;

	// New settings go at the top, above the long list of posts.
	if (doc.has('name')) doc.set('name', name);
	else items.unshift(doc.createPair('name', name) as (typeof items)[number]);
	if (avatar && doc.has('avatar')) doc.set('avatar', avatar);
	else if (avatar) items.splice(1, 0, doc.createPair('avatar', avatar) as (typeof items)[number]);
	return doc.toString({ lineWidth: 0 });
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

export function isDay(text: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(text) && !isNaN(Date.parse(text));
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

/** The folder a saved journal post keeps its days in. */
export function postFolder(post: Post): string {
	const folders = (post.images[0]?.path ?? '').split('/').slice(0, -1);
	if (isDay(folders[folders.length - 1] ?? '')) folders.pop();
	return folders.join('/');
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
