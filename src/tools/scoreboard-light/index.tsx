import {
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Maximize,
  Minimize,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { exitFullscreenSafely, requestFullscreenSafely } from '../../shared/utils/fullscreen';
import {
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  DEFAULT_SCOREBOARD_LIGHT_STATE,
  KELVIN_MAX,
  KELVIN_MIN,
  SCOREBOARD_LIGHT_STORAGE_KEY,
  brightnessOverlayAlpha,
  kelvinToHex,
  lightColorHex,
  sanitizeScoreboardLightState,
  type LightSettings,
  type LightSource,
  type ScoreboardLightMode,
  type ScoreboardLightState,
} from './engine/light';
import {
  MAX_HISTORY,
  MAX_TEAMS,
  TEAM_COLORS,
  addTeam,
  applyScore,
  nextGame,
  previousGame,
  removeTeam,
  renameTeam,
  resetScoreboard,
  setTeamColor,
  undoScore,
  type ScoreboardState,
  type ScoreTeam,
} from './engine/scoreboard';

const FALLBACK: ScoreboardLightState = DEFAULT_SCOREBOARD_LIGHT_STATE;

const MODE_OPTIONS: readonly { value: ScoreboardLightMode; label: string }[] = [
  { value: 'scoreboard', label: '多队记分牌' },
  { value: 'light', label: '自拍补光灯' },
];

const SOURCE_OPTIONS: readonly { value: LightSource; label: string }[] = [
  { value: 'kelvin', label: '色温模式' },
  { value: 'custom', label: '自定义柔光' },
];

const KELVIN_PRESETS = [2700, 3500, 5000, 6500] as const;

function TeamScoreCard({
  team,
  large,
  onScore,
}: {
  team: ScoreTeam;
  large: boolean;
  onScore: (delta: number) => void;
}) {
  return (
    <article
      className={`surface-card relative overflow-hidden rounded-[var(--radius-card)] ${
        large ? 'p-4 sm:p-6' : 'p-3.5 sm:p-4'
      }`}
      style={{ boxShadow: `inset 0 3px 0 ${team.color}, var(--rim-light)` }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3
          className={`min-w-0 truncate font-semibold text-ink ${
            large ? 'text-[16px] sm:text-[20px]' : 'text-[13px]'
          }`}
          title={team.name}
        >
          {team.name}
        </h3>
        <span
          aria-hidden="true"
          className={`shrink-0 rounded-full ${large ? 'h-3 w-3' : 'h-2 w-2'}`}
          style={{ backgroundColor: team.color }}
        />
      </div>
      <p
        className={`mt-2 font-mono font-semibold leading-none tabular-nums tracking-tight text-ink ${
          large ? 'text-[64px] sm:text-[92px]' : 'text-[48px] sm:text-[56px]'
        }`}
      >
        {team.score}
      </p>
      <div className={`mt-3 grid grid-cols-4 gap-1.5 ${large ? 'sm:gap-2' : ''}`}>
        {[1, 2, 3].map((delta) => (
          <button
            key={delta}
            type="button"
            onClick={() => onScore(delta)}
            aria-label={`${team.name} 加 ${delta} 分`}
            className={`rounded-[var(--radius-control)] border border-line bg-elevated font-mono font-semibold tabular-nums text-ink transition-natural hover:border-line-strong hover:bg-surface active:scale-[0.97] ${
              large ? 'py-2.5 text-[15px]' : 'py-2 text-[12px]'
            }`}
          >
            +{delta}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onScore(-1)}
          disabled={team.score <= 0}
          aria-label={`${team.name} 减 1 分`}
          className={`rounded-[var(--radius-control)] border border-line bg-elevated font-mono font-semibold tabular-nums text-ink-soft transition-natural hover:border-line-strong hover:bg-surface hover:text-ink active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35 ${
            large ? 'py-2.5 text-[15px]' : 'py-2 text-[12px]'
          }`}
        >
          -1
        </button>
      </div>
    </article>
  );
}

export default function ScoreboardLight() {
  const [state, setState] = usePersistentState<ScoreboardLightState>(
    SCOREBOARD_LIGHT_STORAGE_KEY,
    FALLBACK,
    sanitizeScoreboardLightState,
  );
  const [presenting, setPresenting] = useState(false);
  const [lightBarVisible, setLightBarVisible] = useState(true);

  const board = state.scoreboard;
  const light = state.light;
  const color = lightColorHex(light);
  const overlayAlpha = brightnessOverlayAlpha(light.brightness);

  useEffect(() => {
    if (!presenting) return undefined;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPresenting(false);
        exitFullscreenSafely();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [presenting]);

  const updateBoard = (updater: (previous: ScoreboardState) => ScoreboardState) => {
    setState((previous) => ({ ...previous, scoreboard: updater(previous.scoreboard) }));
  };

  const updateLight = (patch: Partial<LightSettings>) => {
    setState((previous) => ({ ...previous, light: { ...previous.light, ...patch } }));
  };

  const enterFullscreen = () => {
    setLightBarVisible(true);
    setPresenting(true);
    requestFullscreenSafely();
  };

  const leaveFullscreen = () => {
    setPresenting(false);
    exitFullscreenSafely();
  };

  const handleReset = () => {
    if (!window.confirm('确定重置全部比分、撤销记录并回到第 1 局？')) return;
    updateBoard(resetScoreboard);
  };

  const handleRemoveTeam = (team: ScoreTeam) => {
    if (board.teams.length <= 1) return;
    if (!window.confirm(`移除队伍「${team.name}」？`)) return;
    updateBoard((previous) => removeTeam(previous, team.id));
  };

  return (
    <ToolLayout
      toolId="scoreboard-light"
      title="比赛记分牌与屏幕补光灯"
      description="双模式切换：多队记分牌 +1/+2/+3/-1、局数、撤销与全屏；2700–6500K 色温 / 自定义柔光补光灯与亮度调节"
      runtime="local"
      category="daily"
      icon="Trophy"
      headerActions={
        <Button size="sm" icon={<Maximize size={14} />} onClick={enterFullscreen}>
          全屏
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="工具模式">
          <FluidSegmented
            layoutId="scoreboard-light-mode"
            ariaLabel="记分牌 / 补光灯模式"
            options={MODE_OPTIONS}
            value={state.mode}
            onChange={(mode) => setState({ ...state, mode })}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            {state.mode === 'scoreboard'
              ? '支持 1–8 支队伍，自定义队名与色标；+1 / +2 / +3 / -1 计分、撤销、局数与全屏大屏展示。'
              : '将屏幕变成柔和补光灯：色温 2700–6500K 或自定义柔光色，亮度可调，全屏纯净补光。'}
          </p>
        </PanelSection>

        {state.mode === 'scoreboard' ? (
          <PanelSection title="队伍设置" hint={`${board.teams.length}/${MAX_TEAMS}`}>
            <ul className="flex flex-col gap-2">
              {board.teams.map((team, index) => (
                <li
                  key={team.id}
                  className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-elevated p-1.5"
                >
                  <input
                    type="color"
                    value={team.color}
                    onChange={(event) =>
                      updateBoard((previous) => setTeamColor(previous, team.id, event.target.value.toUpperCase()))
                    }
                    aria-label={`${team.name} 队伍色标`}
                    className="h-7 w-8 shrink-0 cursor-pointer rounded border border-line bg-transparent"
                  />
                  <input
                    value={team.name}
                    onChange={(event) =>
                      updateBoard((previous) => renameTeam(previous, team.id, event.target.value))
                    }
                    maxLength={20}
                    aria-label={`第 ${index + 1} 支队伍名称`}
                    placeholder={`队伍 ${index + 1}`}
                    className="h-8 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label={`移除 ${team.name}`}
                    disabled={board.teams.length <= 1}
                    onClick={() => handleRemoveTeam(team)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-faint transition-natural hover:bg-surface hover:text-accent disabled:pointer-events-none disabled:opacity-30"
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                disabled={board.teams.length >= MAX_TEAMS}
                onClick={() => updateBoard((previous) => addTeam(previous))}
              >
                添加队伍
              </Button>
              <span className="text-[10px] text-ink-faint">
                可选配色：{' '}
                {TEAM_COLORS.slice(0, 6).map((swatch) => (
                  <span
                    key={swatch}
                    aria-hidden="true"
                    className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-ink-faint">
              队名与色标会立即同步到右侧；最多可同时记录 {MAX_TEAMS} 支队伍。
            </p>
          </PanelSection>
        ) : (
          <PanelSection title="补光设置" hint={`${color} · ${light.brightness}%`}>
            <FluidSegmented
              layoutId="scoreboard-light-source"
              ariaLabel="补光颜色来源"
              options={SOURCE_OPTIONS}
              value={light.source}
              onChange={(source: LightSource) => updateLight({ source })}
              compact
            />
            {light.source === 'kelvin' ? (
              <>
                <Slider
                  label="色温（K）"
                  min={KELVIN_MIN}
                  max={KELVIN_MAX}
                  step={50}
                  value={light.kelvin}
                  onChange={(kelvin) => updateLight({ kelvin })}
                />
                <div className="flex flex-wrap gap-1.5">
                  {KELVIN_PRESETS.map((kelvin) => (
                    <button
                      key={kelvin}
                      type="button"
                      onClick={() => updateLight({ kelvin })}
                      aria-pressed={light.kelvin === kelvin}
                      className={`rounded-[var(--radius-pill)] border px-2 py-0.5 font-mono text-[10px] tabular-nums transition-natural ${
                        light.kelvin === kelvin
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-line bg-elevated text-ink-faint hover:text-ink'
                      }`}
                    >
                      {kelvin}K
                    </button>
                  ))}
                </div>
                <p className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-ink-faint">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full border border-line"
                    style={{ backgroundColor: kelvinToHex(light.kelvin) }}
                  />
                  当前色温模拟颜色 {kelvinToHex(light.kelvin)}
                </p>
              </>
            ) : (
              <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
                自定义柔光色
                <input
                  type="color"
                  value={light.customColor}
                  onChange={(event) => updateLight({ customColor: event.target.value.toUpperCase() })}
                  className="h-10 w-full cursor-pointer rounded-[var(--radius-control)] border border-line bg-elevated p-1"
                />
              </label>
            )}
            <Slider
              label="亮度（%）"
              min={BRIGHTNESS_MIN}
              max={BRIGHTNESS_MAX}
              step={5}
              value={light.brightness}
              onChange={(brightness) => updateLight({ brightness })}
            />
            <p className="text-[11px] leading-relaxed text-ink-faint">
              亮度通过黑色遮罩调节，保持色相不变；色温越高越偏冷白，越低越偏暖黄。建议在光线较暗时适当降低亮度，避免眼睛不适。
            </p>
          </PanelSection>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {state.mode === 'scoreboard' ? (
          <>
            <section className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-[13px] font-semibold text-ink">记分台</h2>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-faint">
                  第 {board.game} 局 · {board.teams.length} 支队伍 · 撤销记录 {board.history.length}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  icon={<ChevronLeft size={14} />}
                  onClick={() => updateBoard(previousGame)}
                  disabled={board.game <= 1}
                  aria-label="上一局"
                >
                  上一局
                </Button>
                <Button
                  size="sm"
                  icon={<ChevronRight size={14} />}
                  onClick={() => updateBoard(nextGame)}
                  aria-label="下一局"
                >
                  下一局
                </Button>
                <Button
                  size="sm"
                  icon={<Undo2 size={14} />}
                  onClick={() => updateBoard(undoScore)}
                  disabled={board.history.length === 0}
                >
                  撤销
                </Button>
                <Button size="sm" icon={<RotateCcw size={14} />} onClick={handleReset}>
                  重置
                </Button>
              </div>
            </section>

            <section
              className="grid gap-3"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
            >
              {board.teams.map((team) => (
                <TeamScoreCard
                  key={team.id}
                  team={team}
                  large={false}
                  onScore={(delta) => updateBoard((previous) => applyScore(previous, team.id, delta))}
                />
              ))}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-ink-faint">
              <p>计分与局数仅在当前浏览器本地保存，刷新后仍会保留。</p>
              <p>撤销最多保留 {MAX_HISTORY} 步。</p>
            </div>
          </>
        ) : (
          <>
            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb size={15} strokeWidth={1.8} className="text-ink-faint" />
                  <h2 className="text-[13px] font-semibold text-ink">实时补光预览</h2>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {light.source === 'kelvin' ? `${light.kelvin}K` : '自定义柔光'} · {color}
                </span>
              </div>
              <div
                className="relative h-[220px] w-full overflow-hidden rounded-[var(--radius-control)] border border-line sm:h-[300px]"
                style={{ backgroundColor: color }}
                role="img"
                aria-label={`补光预览：${color}，亮度 ${light.brightness}%`}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{ backgroundColor: '#000000', opacity: overlayAlpha }}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] leading-relaxed text-ink-faint">
                  将屏幕变成面光源，适合视频会议、自拍或夜间临时补光；全屏后点击屏幕可显隐控制条。
                </p>
                <Button size="sm" icon={<Maximize size={14} />} onClick={enterFullscreen}>
                  全屏补光
                </Button>
              </div>
            </section>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-ink-faint">
              <p>亮度：{light.brightness}% · 亮度遮罩不透明度：{Math.round(overlayAlpha * 100)}%</p>
              <p>所有补光颜色与亮度仅在本地计算。</p>
            </div>
          </>
        )}
      </div>

      {presenting && state.mode === 'scoreboard' && (
        <div
          className="fixed inset-0 z-[100] overflow-y-auto bg-canvas px-4 py-4 sm:px-6"
          role="dialog"
          aria-modal="true"
          aria-label="全屏记分牌"
        >
          <div className="mx-auto flex max-w-[1500px] flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-ink-faint">Scoreboard</p>
                <h2 className="font-mono text-[22px] font-semibold tabular-nums text-ink">
                  第 {board.game} 局
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  icon={<Undo2 size={14} />}
                  onClick={() => updateBoard(undoScore)}
                  disabled={board.history.length === 0}
                >
                  撤销
                </Button>
                <Button size="sm" icon={<ChevronRight size={14} />} onClick={() => updateBoard(nextGame)}>
                  下一局
                </Button>
                <Button size="sm" icon={<Minimize size={14} />} onClick={leaveFullscreen}>
                  退出全屏
                </Button>
              </div>
            </div>
            <div
              className="grid gap-4"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}
            >
              {board.teams.map((team) => (
                <TeamScoreCard
                  key={team.id}
                  team={team}
                  large
                  onScore={(delta) => updateBoard((previous) => applyScore(previous, team.id, delta))}
                />
              ))}
            </div>
            <p className="text-center text-[11px] text-ink-faint">
              按 Esc 或点击「退出全屏」返回设置页
            </p>
          </div>
        </div>
      )}

      {presenting && state.mode === 'light' && (
        <div
          className="fixed inset-0 z-[100]"
          style={{ backgroundColor: color }}
          role="dialog"
          aria-modal="true"
          aria-label="全屏补光灯"
          onClick={() => setLightBarVisible((visible) => !visible)}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ backgroundColor: '#000000', opacity: overlayAlpha }}
          />
          {lightBarVisible && (
            <div
              className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-black/55 px-4 py-3 text-white backdrop-blur"
              onClick={(event) => event.stopPropagation()}
            >
              <p className="font-mono text-[11px] tabular-nums text-white/85">
                补光灯 · {light.source === 'kelvin' ? `${light.kelvin}K` : '自定义柔光'} · 亮度 {light.brightness}%
              </p>
              <button
                type="button"
                onClick={leaveFullscreen}
                aria-label="退出全屏"
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] text-white transition-natural hover:bg-white/20"
              >
                <X size={13} />
                退出全屏
              </button>
            </div>
          )}
          {!lightBarVisible && (
            <span className="sr-only">点击屏幕显示控制条，按 Esc 退出全屏补光。</span>
          )}
        </div>
      )}
    </ToolLayout>
  );
}
