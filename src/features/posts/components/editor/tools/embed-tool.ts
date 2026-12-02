import type {
  BlockAPI,
  BlockTool,
  BlockToolConstructorOptions,
  ToolboxConfig,
} from '@editorjs/editorjs';
import { EMBED_SERVICES, type EmbedData, type EmbedService } from '../../../model/blocks';
import { fieldSanitize, type FieldSanitize, h, INLINE_SANITIZE, inlineField } from './dom';
import { detectEmbed, type DetectedEmbed } from '../../../model/embed-services';

const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24"><rect width="16" height="12" x="4" y="6" stroke="currentColor" stroke-width="2" rx="2"/><path fill="currentColor" d="M10 9.5v5l4-2.5-4-2.5z"/></svg>';

const ONLY_FOUR = 'Chỉ nhận link YouTube, Vimeo, CodePen hoặc CodeSandbox.';

/** What the backend accepts for a new or edited embed (it rebuilds `id`, `embed`, sizes). */
export type EmbedSaveData = Pick<EmbedData, 'service' | 'source' | 'caption'>;

function isService(value: unknown): value is EmbedService {
  return (EMBED_SERVICES as readonly unknown[]).includes(value);
}

/**
 * `embed` block (P4b-1): a pasted link of one of the four services, previewed in an iframe whose
 * URL is always rebuilt from the validated id (never the `embed` string read back).
 */
export class EmbedTool implements BlockTool {
  static get toolbox(): ToolboxConfig {
    return { title: 'Embed', icon: ICON };
  }

  static get isReadOnlySupported(): boolean {
    return true;
  }

  /** `source` is a URL: escaping `&` would break it. */
  static get sanitize(): FieldSanitize {
    return fieldSanitize({ service: true, source: true, caption: INLINE_SANITIZE });
  }

  private readonly block: BlockAPI;
  private readonly readOnly: boolean;
  private readonly initial: { source: string; caption: string; preferred?: EmbedService };
  private detected: DetectedEmbed | null = null;
  private input: HTMLInputElement | null = null;
  private caption: HTMLElement | null = null;

  constructor({ data, block, readOnly }: BlockToolConstructorOptions<Partial<EmbedData>>) {
    this.block = block;
    this.readOnly = readOnly;
    this.initial = {
      source: typeof data.source === 'string' ? data.source : '',
      caption: typeof data.caption === 'string' ? data.caption : '',
      ...(isService(data.service) ? { preferred: data.service } : {}),
    };
  }

  render(): HTMLElement {
    const input = h('input', {
      className: 'input',
      attrs: {
        type: 'url',
        'aria-label': 'Link nhúng',
        placeholder: 'Dán link YouTube, Vimeo, CodePen hoặc CodeSandbox',
      },
    });
    input.value = this.initial.source;
    input.readOnly = this.readOnly;
    const error = h('p', { className: 'error', attrs: { role: 'alert' } });
    error.hidden = true;
    const preview = h('div', { className: 'frame' });
    const caption = inlineField(this.initial.caption, {
      label: 'Chú thích',
      placeholder: 'Chú thích',
      readOnly: this.readOnly,
    });

    const update = (preferred?: EmbedService) => {
      const source = input.value.trim();
      const detected = source === '' ? null : detectEmbed(source, preferred);
      error.hidden = source === '' || detected !== null;
      error.textContent = error.hidden ? '' : ONLY_FOUR;
      if (detected?.embed !== this.detected?.embed) {
        preview.replaceChildren(...(detected ? [this.iframe(detected.embed)] : []));
      }
      this.detected = detected;
    };
    input.addEventListener('input', () => {
      update();
      this.block.dispatchChange();
    });
    update(this.initial.preferred);

    this.input = input;
    this.caption = caption;
    return h('div', { className: 'tool' }, [input, error, preview, caption]);
  }

  private iframe(src: string): HTMLIFrameElement {
    return h('iframe', {
      className: 'iframe',
      attrs: {
        src,
        title: 'Xem trước nội dung nhúng',
        loading: 'lazy',
        referrerpolicy: 'strict-origin-when-cross-origin',
        sandbox: 'allow-scripts allow-same-origin allow-popups allow-presentation',
        allow: 'fullscreen; picture-in-picture; encrypted-media',
        allowfullscreen: '',
      },
    });
  }

  /** `service` is null while the link is empty or not accepted; `validate` then drops the block. */
  save(): Omit<EmbedSaveData, 'service'> & { service: EmbedService | null } {
    return {
      service: this.detected?.service ?? null,
      source: this.input?.value.trim() ?? this.initial.source,
      caption: this.caption?.innerHTML ?? this.initial.caption,
    };
  }

  validate(data: { service: EmbedService | null }): boolean {
    return data.service !== null;
  }
}
