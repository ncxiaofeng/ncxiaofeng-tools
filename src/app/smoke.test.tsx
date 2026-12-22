import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { useAppStore } from '../shared/store';

const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('App Shell 冒烟测试', () => {
  it('首页渲染 Hero、分类胶囊与工具卡片', () => {
    renderApp();
    expect(screen.getByText(/把复杂的工具/)).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: '按分类筛选工具' })).toBeInTheDocument();
    expect(screen.getAllByText('EXIF 摄影外框水印').length).toBeGreaterThan(0);
    expect(screen.getAllByText('规划中').length).toBeGreaterThan(0);
  });

  it('分类胶囊筛选工具', () => {
    renderApp();
    fireEvent.click(screen.getByRole('tab', { name: '文本工具' }));
    const grid = document.getElementById('all-tools');
    expect(grid).not.toBeNull();
    expect(within(grid!).getByText('JSON 格式化工具')).toBeInTheDocument();
    expect(within(grid!).queryByText('EXIF 摄影外框水印')).not.toBeInTheDocument();
  });

  it('Cmd+K 打开、过滤、Enter 跳转', async () => {
    renderApp();
    fireEvent.keyDown(window, { key: 'k', metaKey: true });

    const input = await screen.findByLabelText('搜索工具');
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'exif' } });
    expect(
      await screen.findByRole('option', { name: /EXIF 摄影外框水印/ }),
    ).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(useAppStore.getState().commandOpen).toBe(false));
    expect(await screen.findByText('相框模板')).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('exif-frame');
  });

  it('Esc 关闭命令面板', async () => {
    renderApp();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await screen.findByLabelText('搜索工具');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(useAppStore.getState().commandOpen).toBe(false));
  });

  it('空查询优先展示最近使用与精选工具', async () => {
    useAppStore.setState({ recentTools: ['json-tool'] });
    renderApp();
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('最近使用')).toBeInTheDocument();
    expect(within(dialog).getByText('精选工具')).toBeInTheDocument();
  });

  it('未知 /tool/:id 显示优雅 404', () => {
    renderApp('/tool/does-not-exist');
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByText('找不到这个工具')).toBeInTheDocument();
  });

  it('/tool/exif-frame 懒加载旗舰工作台并记录最近使用', async () => {
    renderApp('/tool/exif-frame');
    expect(await screen.findByText('相框模板')).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('exif-frame');
  });
});
