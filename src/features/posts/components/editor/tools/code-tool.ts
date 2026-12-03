import type {
  BlockAPI,
  BlockTool,
  BlockToolConstructorOptions,
  ToolboxConfig,
} from '@editorjs/editorjs';
import { CODE_LANGUAGES, type CodeData, type CodeLanguage } from '../../../model/blocks';
import { fieldSanitize, type FieldSanitize, h } from './dom';

const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 8l-4 4 4 4M15 8l4 4-4 4"/></svg>';

function isLanguage(value: unknown): value is CodeLanguage {
  return (CODE_LANGUAGES as readonly unknown[]).includes(value);
}

/** `code` block (P4b-1): language from `CODE_LANGUAGES` and raw text, saved as `{ code, language }`. */
export class CodeTool implements BlockTool {
  static get toolbox(): ToolboxConfig {
    return { title: 'Code', icon: ICON };
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  /** Enter adds a line instead of a new block. */
  static get enableLineBreaks(): boolean {
    return true;
  }

  /** Raw text, never HTML: Editor.js must not touch it (it would escape `<` and `&`). */
  static get sanitize(): FieldSanitize {
    return fieldSanitize({ code: true, language: true });
  }

  private readonly block: BlockAPI;
  private readonly readOnly: boolean;
  private readonly data: CodeData;
  private select: HTMLSelectElement | null = null;
  private textarea: HTMLTextAreaElement | null = null;

  constructor({ data, block, readOnly }: BlockToolConstructorOptions<Partial<CodeData>>) {
    this.block = block;
    this.readOnly = readOnly;
    this.data = {
      code: typeof data.code === 'string' ? data.code : '',
      language: isLanguage(data.language) ? data.language : 'plaintext',
    };
  }

  render(): HTMLElement {
    const select = h(
      'select',
      { className: 'select', attrs: { 'aria-label': 'Ngôn ngữ' } },
      CODE_LANGUAGES.map((lang) => h('option', { text: lang, attrs: { value: lang } })),
    );
    select.value = this.data.language;
    select.disabled = this.readOnly;
    select.addEventListener('change', () => {
      this.block.dispatchChange();
    });

    const textarea = h('textarea', {
      className: 'code',
      attrs: {
        'aria-label': 'Mã nguồn',
        placeholder: 'Dán hoặc gõ mã',
        spellcheck: 'false',
        rows: '4',
      },
    });
    textarea.value = this.data.code;
    textarea.readOnly = this.readOnly;
    textarea.addEventListener('input', () => {
      this.block.dispatchChange();
    });

    this.select = select;
    this.textarea = textarea;
    return h('div', { className: 'tool' }, [
      h('div', { className: 'toolbar' }, [select]),
      textarea,
    ]);
  }

  save(): CodeData {
    const language = this.select?.value;
    return {
      code: this.textarea?.value ?? this.data.code,
      language: isLanguage(language) ? language : this.data.language,
    };
  }
}
