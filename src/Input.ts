import Vec, {Vector} from './lib/Vec';
import Subject from "./Subject";
import Arrow from "./Arrow";

/**
 * Construct an input event type for the purposes of the observer pattern
 */

interface InputEvent {
    inputArrow?: Arrow | null;
    newProjectileArrow?: Arrow;
    cameraUpdate?: Vector;
}

/**
 * Input is handled with Pointer Events so mouse, touch and pen share one path.
 *
 * - Mouse: drag to add a particle, Shift + drag to move the view (unchanged).
 * - Touch: drag with one finger to add a particle, drag with two fingers to
 *   move the view. Adding a second finger mid-draw cancels the draw.
 */
type Mode = 'idle' | 'draw' | 'pan' | 'wait';

class Input extends Subject<InputEvent> {
    drawInput: Function;
    camera: any;
    canvas: HTMLCanvasElement;
    cx: CanvasRenderingContext2D;
    getInputLine: Function;

    private pointers: Map<number, Vector> = new Map();
    private mode: Mode = 'idle';
    private drawPointerId: number = null;
    private drawStart: Vector = null;
    private panStart: Vector = null;

    constructor(canvas: HTMLCanvasElement) {
        super();
        this.drawInput = () => {};
        this.getInputLine = () => {};
        this.canvas = canvas;
        this.cx = canvas.getContext('2d');
        this.camera = {
            delta: Vec(0, 0),
            position: Vec(0, 0)
        }

        canvas.addEventListener('pointerdown', this.handlePointerDown.bind(this));
        canvas.addEventListener('pointermove', this.handlePointerMove.bind(this));
        canvas.addEventListener('pointerup', e => this.handlePointerEnd(e, false));
        canvas.addEventListener('pointercancel', e => this.handlePointerEnd(e, true));
        // Stop long-press from opening the context menu / callout on touch devices.
        canvas.addEventListener('contextmenu', e => {
            if (this.pointers.size > 0) e.preventDefault();
        });
    }

    /** Position of a pointer relative to the canvas drawing area. */
    private localPos(event: PointerEvent): Vector {
        let rect = this.canvas.getBoundingClientRect();
        return Vec(
            event.clientX - rect.left - this.canvas.clientLeft,
            event.clientY - rect.top - this.canvas.clientTop
        );
    }

    /** Midpoint of the first (up to) two active pointers. */
    private focus(): Vector {
        let pts = Array.from(this.pointers.values()).slice(0, 2);
        if (pts.length === 1) return pts[0];
        return pts[0].plus(pts[1]).times(0.5);
    }

    handlePointerDown(event: PointerEvent) {
        if (this.pointers.size >= 2) return; // ignore 3rd+ fingers
        event.preventDefault(); // no text selection / highlight while dragging
        try { this.canvas.setPointerCapture(event.pointerId); } catch (e) {}
        let pos = this.localPos(event);
        this.pointers.set(event.pointerId, pos);

        if (this.pointers.size === 1 && this.mode === 'idle') {
            if (event.shiftKey) {
                this.beginViewDrag();
            } else {
                this.beginVectorDraw(event.pointerId, pos);
            }
        } else if (this.pointers.size === 2 && event.pointerType !== 'mouse') {
            // Second finger: switch to panning.
            if (this.mode === 'draw') this.cancelVectorDraw();
            if (this.mode === 'pan') this.endViewDrag();
            this.beginViewDrag();
        }
    }

    handlePointerMove(event: PointerEvent) {
        if (!this.pointers.has(event.pointerId)) return;
        event.preventDefault();
        let pos = this.localPos(event);
        this.pointers.set(event.pointerId, pos);

        if (this.mode === 'draw' && event.pointerId === this.drawPointerId) {
            let end = pos.minus(this.camera.position);
            this.emit({
                inputArrow: { start: this.drawStart, delta: end.minus(this.drawStart) }
            });
        } else if (this.mode === 'pan') {
            this.camera.delta = this.focus().minus(this.panStart);
            this.emit({cameraUpdate: this.camera.position.plus(this.camera.delta)});
        }
    }

    handlePointerEnd(event: PointerEvent, cancelled: boolean) {
        if (!this.pointers.has(event.pointerId)) return;
        let pos = this.localPos(event);
        this.pointers.delete(event.pointerId);

        if (this.mode === 'draw' && event.pointerId === this.drawPointerId) {
            if (cancelled) {
                this.cancelVectorDraw();
            } else {
                let end = pos.minus(this.camera.position);
                this.emit({
                    newProjectileArrow: { start: this.drawStart, delta: end.minus(this.drawStart) }
                });
                this.drawPointerId = null;
                this.drawStart = null;
            }
        } else if (this.mode === 'pan') {
            this.endViewDrag();
        }

        // Don't let a leftover finger start drawing until everything is lifted.
        this.mode = this.pointers.size === 0 ? 'idle' : 'wait';
    }

    beginViewDrag() {
        this.mode = 'pan';
        this.panStart = this.focus();
        this.camera.delta = Vec();
    }

    endViewDrag() {
        this.camera.position = this.camera.delta.plus(this.camera.position);
        this.camera.delta = Vec();
        this.panStart = null;
    }

    beginVectorDraw(pointerId: number, startVec: Vector) {
        this.mode = 'draw';
        this.drawPointerId = pointerId;
        this.drawStart = startVec.minus(this.camera.position); // Correct for camera placement
    }

    cancelVectorDraw() {
        this.drawPointerId = null;
        this.drawStart = null;
        this.emit({inputArrow: null});
    }
}

export default Input;
export {
    InputEvent
}
