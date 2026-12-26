/** Native pointer capture keeps a held finger attached to the floating stick until it is released. */
type Point = { x: number; y: number };
const DEADZONE = 8,
  RADIUS = 46;
export class FloatingStick {
  private pointer: number | null = null;
  private origin: Point = { x: 0, y: 0 };
  private distance = 0;
  private mouse = false;
  vector: Point = { x: 0, y: 0 };
  constructor(
    private canvas: HTMLCanvasElement,
    private indicator: HTMLElement,
    private onTap: (x: number, y: number, touch: boolean) => void,
    private enabled: () => boolean,
    private onStart: (touch: boolean) => void,
  ) {
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.cancel);
    canvas.addEventListener("lostpointercapture", this.cancel);
    window.addEventListener("blur", this.reset);
    window.addEventListener("orientationchange", this.reset);
  }
  private down = (e: PointerEvent) => {
    if (
      this.pointer !== null ||
      !this.enabled() ||
      (e.pointerType === "mouse" && e.button !== 0)
    )
      return;
    e.preventDefault();
    this.pointer = e.pointerId;
    this.mouse = e.pointerType === "mouse";
    this.distance = 0;
    this.origin = { x: e.clientX, y: e.clientY };
    this.onStart(!this.mouse);
    if (!this.mouse) this.show(0, 0);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
  };
  private move = (e: PointerEvent) => {
    if (this.pointer !== e.pointerId) return;
    e.preventDefault();
    if (!this.enabled()) {
      this.reset();
      return;
    }
    const x = e.clientX - this.origin.x,
      y = e.clientY - this.origin.y,
      r = Math.hypot(x, y);
    this.distance = Math.max(this.distance, r);
    if (r > DEADZONE) {
      const d = Math.min(1, (r - DEADZONE) / (RADIUS - DEADZONE));
      this.vector = { x: (x / r) * d, y: (y / r) * d };
      this.show((x / r) * Math.min(r, RADIUS), (y / r) * Math.min(r, RADIUS));
    } else {
      this.vector = { x: 0, y: 0 };
      if (!this.mouse) this.show(0, 0);
    }
  };
  private show(x: number, y: number) {
    this.indicator.hidden = false;
    this.indicator.style.left = this.origin.x + "px";
    this.indicator.style.top = this.origin.y + "px";
    this.indicator.querySelector("span")!.style.transform =
      "translate(" + x + "px," + y + "px)";
  }
  private up = (e: PointerEvent) => {
    if (this.pointer !== e.pointerId) return;
    e.preventDefault();
    const tap = this.distance <= DEADZONE && this.enabled(),
      touch = !this.mouse;
    this.reset();
    if (tap) {
      let rect = this.canvas.getBoundingClientRect();
      this.onTap(
        ((e.clientX - rect.left) * this.canvas.width) / rect.width,
        ((e.clientY - rect.top) * this.canvas.height) / rect.height,
        touch,
      );
    }
  };
  private cancel = (e: PointerEvent) => {
    if (e.pointerId === this.pointer) this.reset();
  };
  reset = () => {
    const id = this.pointer;
    this.pointer = null;
    this.vector = { x: 0, y: 0 };
    this.indicator.hidden = true;
    if (id !== null) {
      try {
        if (this.canvas.hasPointerCapture(id))
          this.canvas.releasePointerCapture(id);
      } catch {}
    }
  };
}
