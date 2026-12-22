import { describe, expect, it } from 'vitest';
import {
  MAX_TEAMS,
  addTeam,
  applyScore,
  createScoreboardState,
  nextGame,
  previousGame,
  removeTeam,
  renameTeam,
  resetScoreboard,
  sanitizeScoreboardState,
  setTeamColor,
  undoScore,
  type ScoreboardState,
} from './scoreboard';

describe('scoreboard-light 记分牌纯逻辑', () => {
  it('默认创建红蓝两队，计分与撤销精确对应', () => {
    const state = createScoreboardState();
    expect(state.teams).toHaveLength(2);
    const red = state.teams[0]!;
    const afterPlus2 = applyScore(state, red.id, 2);
    expect(afterPlus2.teams[0]!.score).toBe(2);
    expect(afterPlus2.history).toEqual([{ teamId: red.id, delta: 2 }]);
    const afterMinus1 = applyScore(afterPlus2, red.id, -1);
    expect(afterMinus1.teams[0]!.score).toBe(1);
    const undone = undoScore(afterMinus1);
    expect(undone.teams[0]!.score).toBe(2);
    expect(undoScore(undone).teams[0]!.score).toBe(0);
    expect(undoScore(undoScore(undone)).teams[0]!.score).toBe(0);
  });

  it('分数夹紧到 0 与 9999，撤销只回退实际生效的变化', () => {
    const base = createScoreboardState();
    const red = base.teams[0]!;
    expect(applyScore(base, red.id, -1)).toBe(base);

    const nearMax: ScoreboardState = {
      ...base,
      teams: base.teams.map((team, index) => (index === 0 ? { ...team, score: 9998 } : team)),
    };
    const capped = applyScore(nearMax, red.id, 5);
    expect(capped.teams[0]!.score).toBe(9999);
    expect(capped.history[capped.history.length - 1]).toEqual({ teamId: red.id, delta: 1 });
    expect(undoScore(capped).teams[0]!.score).toBe(9998);
    expect(applyScore(base, 'missing', 1)).toBe(base);
    expect(applyScore(base, red.id, 0)).toBe(base);
  });

  it('局数前进 / 后退并夹紧到至少第 1 局', () => {
    const state = createScoreboardState();
    expect(nextGame(state).game).toBe(2);
    expect(nextGame(nextGame(state)).game).toBe(3);
    expect(previousGame(state).game).toBe(1);
    expect(previousGame(nextGame(state)).game).toBe(1);
  });

  it('重置清空比分、历史并回到第 1 局，同时保留队伍', () => {
    let state = createScoreboardState();
    const red = state.teams[0]!;
    state = applyScore(state, red.id, 3);
    state = nextGame(state);
    const reset = resetScoreboard(state);
    expect(reset.teams.map((team) => team.score)).toEqual([0, 0]);
    expect(reset.history).toEqual([]);
    expect(reset.game).toBe(1);
    expect(reset.teams.map((team) => team.id)).toEqual(state.teams.map((team) => team.id));
  });

  it('队伍增删、改名与色标，数量夹紧在 1–8', () => {
    let state = createScoreboardState();
    state = addTeam(state, '绿队', '#3F8F5B');
    expect(state.teams).toHaveLength(3);
    while (state.teams.length < MAX_TEAMS) state = addTeam(state);
    expect(state.teams).toHaveLength(MAX_TEAMS);
    expect(addTeam(state)).toBe(state);

    state = renameTeam(state, state.teams[2]!.id, '  主队  ');
    expect(state.teams[2]!.name).toBe('主队');
    state = setTeamColor(state, state.teams[2]!.id, '#112233');
    expect(state.teams[2]!.color).toBe('#112233');
    expect(setTeamColor(state, state.teams[2]!.id, 'bad')).toBe(state);

    let reduced = state;
    while (reduced.teams.length > 1) reduced = removeTeam(reduced, reduced.teams[0]!.id);
    expect(reduced.teams).toHaveLength(1);
    expect(removeTeam(reduced, reduced.teams[0]!.id)).toBe(reduced);
  });

  it('坏存储数据收敛为合法记分牌', () => {
    expect(sanitizeScoreboardState(null).teams).toHaveLength(2);
    const sanitized = sanitizeScoreboardState({
      teams: [
        { id: 'a', name: '甲', color: 'bad', score: '12' },
        { id: 'b', name: '', color: '#3F8F5B', score: -10 },
        'bad',
      ],
      game: 0,
      history: [
        { teamId: 'a', delta: 3 },
        { teamId: 'b', delta: 0 },
        { teamId: 'ghost', delta: 1 },
        { teamId: 'a', delta: 'x' },
      ],
    });
    expect(sanitized.teams).toHaveLength(2);
    expect(sanitized.teams[0]).toMatchObject({ id: 'a', name: '甲', score: 12 });
    expect(sanitized.teams[0]!.color).toMatch(/^#[0-9A-F]{6}$/i);
    expect(sanitized.teams[1]).toMatchObject({ id: 'b', name: '队伍 2', score: 0 });
    expect(sanitized.game).toBe(1);
    expect(sanitized.history).toEqual([{ teamId: 'a', delta: 3 }]);
    expect(sanitizeScoreboardState({ teams: [] }).teams).toHaveLength(2);
  });
});
