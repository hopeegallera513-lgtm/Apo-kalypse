export type LoadTaskId =
  | 'save'
  | 'webgl'
  | 'postfx'
  | 'palette'
  | 'world'
  | 'entities'
  | 'shadersCombat'
  | 'shadersLobby'
  | 'portraits';

export type EngineLoadTaskId =
  | 'webgl'
  | 'postfx'
  | 'palette'
  | 'world'
  | 'entities'
  | 'shadersCombat'
  | 'shadersLobby';

export type LoadTaskStatus = 'pending' | 'active' | 'done';

export interface LoadTaskState {
  id: LoadTaskId;
  label: string;
  detail: string;
  weight: number;
  fraction: number;
  status: LoadTaskStatus;
  kind: 'app' | 'engine';
}

export interface LoadProgressSnapshot {
  percent: number;
  progressRatio: number;
  isComplete: boolean;
  activeTaskId: LoadTaskId | null;
  activeLabel: string;
  activeDetail: string;
  completedCount: number;
  totalCount: number;
  steps: readonly LoadTaskState[];
}

export interface EngineLoadStageUpdate {
  id: EngineLoadTaskId;
  fraction: number;
  detail?: string;
}

const INITIAL_TASK_DEFS: ReadonlyArray<
  Omit<LoadTaskState, 'fraction' | 'status'>
> = [
  {
    id: 'save',
    label: 'Hydrating Save Profile',
    detail: 'Restoring local progression & settings',
    weight: 8,
    kind: 'app',
  },
  {
    id: 'webgl',
    label: 'Initializing Graphics Engine',
    detail: 'Creating WebGL2 context & sky environment',
    weight: 10,
    kind: 'engine',
  },
  {
    id: 'postfx',
    label: 'Configuring Post-Processing',
    detail: 'Allocating bloom, mist & camera pipelines',
    weight: 8,
    kind: 'engine',
  },
  {
    id: 'palette',
    label: 'Synthesizing World Materials',
    detail: 'Generating PBR terrain & architecture textures',
    weight: 10,
    kind: 'engine',
  },
  {
    id: 'world',
    label: 'Constructing Kidapawan World',
    detail: 'Building Plaza landmarks & Combat sectors',
    weight: 24,
    kind: 'engine',
  },
  {
    id: 'entities',
    label: 'Preparing Hero & Combat Units',
    detail: 'Assembling Servant rig, enemy models & FX pools',
    weight: 14,
    kind: 'engine',
  },
  {
    id: 'shadersCombat',
    label: 'Compiling Combat Shaders',
    detail: 'Pre-warming Combat District GPU programs',
    weight: 10,
    kind: 'engine',
  },
  {
    id: 'shadersLobby',
    label: 'Finalizing Plaza Lighting',
    detail: 'Pre-warming Kidapawan Plaza GPU programs',
    weight: 10,
    kind: 'engine',
  },
  {
    id: 'portraits',
    label: 'Loading Servant Portraits',
    detail: 'Caching 0 / 7 class artworks',
    weight: 6,
    kind: 'app',
  },
];

export function createInitialLoadTasks(): LoadTaskState[] {
  return INITIAL_TASK_DEFS.map((def) => ({
    ...def,
    fraction: 0,
    status: 'pending',
  }));
}

export function resetEngineLoadTasks(tasks: readonly LoadTaskState[]): LoadTaskState[] {
  const defaults = new Map(INITIAL_TASK_DEFS.map((d) => [d.id, d]));
  return tasks.map((task) => {
    if (task.kind !== 'engine') return task;
    const def = defaults.get(task.id);
    return {
      ...task,
      detail: def ? def.detail : task.detail,
      fraction: 0,
      status: 'pending',
    };
  });
}

export function updateLoadTask(
  tasks: readonly LoadTaskState[],
  id: LoadTaskId,
  fraction: number,
  detail?: string,
  options?: { markActive?: boolean }
): LoadTaskState[] {
  const clamped = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  let changed = false;

  const next = tasks.map((task) => {
    if (task.id !== id) {
      // If a new engine task becomes active, demote any previously active engine task that hasn't finished
      if (
        options?.markActive &&
        task.kind === 'engine' &&
        task.status === 'active' &&
        task.fraction < 1
      ) {
        changed = true;
        return { ...task, status: 'pending' as const };
      }
      return task;
    }

    const monotonicFraction = Math.max(task.fraction, clamped);
    const nextStatus: LoadTaskStatus =
      monotonicFraction >= 1
        ? 'done'
        : options?.markActive || monotonicFraction > 0
        ? 'active'
        : task.status;
    const nextDetail = detail !== undefined ? detail : task.detail;

    if (
      monotonicFraction === task.fraction &&
      nextStatus === task.status &&
      nextDetail === task.detail
    ) {
      return task;
    }

    changed = true;
    return {
      ...task,
      fraction: monotonicFraction,
      status: nextStatus,
      detail: nextDetail,
    };
  });

  return changed ? next : (tasks as LoadTaskState[]);
}

export function computeLoadSnapshot(tasks: readonly LoadTaskState[]): LoadProgressSnapshot {
  let totalWeight = 0;
  let weightedDone = 0;
  let completedCount = 0;

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    totalWeight += t.weight;
    weightedDone += t.weight * t.fraction;
    if (t.fraction >= 1) {
      completedCount++;
    }
  }

  const totalCount = tasks.length;
  const isComplete = totalCount > 0 && completedCount === totalCount;
  const rawRatio = totalWeight > 0 ? weightedDone / totalWeight : 1;
  const progressRatio = isComplete ? 1 : Math.min(0.995, Math.max(0, rawRatio));
  const percent = isComplete ? 100 : Math.min(99, Math.max(0, Math.round(rawRatio * 100)));

  // Pick the active engine stage first if active, otherwise any active task, otherwise first incomplete task
  const activeTask =
    tasks.find((t) => t.kind === 'engine' && t.status === 'active' && t.fraction < 1) ??
    tasks.find((t) => t.status === 'active' && t.fraction < 1) ??
    tasks.find((t) => t.fraction < 1) ??
    null;

  return {
    percent,
    progressRatio,
    isComplete,
    activeTaskId: activeTask ? activeTask.id : null,
    activeLabel: isComplete
      ? 'Kidapawan Sanctuary Ready'
      : activeTask?.label ?? 'Preparing Game',
    activeDetail: isComplete
      ? 'All sectors, shaders & portraits ready'
      : activeTask?.detail ?? 'Starting subsystems',
    completedCount,
    totalCount,
    steps: tasks,
  };
}
