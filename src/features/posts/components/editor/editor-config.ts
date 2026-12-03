/**
 * Editor.js configuration: exactly the 10 block tools the backend accepts (global constraints,
 * P4b-1), Vietnamese labels. Imported only by `BlockEditor`, so Editor.js stays in its chunk.
 */
import type {
  EditorConfig,
  I18nDictionary,
  OutputData,
  ToolConstructable,
} from '@editorjs/editorjs';
import Delimiter from '@editorjs/delimiter';
import Header from '@editorjs/header';
import List from '@editorjs/list';
import Quote from '@editorjs/quote';
import Table from '@editorjs/table';
import type { BlockType, EditorDoc } from '../../model/blocks';
import { CalloutTool } from './tools/callout-tool';
import { CodeTool } from './tools/code-tool';
import { EmbedTool } from './tools/embed-tool';
import { ImageTool, type ImageToolConfig } from './tools/image-tool';

export type { LibraryImage } from './tools/image-tool';
export type ImageCallbacks = ImageToolConfig;

/** block-handlers.ts `BLOCK_TYPES`, in toolbox order. */
export const TOOL_NAMES = [
  'paragraph',
  'header',
  'list',
  'code',
  'table',
  'callout',
  'quote',
  'image',
  'embed',
  'delimiter',
] as const satisfies readonly BlockType[];

type ToolEntry = NonNullable<EditorConfig['tools']>[string];

/** The tools by name; `paragraph` is built in, only its settings are given. */
export function editorTools(callbacks: ImageCallbacks): Record<BlockType, ToolEntry> {
  return {
    paragraph: { inlineToolbar: true },
    header: {
      class: Header,
      inlineToolbar: true,
      config: { levels: [2, 3, 4], defaultLevel: 2, placeholder: 'Tiêu đề' },
    },
    // List v2; the backend keeps at most 3 levels.
    list: {
      class: List,
      inlineToolbar: true,
      config: { defaultStyle: 'unordered', maxLevel: 3 },
    },
    code: CodeTool,
    // Its typings require `config` in the constructor options; Editor.js always passes one.
    table: { class: Table as unknown as ToolConstructable, inlineToolbar: true },
    callout: { class: CalloutTool, inlineToolbar: true },
    quote: {
      class: Quote,
      inlineToolbar: true,
      config: { quotePlaceholder: 'Trích dẫn', captionPlaceholder: 'Nguồn' },
    },
    image: { class: ImageTool, inlineToolbar: true, config: callbacks },
    embed: { class: EmbedTool, inlineToolbar: true },
    delimiter: Delimiter,
  };
}

/** Vietnamese for Editor.js and the official tools (keys are their English strings). */
const MESSAGES: I18nDictionary = {
  ui: {
    blockTunes: {
      toggler: { 'Click to tune': 'Bấm để chỉnh', 'or drag to move': 'hoặc kéo để di chuyển' },
    },
    inlineToolbar: { converter: { 'Convert to': 'Chuyển thành' } },
    toolbar: { toolbox: { Add: 'Thêm khối' } },
    popover: { Filter: 'Lọc', 'Nothing found': 'Không tìm thấy', 'Convert to': 'Chuyển thành' },
  },
  toolNames: {
    Text: 'Đoạn văn',
    Heading: 'Tiêu đề',
    'Unordered List': 'Danh sách',
    'Ordered List': 'Danh sách đánh số',
    Checklist: 'Danh sách việc cần làm',
    Code: 'Mã',
    Table: 'Bảng',
    Callout: 'Chú thích',
    Quote: 'Trích dẫn',
    Image: 'Ảnh',
    Embed: 'Nhúng',
    Delimiter: 'Đường kẻ',
    Link: 'Liên kết',
    Bold: 'In đậm',
    Italic: 'In nghiêng',
  },
  tools: {
    link: { 'Add a link': 'Thêm liên kết' },
    stub: { 'The block can not be displayed correctly.': 'Không hiển thị được khối này.' },
    header: { 'Heading 2': 'Tiêu đề 2', 'Heading 3': 'Tiêu đề 3', 'Heading 4': 'Tiêu đề 4' },
    list: {
      Unordered: 'Không đánh số',
      Ordered: 'Đánh số',
      Checklist: 'Danh sách việc cần làm',
      'Counter type': 'Kiểu đánh số',
      'Start with': 'Bắt đầu từ',
    },
    table: {
      'With headings': 'Có hàng tiêu đề',
      'Without headings': 'Không có hàng tiêu đề',
      Heading: 'Hàng tiêu đề',
      Stretch: 'Kéo giãn',
      Collapse: 'Thu gọn',
      'Add column to left': 'Thêm cột bên trái',
      'Add column to right': 'Thêm cột bên phải',
      'Delete column': 'Xoá cột',
      'Add row above': 'Thêm hàng phía trên',
      'Add row below': 'Thêm hàng phía dưới',
      'Delete row': 'Xoá hàng',
    },
  },
  blockTunes: {
    delete: { Delete: 'Xoá', 'Click to delete': 'Bấm lần nữa để xoá' },
    moveUp: { 'Move up': 'Lên trên' },
    moveDown: { 'Move down': 'Xuống dưới' },
  },
};

export function createEditorConfig({
  holder,
  data,
  readOnly,
  callbacks,
  onChange,
}: {
  holder: HTMLElement;
  data: EditorDoc;
  readOnly: boolean;
  callbacks: ImageCallbacks;
  onChange: NonNullable<EditorConfig['onChange']>;
}): EditorConfig {
  return {
    holder,
    // `EditorDoc` is the backend's shape of `OutputData` (blocks.ts).
    data,
    readOnly,
    tools: editorTools(callbacks),
    defaultBlock: 'paragraph',
    placeholder: 'Bắt đầu viết…',
    i18n: { messages: MESSAGES },
    onChange,
  };
}

/** Editor.js output in the blocks.ts shape: the 10 tools above save exactly those data. */
export function toEditorDoc(output: OutputData): EditorDoc {
  const { time, version, blocks } = output;
  return {
    ...(time !== undefined ? { time } : {}),
    ...(version !== undefined ? { version } : {}),
    blocks: blocks as EditorDoc['blocks'],
  };
}
