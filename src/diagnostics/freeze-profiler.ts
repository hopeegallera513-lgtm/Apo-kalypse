// src/diagnostics/freeze-profiler.ts
// Freeze-diagnostics telemetry module for Apo-kalypse
// Engine-agnostic with adapter hooks for the host game engine
// Provides frame-time instrumentation, p95/p99 histogram, start/stop capture, and typed FreezeEvent emission

export enum FreezeType {
	Hard = "hard",
	Hitch = "hitch",
	Progressive = "progressive",
	Load = "load",
	Physics = "physics",
}

/** Budget thresholds used to classify freezes and hitches. */
export interface ProfilingBudget {
	maxFrameMs: number;
	maxMainThreadBlockMs: number;
	maxPhysicsStepMs: number;
	maxHeapGrowthPctPerMin: number;
	maxSyncAssetLoadMs: number;
}

/** Typed telemetry record emitted per captured frame. */
export interface FreezeEvent {
	timestamp: number;
	durationMs: number;
	type: FreezeType;
	frameDeltaMs: number;
	audioLooped: boolean;
	inputQueueDepth: number;
	heapDeltaMB: number;
	physicsStepMs: number;
	activeScene: string;
}

/** Minimal adapter contract the host engine must implement.
 *  The profiler remains engine-agnostic; the host provides concrete values each frame. */
export interface FreezeProfilerAdapter {
	/** Milliseconds since the previous captured frame. */
	getFrameDeltaMs(): number;
	/** Main-thread blocking time (file I/O, JSON parsing, GC, etc.). */
	getMainThreadBlockMs(): number;
	/** Heap growth delta in MB since last capture. */
	getHeapDeltaMB(): number;
	/** Physics step time in milliseconds. */
	getPhysicsStepMs(): number;
	/** Synchronous asset-load wait time in milliseconds. */
	getSyncAssetLoadMs(): number;
	/** Name of the currently active scene / level. */
	getActiveScene(): string;
	/** Whether the audio system is currently in a loop/hold state. */
	isAudioLooped(): boolean;
	/** Current depth of the input event queue. */
	getInputQueueDepth(): number;
}

/** Histogram snapshot returned by the profiler. */
export interface FrameTimeHistogram {
	p95: number;
	p99: number;
	min: number;
	max: number;
	avg: number;
	sampleCount: number;
}

/** Production-ready freeze-diagnostics telemetry module.
 *  Instrument once per frame, then query histograms or emit FreezeEvent records. */
export class FreezeProfiler {
	private readonly budget: ProfilingBudget;
	private readonly adapter: FreezeProfilerAdapter;
	private readonly frameDeltas: number[] = [];
	private readonly mainThreadBlocks: number[] = [];
	private readonly heapDeltas: number[] = [];
	private readonly physicsSteps: number[] = [];
	private readonly syncAssetLoads: number[] = [];
	private readonly audioLoopedFlags: boolean[] = [];
	private readonly inputQueueDepths: number[] = [];
	private readonly activeScenes: string[] = [];
	private isCapturing = false;
	private frameIndex = 0;

	constructor(budget: ProfilingBudget, adapter: FreezeProfilerAdapter) {
		if (!budget) throw new Error("FreezeProfiler: budget is required");
		if (!adapter) throw new Error("FreezeProfiler: adapter is required");
		this.budget = budget;
		this.adapter = adapter;
	}

	/** Start capturing telemetry. Resets internal buffers. */
	start(): void {
		if (this.isCapturing) return;
		this.isCapturing = true;
		this.frameIndex = 0;
		this._clearBuffers();
	}

	/** Stop capturing telemetry. */
	stop(): void {
		this.isCapturing = false;
	}

	/** Call once per game loop frame while capturing is active. */
	recordFrame(): void {
		if (!this.isCapturing) return;

		try {
			const fd = this.adapter.getFrameDeltaMs();
			const mtb = this.adapter.getMainThreadBlockMs();
			const hd = this.adapter.getHeapDeltaMB();
			const ps = this.adapter.getPhysicsStepMs();
			const sal = this.adapter.getSyncAssetLoadMs();
			const al = this.adapter.isAudioLooped();
			const iqd = this.adapter.getInputQueueDepth();
			const scene = this.adapter.getActiveScene();

			this.frameDeltas.push(fd);
			this.mainThreadBlocks.push(mtb);
			this.heapDeltas.push(hd);
			this.physicsSteps.push(ps);
			this.syncAssetLoads.push(sal);
			this.audioLoopedFlags.push(al);
			this.inputQueueDepths.push(iqd);
			this.activeScenes.push(scene);

			this._trimBuffers(1000); // keep last 1k frames
			this.frameIndex++;
		} catch (e) {
			// Adapter may throw if engine state is invalid; log and continue
			console.warn("FreezeProfiler: adapter error during recordFrame", e);
		}
	}

	/** Attempts to classify and emit a FreezeEvent if the most recent frame exceeds budget thresholds.
	 *  Returns the FreezeEvent if a freeze/hitch is detected, otherwise null. */
	tryEmitFreezeEvent(): FreezeEvent | null {
		if (this.frameDeltas.length === 0) return null;

		const fd = this.frameDeltas[this.frameDeltas.length - 1];
		const mtb = this.mainThreadBlocks[this.mainThreadBlocks.length - 1];
		const hd = this.heapDeltas[this.heapDeltas.length - 1];
		const ps = this.physicsSteps[this.physicsSteps.length - 1];
		const sal = this.syncAssetLoads[this.syncAssetLoads.length - 1];
		const al = this.audioLoopedFlags[this.audioLoopedFlags.length - 1];
		const iqd = this.inputQueueDepths[this.inputQueueDepths.length - 1];
		const scene = this.activeScenes[this.activeScenes.length - 1];

		const now = Date.now();

		// Determine freeze type based on which budget is primarily violated
		let type: FreezeType = FreezeType.Hitch;

		if (fd > this.budget.maxFrameMs) {
			if (mtb > this.budget.maxMainThreadBlockMs) type = FreezeType.Hard;
			else if (ps > this.budget.maxPhysicsStepMs) type = FreezeType.Physics;
			else if (sal > this.budget.maxSyncAssetLoadMs) type = FreezeType.Load;
			else type = FreezeType.Hitch;
		} else if (mtb > this.budget.maxMainThreadBlockMs) {
			type = FreezeType.Hard;
		} else if (ps > this.budget.maxPhysicsStepMs) {
			type = FreezeType.Physics;
		} else if (sal > this.budget.maxSyncAssetLoadMs) {
			type = FreezeType.Load;
		} else {
			// No budget violation – return null
			return null;
		}

		return {
			timestamp: now,
			durationMs: fd,
			type,
			frameDeltaMs: fd,
			audioLooped: al,
			inputQueueDepth: iqd,
			heapDeltaMB: hd,
			physicsStepMs: ps,
			activeScene: scene,
		};
	}

	/** Returns a FrameTimeHistogram computed from all recorded frame deltas. */
	getHistogram(): FrameTimeHistogram {
		if (this.frameDeltas.length === 0) {
			return { p95: 0, p99: 0, min: 0, max: 0, avg: 0, sampleCount: 0 };
		}

		const sorted = [...this.frameDeltas].sort((a, b) => a - b);
		const sampleCount = sorted.length;
		const min = sorted[0];
		const max = sorted[sampleCount - 1];
		const avg = sorted.reduce((sum, val) => sum + val, 0) / sampleCount;

		const p95Index = Math.ceil(0.95 * sampleCount) - 1;
		const p99Index = Math.ceil(0.99 * sampleCount) - 1;
		const p95 = sorted[Math.max(0, Math.min(sampleCount - 1, p95Index))];
		const p99 = sorted[Math.max(0, Math.min(sampleCount - 1, p99Index))];

		return { p95, p99, min, max, avg, sampleCount };
	}

	private _clearBuffers(): void {
		this.frameDeltas.length = 0;
		this.mainThreadBlocks.length = 0;
		this.heapDeltas.length = 0;
		this.physicsSteps.length = 0;
		this.syncAssetLoads.length = 0;
		this.audioLoopedFlags.length = 0;
		this.inputQueueDepths.length = 0;
		this.activeScenes.length = 0;
	}

	private _trimBuffers(maxSize: number): void {
		const over = this.frameDeltas.length - maxSize;
		if (over > 0) {
			this.frameDeltas.splice(0, over);
			this.mainThreadBlocks.splice(0, over);
			this.heapDeltas.splice(0, over);
			this.physicsSteps.splice(0, over);
			this.syncAssetLoads.splice(0, over);
			this.audioLoopedFlags.splice(0, over);
			this.inputQueueDepths.splice(0, over);
			this.activeScenes.splice(0, over);
		}
	}
}

/** Default budget tuned for a 60 Hz target (16.67 ms per frame). */
export const DEFAULT_PROFILING_BUDGET: ProfilingBudget = {
	maxFrameMs: 16.67,
	maxMainThreadBlockMs: 8,
	maxPhysicsStepMs: 6,
	maxHeapGrowthPctPerMin: 5,
	maxSyncAssetLoadMs: 2,
};

/** Example minimal adapter for a Unity-like host.
 *  The host game should instantiate FreezeProfiler with its own adapter. */
export class UnityAdapter implements FreezeProfilerAdapter {
	private readonly _lastFrameTime = performance.now();

	getFrameDeltaMs(): number {
		const now = performance.now();
		const delta = now - this._lastFrameTime;
		this._lastFrameTime = now;
		return delta;
	}

	getMainThreadBlockMs(): number {
		// Unity: Profile.GetLastMainThreadBlockTime() or custom instrumentation
		return 0; // placeholder – host must replace with real measurement
	}

	getHeapDeltaMB(): number {
		// Unity: GC.GetTotalAllocatedMemoryLong() / (1024 * 1024) – delta since last frame
		return 0;
	}

	getPhysicsStepMs(): number {
		// Unity: Fixed timestep duration or profile
		return 0;
	}

	getSyncAssetLoadMs(): number {
		// Unity: Track synchronous AssetBundle/Resources loads
		return 0;
	}

	getActiveScene(): string {
		// Unity: UnityEngine.SceneManagement.SceneManager.GetActiveScene().name
		return "unknown";
	}

	isAudioLooped(): boolean {
		// Unity: AudioListener.pause or custom state
		return false;
	}

	getInputQueueDepth(): number {
		// Unity: input system queue depth or custom
		return 0;
	}
}