import { tick } from 'svelte';
import { flip } from 'svelte/animate';
import type { Attachment } from 'svelte/attachments';

const HOLD_MS = 300;
const SLOP = 8;
const EDGE = 80;

/**
 * Lets the children marked `data-item` be dragged into a new order: straight away with
 * a mouse, or after a press and hold on a touch screen, where a quick swipe still scrolls.
 */
export function reorder(move: (from: number, to: number) => void): Attachment<HTMLElement> {
	return (list) => {
		let item: HTMLElement | null = null;
		let pointerId = -1;
		let dragging = false;
		let start = { x: 0, y: 0 };
		let pointer = { x: 0, y: 0 };
		let grab = { x: 0, y: 0 };
		let hold: ReturnType<typeof setTimeout> | undefined;
		let frame = 0;
		let droppedAt = -Infinity;

		const items = () => [...list.children].filter((el) => 'item' in (el as HTMLElement).dataset);

		// Where an item sits in the layout, wherever it is drawn while moving.
		function slot(el: HTMLElement) {
			const parent = (el.offsetParent ?? document.body).getBoundingClientRect();
			return { x: parent.left + el.offsetLeft, y: parent.top + el.offsetTop };
		}

		function follow() {
			if (!item || !dragging) return;
			const { x, y } = slot(item);
			item.style.translate = `${pointer.x - grab.x - x}px ${pointer.y - grab.y - y}px`;
		}

		function update() {
			if (!item || !dragging) return;
			const all = items() as HTMLElement[];
			const distances = all.map((el) => {
				const { x, y } = slot(el);
				return Math.hypot(pointer.x - x - el.offsetWidth / 2, pointer.y - y - el.offsetHeight / 2);
			});
			const from = all.indexOf(item);
			const to = distances.indexOf(Math.min(...distances));
			if (from >= 0 && from !== to) {
				move(from, to);
				tick().then(follow);
			}
			follow();
		}

		// Scrolls the page while an item is held near the top or bottom, as far as the list goes.
		// The item being dragged can stretch the page, so the page's own end is no limit.
		function scroll() {
			const { top, bottom } = list.getBoundingClientRect();
			const end = window.innerHeight - EDGE;
			let by = 0;
			if (pointer.y < EDGE && top < EDGE) by = pointer.y - EDGE;
			else if (pointer.y > end && bottom > end) by = pointer.y - end;
			if (by !== 0) {
				window.scrollBy(0, by / 6);
				update();
			}
			frame = requestAnimationFrame(scroll);
		}

		function pickUp() {
			if (!item) return;
			clearTimeout(hold);
			const { x, y } = slot(item);
			grab = { x: start.x - x, y: start.y - y };
			dragging = true;
			item.dataset.dragging = '';
			update();
			frame = requestAnimationFrame(scroll);
		}

		function onDown(event: PointerEvent) {
			if (item || !event.isPrimary || event.button !== 0) return;
			const target = event.target as Element;
			const found = target.closest<HTMLElement>('[data-item]');
			const control = target.closest('input, button');
			if (!found || (control && control !== found)) return;
			item = found;
			pointerId = event.pointerId;
			start = pointer = { x: event.clientX, y: event.clientY };
			if (event.pointerType !== 'mouse') hold = setTimeout(pickUp, HOLD_MS);
			window.addEventListener('pointermove', onMove);
			window.addEventListener('pointerup', end);
			window.addEventListener('pointercancel', end);
		}

		function onMove(event: PointerEvent) {
			if (event.pointerId !== pointerId) return;
			pointer = { x: event.clientX, y: event.clientY };
			if (dragging) return update();
			if (Math.hypot(pointer.x - start.x, pointer.y - start.y) < SLOP) return;
			if (event.pointerType === 'mouse') pickUp();
			else stop(); // A swipe
		}

		function end(event: PointerEvent) {
			if (event.pointerId === pointerId) stop();
		}

		function stop() {
			clearTimeout(hold);
			cancelAnimationFrame(frame);
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', end);
			window.removeEventListener('pointercancel', end);
			if (item && dragging) {
				droppedAt = performance.now();
				item.animate({ translate: [item.style.translate, '0px 0px'] }, 150);
				item.style.translate = '';
				delete item.dataset.dragging;
			}
			item = null;
			dragging = false;
		}

		// Letting go of an item isn't a tap on it.
		function onClick(event: MouseEvent) {
			if (performance.now() - droppedAt > 100) return;
			event.preventDefault();
			event.stopPropagation();
		}

		const onTouchMove = (event: TouchEvent) => {
			if (dragging) event.preventDefault();
		};
		// The browser's own image dragging and press-and-hold menu get in the way.
		const onDragStart = (event: DragEvent) => event.preventDefault();
		const onContextMenu = (event: MouseEvent) => {
			if (item) event.preventDefault();
		};

		list.addEventListener('pointerdown', onDown);
		list.addEventListener('click', onClick, true);
		list.addEventListener('touchmove', onTouchMove, { passive: false });
		list.addEventListener('dragstart', onDragStart);
		list.addEventListener('contextmenu', onContextMenu);
		return () => {
			stop();
			list.removeEventListener('pointerdown', onDown);
			list.removeEventListener('click', onClick, true);
			list.removeEventListener('touchmove', onTouchMove);
			list.removeEventListener('dragstart', onDragStart);
			list.removeEventListener('contextmenu', onContextMenu);
		};
	};
}

/** Slides items to their new places. The one being dragged follows the pointer instead. */
export function slide(node: HTMLElement, rects: { from: DOMRect; to: DOMRect }) {
	return 'dragging' in node.dataset ? { duration: 0 } : flip(node, rects, { duration: 150 });
}

export function moveItem<T>(list: T[], from: number, to: number) {
	list.splice(to, 0, ...list.splice(from, 1));
}
