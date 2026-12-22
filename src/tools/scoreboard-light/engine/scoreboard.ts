import { createId } from '../../../shared/utils/id';

/** 多队记分牌纯逻辑：计分、撤销、局数、队伍增删与数据收敛。 */

export interface ScoreTeam {
  id: string;
  name: string;
  color: string;
  score: number;
}

export interface ScoreHistoryEntry {
  teamId: string;
  /** 实际生效的分数变化（可能因夹紧到 0 而小于请求值） */
  delta: number;
}

export interface ScoreboardState {
  teams: ScoreTeam[];
  game: number;
  history: ScoreHistoryEntry[];
}

export const MAX_TEAMS = 8;
export const MIN_TEAMS = 1;
export const MAX_SCORE = 9999;
export const MAX_HISTORY = 200;

export const TEAM_COLORS: readonly string[] = [
  '#D93829',
  '#2F6FB0',
  '#3F8F5B',
  '#D99A2B',
  '#2F7F8F',
  '#8A5A9E',
  '#B2536E',
  '#5C6673',
] as const;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_SCORE, Math.max(0, Math.round(value)));
}

function clampGame(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(999, Math.max(1, Math.round(value)));
}

function cleanName(value: string | undefined, fallback: string): string {
  const trimmed = typeof value === 'string' ? value.trim().slice(0, 20) : '';
  return trimmed || fallback;
}

export function createScoreboardState(): ScoreboardState {
  return {
    teams: [
      { id: createId('team'), name: '红队', color: TEAM_COLORS[0]!, score: 0 },
      { id: createId('team'), name: '蓝队', color: TEAM_COLORS[1]!, score: 0 },
    ],
    game: 1,
    history: [],
  };
}

/** 从任意存储数据恢复记分牌（至少保留一支队伍）。 */
export function sanitizeScoreboardState(raw: unknown): ScoreboardState {
  if (!raw || typeof raw !== 'object') return createScoreboardState();
  const source = raw as Record<string, unknown>;
  const rawTeams = Array.isArray(source.teams) ? source.teams : [];
  const teams: ScoreTeam[] = [];
  const ids = new Set<string>();

  for (const entry of rawTeams) {
    if (!entry || typeof entry !== 'object') continue;
    if (teams.length >= MAX_TEAMS) break;
    const item = entry as Record<string, unknown>;
    let id = typeof item.id === 'string' && item.id ? item.id : createId('team');
    if (ids.has(id)) id = createId('team');
    ids.add(id);
    teams.push({
      id,
      name: cleanName(typeof item.name === 'string' ? item.name : undefined, `队伍 ${teams.length + 1}`),
      color:
        typeof item.color === 'string' && HEX_COLOR.test(item.color)
          ? item.color
          : TEAM_COLORS[teams.length % TEAM_COLORS.length]!,
      score: clampScore(Number(item.score)),
    });
  }

  if (teams.length === 0) return createScoreboardState();

  const history: ScoreHistoryEntry[] = [];
  if (Array.isArray(source.history)) {
    for (const entry of source.history) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      if (typeof item.teamId !== 'string' || !ids.has(item.teamId)) continue;
      const delta = Number(item.delta);
      if (!Number.isFinite(delta) || delta === 0) continue;
      const rounded = Math.round(delta);
      if (rounded === 0) continue;
      history.push({ teamId: item.teamId, delta: rounded });
    }
  }

  return {
    teams,
    game: clampGame(Number(source.game)),
    history: history.slice(-MAX_HISTORY),
  };
}

export function addTeam(state: ScoreboardState, name?: string, color?: string, explicitId?: string): ScoreboardState {
  if (state.teams.length >= MAX_TEAMS) return state;
  const id = explicitId && !state.teams.some((team) => team.id === explicitId)
    ? explicitId
    : createId('team');
  return {
    ...state,
    teams: [
      ...state.teams,
      {
        id,
        name: cleanName(name, `队伍 ${state.teams.length + 1}`),
        color: color && HEX_COLOR.test(color) ? color : TEAM_COLORS[state.teams.length % TEAM_COLORS.length]!,
        score: 0,
      },
    ],
  };
}

export function removeTeam(state: ScoreboardState, teamId: string): ScoreboardState {
  if (state.teams.length <= MIN_TEAMS) return state;
  if (!state.teams.some((team) => team.id === teamId)) return state;
  return {
    ...state,
    teams: state.teams.filter((team) => team.id !== teamId),
    history: state.history.filter((entry) => entry.teamId !== teamId),
  };
}

export function renameTeam(state: ScoreboardState, teamId: string, name: string): ScoreboardState {
  return {
    ...state,
    teams: state.teams.map((team) =>
      team.id === teamId ? { ...team, name: cleanName(name, team.name) } : team,
    ),
  };
}

export function setTeamColor(state: ScoreboardState, teamId: string, color: string): ScoreboardState {
  if (!HEX_COLOR.test(color)) return state;
  return {
    ...state,
    teams: state.teams.map((team) => (team.id === teamId ? { ...team, color } : team)),
  };
}

/** 给队伍加 / 减分；结果夹紧到 0–9999，并记录实际变化供撤销。 */
export function applyScore(state: ScoreboardState, teamId: string, delta: number): ScoreboardState {
  if (!Number.isFinite(delta)) return state;
  const requested = Math.round(delta);
  if (requested === 0) return state;
  const team = state.teams.find((item) => item.id === teamId);
  if (!team) return state;
  const nextScore = clampScore(team.score + requested);
  const actualDelta = nextScore - team.score;
  if (actualDelta === 0) return state;
  return {
    ...state,
    teams: state.teams.map((item) => (item.id === teamId ? { ...item, score: nextScore } : item)),
    history: [...state.history, { teamId, delta: actualDelta }].slice(-MAX_HISTORY),
  };
}

/** 撤销最后一次计分；没有历史记录时原样返回。 */
export function undoScore(state: ScoreboardState): ScoreboardState {
  if (state.history.length === 0) return state;
  const last = state.history[state.history.length - 1]!;
  return {
    ...state,
    teams: state.teams.map((team) =>
      team.id === last.teamId ? { ...team, score: clampScore(team.score - last.delta) } : team,
    ),
    history: state.history.slice(0, -1),
  };
}

/** 重置全部比分、撤销历史与局数（回到第 1 局）。 */
export function resetScoreboard(state: ScoreboardState): ScoreboardState {
  return {
    ...state,
    teams: state.teams.map((team) => ({ ...team, score: 0 })),
    game: 1,
    history: [],
  };
}

export function nextGame(state: ScoreboardState): ScoreboardState {
  return { ...state, game: clampGame(state.game + 1) };
}

export function previousGame(state: ScoreboardState): ScoreboardState {
  return { ...state, game: clampGame(state.game - 1) };
}
