import { describe, expect, it } from 'vitest';
import { matchesAccept } from './useFileDrop';
import { isTextEntry } from './useClipboardPaste';

const file = (name: string, type: string) => new File(['x'], name, { type });

describe('文件接入工具函数', () => {
  it('按 accept 规则过滤文件', () => {
    expect(matchesAccept(file('a.jpg', 'image/jpeg'), 'image/*')).toBe(true);
    expect(matchesAccept(file('a.png', 'image/png'), '.jpg,.jpeg')).toBe(false);
    expect(matchesAccept(file('a.png', 'image/png'), undefined)).toBe(true);
    expect(matchesAccept(file('a.bin', ''), '*/*')).toBe(true);
  });

  it('识别文本输入焦点，避免劫持正常粘贴', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const div = document.createElement('div');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');

    expect(isTextEntry(input)).toBe(true);
    expect(isTextEntry(textarea)).toBe(true);
    expect(isTextEntry(div)).toBe(false);
    expect(isTextEntry(editable)).toBe(true);
    expect(isTextEntry(null)).toBe(false);
  });
});
