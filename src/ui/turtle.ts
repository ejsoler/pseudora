// Turtle graphics canvas. Logical coordinates: 400 x 400 units, origin in the centre,
// heading 0 = up, positive turns are clockwise.
import type { TurtleOp } from "../core/interpreter";

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
}

const SIZE = 400;

export class TurtleCanvas {
  private x = 0;
  private y = 0;
  private heading = 0;
  private down = true;
  private color = "black";
  private width = 2;
  private segments: Segment[] = [];
  private frame = 0;

  constructor(private canvas: HTMLCanvasElement) {
    new ResizeObserver(() => this.requestDraw()).observe(canvas);
    this.requestDraw();
  }

  reset(): void {
    this.x = 0;
    this.y = 0;
    this.heading = 0;
    this.down = true;
    this.color = "black";
    this.width = 2;
    this.segments = [];
    this.requestDraw();
  }

  apply(op: TurtleOp): void {
    switch (op.op) {
      case "forward": {
        const rad = (this.heading * Math.PI) / 180;
        const nx = this.x + Math.sin(rad) * op.distance;
        const ny = this.y - Math.cos(rad) * op.distance;
        if (this.down && op.draw) this.segments.push({ x1: this.x, y1: this.y, x2: nx, y2: ny, color: this.color, width: this.width });
        this.x = nx;
        this.y = ny;
        break;
      }
      case "turn":
        this.heading = (((this.heading + op.degrees) % 360) + 360) % 360;
        break;
      case "clear":
        this.segments = [];
        break;
      case "home":
        this.x = 0;
        this.y = 0;
        this.heading = 0;
        break;
      case "pen":
        this.down = op.down;
        this.color = op.color;
        this.width = op.width;
        break;
    }
    this.requestDraw();
  }

  private requestDraw(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private draw(): void {
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);

    const scale = Math.min(w, h) / SIZE;
    g.translate(w / 2, h / 2);
    g.scale(scale, scale);

    // axes
    g.strokeStyle = "#e7e9ef";
    g.lineWidth = 1 / scale;
    g.beginPath();
    g.moveTo(-SIZE, 0);
    g.lineTo(SIZE, 0);
    g.moveTo(0, -SIZE);
    g.lineTo(0, SIZE);
    g.stroke();

    g.lineCap = "round";
    g.lineJoin = "round";
    for (const s of this.segments) {
      g.strokeStyle = s.color;
      g.lineWidth = s.width;
      g.beginPath();
      g.moveTo(s.x1, s.y1);
      g.lineTo(s.x2, s.y2);
      g.stroke();
    }

    // the turtle: a small arrow pointing along the heading
    g.save();
    g.translate(this.x, this.y);
    g.rotate((this.heading * Math.PI) / 180);
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(7, 7);
    g.lineTo(0, 3);
    g.lineTo(-7, 7);
    g.closePath();
    g.fillStyle = this.down ? "#22a06b" : "#9aa3b5";
    g.globalAlpha = 0.9;
    g.fill();
    g.restore();
  }
}
