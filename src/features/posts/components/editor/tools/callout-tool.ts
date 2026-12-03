import type {
  BlockAPI,
  BlockTool,
  BlockToolConstructorOptions,
  ToolboxConfig,
} from '@editorjs/editorjs';
import { CALLOUT_VARIANTS, type CalloutData, type CalloutVariant } from '../../../model/blocks';
import { fieldSanitize, type FieldSanitize, h, INLINE_SANITIZE, inlineField } from './dom';

const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-linecap="round" stroke-width="2" d="M12 11v5M12 8h.01"/></svg>';

const VARIANT_LABEL: Record<CalloutVariant, string> = {
  info: 'Thông tin',
  tip: 'Mẹo',
  warning: 'Cảnh báo',
  danger: 'Nguy hiểm',
};

function isVariant(value: unknown): value is CalloutVariant {
  return (CALLOUT_VARIANTS as readonly unknown[]).includes(value);
}

/** `callout` block (P4b-1): variant, plain text title, inline HTML message. */
export class CalloutTool implements BlockTool {
  static get toolbox(): ToolboxConfig {
    return { title: 'Callout', icon: ICON };
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  /** `title` is raw text (kept as typed), `message` inline HTML (the backend's tags). */
  static get sanitize(): FieldSanitize {
    return fieldSanitize({ variant: true, title: true, message: INLINE_SANITIZE });
  }

  private readonly block: BlockAPI;
  private readonly readOnly: boolean;
  private readonly data: CalloutData;
  private select: HTMLSelectElement | null = null;
  private title: HTMLInputElement | null = null;
  private message: HTMLElement | null = null;

  constructor({ data, block, readOnly }: BlockToolConstructorOptions<Partial<CalloutData>>) {
    this.block = block;
    this.readOnly = readOnly;
    this.data = {
      variant: isVariant(data.variant) ? data.variant : 'info',
      title: typeof data.title === 'string' ? data.title : '',
      message: typeof data.message === 'string' ? data.message : '',
    };
  }

  render(): HTMLElement {
    const select = h(
      'select',
      { className: 'select', attrs: { 'aria-label': 'Loại' } },
      CALLOUT_VARIANTS.map((v) => h('option', { text: VARIANT_LABEL[v], attrs: { value: v } })),
    );
    select.value = this.data.variant;
    select.disabled = this.readOnly;

    const title = h('input', {
      className: 'input',
      attrs: {
        type: 'text',
        'aria-label': 'Tiêu đề chú thích',
        placeholder: 'Tiêu đề (không bắt buộc)',
      },
    });
    title.value = this.data.title;
    title.readOnly = this.readOnly;
    title.addEventListener('input', () => {
      this.block.dispatchChange();
    });

    const message = inlineField(this.data.message, {
      label: 'Nội dung chú thích',
      placeholder: 'Nội dung',
      readOnly: this.readOnly,
    });

    const wrapper = h(
      'div',
      { className: 'callout', attrs: { 'data-variant': this.data.variant } },
      [h('div', { className: 'toolbar' }, [select]), title, message],
    );
    select.addEventListener('change', () => {
      wrapper.dataset.variant = select.value;
      this.block.dispatchChange();
    });

    this.select = select;
    this.title = title;
    this.message = message;
    return wrapper;
  }

  save(): CalloutData {
    const variant = this.select?.value;
    return {
      variant: isVariant(variant) ? variant : this.data.variant,
      title: this.title?.value ?? this.data.title,
      message: this.message?.innerHTML ?? this.data.message,
    };
  }
}
