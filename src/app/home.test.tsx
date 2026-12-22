import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { CATEGORIES } from '../registry/categories';
import { TOOLS, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );

const READY_TOOLS = TOOLS.filter(isReady);
const FUN_TOOLS = READY_TOOLS.filter((tool) => tool.tags?.includes('fun'));

/** 首页工具内容容器（不含首屏 Bento 展柜与侧边目录）。 */
function toolsRoot(): HTMLElement {
  const root = document.getElementById('all-tools');
  if (!root) throw new Error('找不到 #all-tools 工具容器');
  return root;
}

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-9 首页信息架构', () => {
  it('默认视角按 8 大领域分节渲染，而不是把工具混排成大网格', () => {
    renderHome();

    expect(document.querySelectorAll('#all-tools [data-category]')).toHaveLength(CATEGORIES.length);

    for (const meta of CATEGORIES) {
      const section = screen.getByRole('region', { name: meta.name });
      expect(within(section).getByText(meta.description)).toBeInTheDocument();
      expect(within(section).getByRole('heading', { name: meta.name })).toBeInTheDocument();
    }

    // 8 个分类各自拥有独立的标题节点，没有合并成一个平铺列表。
    expect(
      CATEGORIES.every((meta) => document.getElementById(`category-${meta.id}-title`) !== null),
    ).toBe(true);
  });

  it('内嵌搜索框实时过滤全站工具，清空后恢复分节', () => {
    renderHome();
    const input = screen.getByLabelText('快速搜索工具');

    fireEvent.change(input, { target: { value: 'markdown' } });
    const filtered = toolsRoot();
    expect(within(filtered).getByText('Markdown 实时预览')).toBeInTheDocument();
    expect(within(filtered).queryByText('JSON 格式化工具')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '搜索结果' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '清空搜索' }));
    expect(within(toolsRoot()).getByText('JSON 格式化工具')).toBeInTheDocument();
    expect(document.querySelectorAll('#all-tools [data-category]')).toHaveLength(CATEGORIES.length);
  });

  it('热门快捷词点击即填入搜索，并支持拼音首字母命中', () => {
    renderHome();
    const input = screen.getByLabelText('快速搜索工具');

    fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
    expect(input).toHaveValue('PDF');
    expect(within(toolsRoot()).getByText('PDF 全能工具箱')).toBeInTheDocument();
    expect(within(toolsRoot()).queryByText('JSON 格式化工具')).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: '2048' } });
    expect(within(toolsRoot()).getByText('极简 2048')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'sy' } });
    expect(within(toolsRoot()).getByText('EXIF 摄影外框水印')).toBeInTheDocument();
  });

  it('「有趣好玩」快捷视角只呈现带 fun 标签的工具', () => {
    renderHome();
    expect(FUN_TOOLS.length).toBeGreaterThanOrEqual(11);

    fireEvent.click(screen.getByRole('button', { name: /有趣好玩/ }));
    expect(screen.getByRole('heading', { name: '有趣好玩' })).toBeInTheDocument();

    const root = toolsRoot();
    expect(within(root).getByText('幻影坦克生成器')).toBeInTheDocument();
    expect(within(root).getByText('拼豆图纸生成器')).toBeInTheDocument();
    expect(within(root).queryByText('EXIF 摄影外框水印')).not.toBeInTheDocument();
    expect(within(root).getAllByRole('button', { name: /^打开 / })).toHaveLength(FUN_TOOLS.length);
  });

  it('视图密度在卡片与紧凑列表之间切换', () => {
    renderHome();
    expect(document.querySelectorAll('#all-tools [data-layout="card"]').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: '紧凑列表' }));
    expect(document.querySelectorAll('#all-tools [data-layout="card"]')).toHaveLength(0);
    expect(document.querySelectorAll('#all-tools [data-layout="row"]').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: '卡片' }));
    expect(document.querySelectorAll('#all-tools [data-layout="card"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('#all-tools [data-layout="row"]')).toHaveLength(0);
  });

  it('侧边栏聚焦领域分类，收藏与最近使用入口按需出现', () => {
    useAppStore.setState({ favorites: ['json-tool'], recentTools: ['exif-frame'] });
    renderHome();

    expect(screen.getByRole('button', { name: /我的收藏/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /最近使用/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /文本工具/ }));
    const root = toolsRoot();
    expect(within(root).getByText('JSON 格式化工具')).toBeInTheDocument();
    expect(within(root).queryByText('EXIF 摄影外框水印')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: '文本工具' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /我的收藏/ }));
    expect(within(toolsRoot()).getByText('JSON 格式化工具')).toBeInTheDocument();
    expect(within(toolsRoot()).queryByText('EXIF 摄影外框水印')).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: '按分类筛选工具' })).not.toBeInTheDocument();
  });
});
