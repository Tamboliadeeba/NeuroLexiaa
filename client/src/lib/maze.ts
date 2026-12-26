/**
 * maze.ts — Seeded maze generator for Trip to Space
 *
 * Algorithm: Recursive backtracking (DFS)
 *   - Guaranteed perfect maze (exactly one path between any two cells)
 *   - Always solvable from (0,0) to (size-1, size-1)
 *
 * Wall format: `"r1,c1-r2,c2"` where (r1,c1) < (r2,c2) lexicographically.
 *
 * Obstacle logic:
 *   - Placed on non-start, non-goal, non-critical-path cells
 *   - After every player move they advance one step along a pre-computed
 *     patrol path (loop). They never block the goal or the start.
 */

export interface MazeCell {
  row: number;
  col: number;
}

export interface Obstacle {
  id: number;
  pos: MazeCell;
  patrol: MazeCell[]; // cyclic patrol route
  patrolIndex: number;
}

export interface MazeState {
  size: number;
  walls: Set<string>;
  start: MazeCell;
  goal: MazeCell;
  solution: MazeCell[]; // BFS shortest path
  obstacles: Obstacle[];
}

// ── Seeded LCG ────────────────────────────────────────────────────────────────

function makeLcg(seed: number) {
  let s = seed >>> 0;
  return function rng(): number {
    s = ((s * 1664525 + 1013904223) | 0) >>> 0;
    return s / 0x100000000;
  };
}

// ── Wall key ─────────────────────────────────────────────────────────────────

export function wallKey(r1: number, c1: number, r2: number, c2: number): string {
  return r1 < r2 || (r1 === r2 && c1 < c2)
    ? `${r1},${c1}-${r2},${c2}`
    : `${r2},${c2}-${r1},${c1}`;
}

export function hasWall(walls: Set<string>, r1: number, c1: number, r2: number, c2: number): boolean {
  return walls.has(wallKey(r1, c1, r2, c2));
}

const DIRS: Array<[number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// ── Generate maze via recursive backtracking ──────────────────────────────────

function buildMaze(size: number, rng: () => number): Set<string> {
  const walls = new Set<string>();
  // Add all walls
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (r + 1 < size) walls.add(wallKey(r, c, r + 1, c));
      if (c + 1 < size) walls.add(wallKey(r, c, r, c + 1));
    }
  }

  const visited = new Set<string>();
  const stack: MazeCell[] = [{ row: 0, col: 0 }];
  visited.add('0,0');

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const neighbors: Array<[number, number]> = [];
    for (const [dr, dc] of DIRS) {
      const nr = cur.row + dr; const nc = cur.col + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited.has(`${nr},${nc}`)) {
        neighbors.push([nr, nc]);
      }
    }
    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const idx = Math.floor(rng() * neighbors.length);
      const [nr, nc] = neighbors[idx];
      walls.delete(wallKey(cur.row, cur.col, nr, nc));
      visited.add(`${nr},${nc}`);
      stack.push({ row: nr, col: nc });
    }
  }

  return walls;
}

// ── BFS shortest path ─────────────────────────────────────────────────────────

export function bfsPath(
  walls: Set<string>,
  start: MazeCell,
  goal: MazeCell,
  size: number,
): MazeCell[] | null {
  const visited = new Set<string>();
  const prev = new Map<string, MazeCell | null>();
  const queue: MazeCell[] = [start];
  const sk = `${start.row},${start.col}`;
  visited.add(sk);
  prev.set(sk, null);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.row === goal.row && cur.col === goal.col) {
      // Reconstruct
      const path: MazeCell[] = [];
      let node: MazeCell | null = cur;
      while (node) {
        path.unshift(node);
        node = prev.get(`${node.row},${node.col}`) ?? null;
      }
      return path;
    }
    for (const [dr, dc] of DIRS) {
      const nr = cur.row + dr; const nc = cur.col + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (hasWall(walls, cur.row, cur.col, nr, nc)) continue;
      const nk = `${nr},${nc}`;
      if (!visited.has(nk)) {
        visited.add(nk);
        prev.set(nk, cur);
        queue.push({ row: nr, col: nc });
      }
    }
  }
  return null;
}

// ── Generate patrol paths for obstacles ──────────────────────────────────────

function buildPatrol(
  walls: Set<string>,
  start: MazeCell,
  size: number,
  rng: () => number,
  blockedCells: Set<string>,
): MazeCell[] {
  // DFS up to 6 cells for a patrol loop; avoid blocked cells
  const patrol: MazeCell[] = [start];
  const patrolSet = new Set<string>([`${start.row},${start.col}`]);

  for (let step = 0; step < 5; step++) {
    const cur = patrol[patrol.length - 1];
    const options: MazeCell[] = [];
    for (const [dr, dc] of DIRS) {
      const nr = cur.row + dr; const nc = cur.col + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (hasWall(walls, cur.row, cur.col, nr, nc)) continue;
      const nk = `${nr},${nc}`;
      if (patrolSet.has(nk) || blockedCells.has(nk)) continue;
      options.push({ row: nr, col: nc });
    }
    if (options.length === 0) break;
    const next = options[Math.floor(rng() * options.length)];
    patrol.push(next);
    patrolSet.add(`${next.row},${next.col}`);
  }

  return patrol;
}

// ── Main generator ────────────────────────────────────────────────────────────

export function generateMaze(level: number, seed: number): MazeState {
  const size = level <= 3 ? 4 : level <= 6 ? 6 : 8;
  const rng = makeLcg(seed);

  const walls = buildMaze(size, rng);
  const start: MazeCell = { row: 0, col: 0 };
  const goal: MazeCell = { row: size - 1, col: size - 1 };

  const solution = bfsPath(walls, start, goal, size)!;
  const solutionSet = new Set(solution.map(c => `${c.row},${c.col}`));

  // Obstacles only on levels 7+ (8x8)
  const obstacles: Obstacle[] = [];
  if (size === 8) {
    // Place 2 obstacles on non-solution, non-start, non-goal cells
    const blocked = new Set<string>([
      `${start.row},${start.col}`,
      `${goal.row},${goal.col}`,
      ...solutionSet,
    ]);

    let placed = 0;
    for (let r = 0; r < size && placed < 2; r++) {
      for (let c = 0; c < size && placed < 2; c++) {
        const ck = `${r},${c}`;
        if (blocked.has(ck)) continue;
        // Need at least one open neighbor to patrol
        const hasNeighbor = DIRS.some(([dr, dc]) => {
          const nr = r + dr; const nc = c + dc;
          if (nr < 0 || nr >= size || nc < 0 || nc >= size) return false;
          return !hasWall(walls, r, c, nr, nc) && !blocked.has(`${nr},${nc}`);
        });
        if (!hasNeighbor) continue;
        const pos: MazeCell = { row: r, col: c };
        const patrol = buildPatrol(walls, pos, size, rng, blocked);
        obstacles.push({ id: placed, pos, patrol, patrolIndex: 0 });
        // Mark all patrol cells as blocked for next obstacle
        patrol.forEach(p => blocked.add(`${p.row},${p.col}`));
        placed++;
      }
    }
  }

  return { size, walls, start, goal, solution, obstacles };
}

// ── Advance obstacles one step (called after each player move) ────────────────

export function advanceObstacles(obstacles: Obstacle[]): Obstacle[] {
  return obstacles.map(ob => {
    if (ob.patrol.length <= 1) return ob;
    const nextIndex = (ob.patrolIndex + 1) % ob.patrol.length;
    return { ...ob, pos: ob.patrol[nextIndex], patrolIndex: nextIndex };
  });
}

// ── Check if a cell is blocked by an obstacle ─────────────────────────────────

export function isObstacleAt(obstacles: Obstacle[], row: number, col: number): boolean {
  return obstacles.some(ob => ob.pos.row === row && ob.pos.col === col);
}
