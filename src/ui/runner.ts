// Drives the interpreter: continuous run at a chosen speed, single step, pause, stop, input.
import type { DataType, Program } from "../core/model";
import { type Event, Interpreter, RuntimeError, type TurtleOp } from "../core/interpreter";

export type RunState = "idle" | "running" | "paused" | "waiting-input";

export interface RunnerHooks {
  output(text: string, newline: boolean): void;
  requestInput(variable: string, type: DataType): void;
  highlight(blockId: string | null, funcName: string | null): void;
  stateChanged(state: RunState): void;
  finished(error: RuntimeError | null, func: string | null): void;
  refreshVariables(interp: Interpreter): void;
  turtle(op: TurtleOp): void;
  breakpoint(): void;
  /** Resolves with the file's text, or undefined if it cannot be read. */
  readFile(path: string): Promise<string | undefined>;
  writeFile(path: string, content: string): Promise<void>;
}

// Delay between blocks for each speed setting (ms). 0 = as fast as possible.
const DELAYS = [900, 450, 180, 50, 0];

export class Runner {
  state: RunState = "idle";
  speed = 2;
  private interp: Interpreter | null = null;
  private gen: Generator<Event, void, string | undefined> | null = null;
  private timer: number | null = null;
  private lastFunc: string | null = null;
  private continuous = false;
  private waitingIo = false;

  constructor(private hooks: RunnerHooks) {}

  get active(): boolean {
    return this.state !== "idle";
  }

  private start(program: Program): void {
    // Run a deep copy so edits made while paused do not corrupt the running program.
    const snapshot = JSON.parse(JSON.stringify(program)) as Program;
    this.interp = new Interpreter(snapshot, { output: (t, nl) => this.hooks.output(t, nl), turtle: (op) => this.hooks.turtle(op) });
    this.waitingIo = false;
    this.gen = this.interp.run();
  }

  run(program: Program): void {
    if (!this.gen) this.start(program);
    this.continuous = true;
    this.setState("running");
    if (!this.waitingIo) this.schedule();
  }

  step(program: Program): void {
    if (this.state === "waiting-input" || this.waitingIo) return;
    if (!this.gen) this.start(program);
    this.continuous = false;
    this.clearTimer();
    this.advance(undefined, 1);
  }

  pause(): void {
    if (this.state !== "running") return;
    this.continuous = false;
    this.clearTimer();
    this.setState("paused");
    if (this.interp) this.hooks.refreshVariables(this.interp);
  }

  stop(): void {
    this.clearTimer();
    this.waitingIo = false;
    this.gen = null;
    this.interp = null;
    this.continuous = false;
    this.hooks.highlight(null, null);
    this.setState("idle");
  }

  provideInput(text: string): void {
    if (this.state !== "waiting-input") return;
    this.hooks.output(text, true); // echo what the user typed
    this.setState(this.continuous ? "running" : "paused");
    this.advance(text, this.continuous ? Infinity : 1);
  }

  private schedule(): void {
    this.clearTimer();
    const delay = DELAYS[this.speed] ?? 0;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      if (this.state !== "running") return;
      // At full speed, run many blocks per tick but keep the UI responsive.
      this.advance(undefined, delay === 0 ? 5000 : 1);
    }, delay);
  }

  /** Executes up to `budget` block steps. `error` is thrown into the program instead of resuming it. */
  private advance(input: string | undefined, budget: number, error?: RuntimeError): void {
    if (!this.gen || !this.interp || this.waitingIo) return;
    let nextInput = input;
    let pendingError = error;
    let steps = 0;
    const fast = DELAYS[this.speed] === 0 && this.continuous;
    try {
      for (;;) {
        const r = pendingError ? this.gen.throw(pendingError) : this.gen.next(nextInput);
        nextInput = undefined;
        pendingError = undefined;
        if (r.done) {
          this.finish(null);
          return;
        }
        const ev = r.value;
        if (ev.type === "input") {
          this.hooks.highlight(this.interp.currentBlock, this.lastFunc);
          this.hooks.refreshVariables(this.interp);
          this.setState("waiting-input");
          this.hooks.requestInput(ev.variable, ev.varType);
          return;
        }
        if (ev.type === "breakpoint") {
          if (!this.continuous) continue; // when stepping, the block was already a stop
          this.continuous = false;
          this.clearTimer();
          this.hooks.highlight(ev.id, this.lastFunc);
          this.hooks.refreshVariables(this.interp);
          this.setState("paused");
          this.hooks.breakpoint();
          return;
        }
        if (ev.type === "file-read" || ev.type === "file-write") {
          this.waitForIo(ev, Math.max(1, budget - steps));
          return;
        }
        this.lastFunc = ev.func;
        steps++;
        if (steps >= budget) {
          this.hooks.highlight(ev.id, ev.func);
          this.hooks.refreshVariables(this.interp);
          break;
        }
        if (!fast) {
          this.hooks.highlight(ev.id, ev.func);
        }
      }
    } catch (e) {
      const err = e instanceof RuntimeError ? e : new RuntimeError(String((e as Error)?.message ?? e));
      this.finish(err);
      return;
    }
    if (this.continuous && this.state === "running") this.schedule();
    else this.setState("paused");
  }

  private waitForIo(ev: Event & { type: "file-read" | "file-write" }, budget: number): void {
    this.waitingIo = true;
    const gen = this.gen;
    const job: Promise<string | undefined> = ev.type === "file-read" ? this.hooks.readFile(ev.path) : this.hooks.writeFile(ev.path, ev.content).then(() => undefined);
    job.then(
      (result) => {
        if (this.gen !== gen) return; // stopped meanwhile
        this.waitingIo = false;
        this.advance(result, budget);
      },
      (err) => {
        if (this.gen !== gen) return;
        this.waitingIo = false;
        this.advance(undefined, budget, new RuntimeError(`Could not save '${ev.path}': ${(err as Error)?.message ?? err}`));
      },
    );
  }

  private finish(err: RuntimeError | null): void {
    this.clearTimer();
    if (this.interp) this.hooks.refreshVariables(this.interp);
    const func = this.lastFunc;
    this.gen = null;
    this.interp = null;
    this.continuous = false;
    this.setState("idle");
    this.hooks.finished(err, func);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private setState(s: RunState): void {
    if (this.state === s) return;
    this.state = s;
    this.hooks.stateChanged(s);
  }
}
