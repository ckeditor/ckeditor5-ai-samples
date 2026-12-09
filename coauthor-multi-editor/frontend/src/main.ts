import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';

import { ClassicEditor, CloudServices, Context, type ContextConfig, type EditorConfig } from 'ckeditor5';
import { CloudServicesCommentsAdapter, CommentsRepository, PresenceList } from 'ckeditor5-premium-features';
import { commentsEditorConfig } from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { currentPerson, showPersonLinks } from 'ckeditor5-ai-samples-shared/frontend/people';
import { createRadioGroup } from 'ckeditor5-ai-samples-shared/frontend/radio-group';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { CONTEXT_CHANNEL_ID, EDITOR_CONFIGS, EDITORS, type EditorId, type EditorInfo } from '../../editor/editors.js';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import { getPageConfig, type EditMode, type PageConfig, type User } from './api.js';
import { MultiEditorAssistant } from './chat.js';
import { initialData } from './initialdata.js';

import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

/*
 * The plugins of the context: one instance of each for the page, which the editors share. The cast is for TypeScript
 * only: the types of CKEditor declare what these plugins require as editor plugins.
 */
const CONTEXT_PLUGINS = [
  CloudServices, CloudServicesCommentsAdapter, CommentsRepository, PresenceList,
] as unknown as NonNullable<ContextConfig['plugins']>;

const TOOLBARS: Record<EditorId, EditorConfig> = {
  summary: {
    toolbar: ['undo', 'redo', '|', 'bold', 'italic', 'link', '|', 'bulletedList', 'numberedList', '|', 'comment', 'trackChanges'],
  },
  report: {
    toolbar: [
      'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', '|', 'alignment', 'outdent', 'indent', '|',
      'link', 'insertTable', 'blockQuote', 'horizontalLine', '|', 'bulletedList', 'numberedList', '|', 'comment', 'trackChanges',
    ],
    image: {
      toolbar: ['imageStyle:inline', 'imageStyle:block', 'imageStyle:side', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
    },
    table: {
      contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
    },
  },
  appendix: {
    toolbar: ['undo', 'redo', '|', 'heading', '|', 'bold', 'italic', '|', 'insertTable', 'bulletedList', 'numberedList', '|', 'comment', 'trackChanges'],
    table: { contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'toggleTableCaption'] },
  },
};

/**
 * Manages the multi-editor page: creates the context that the editors share, mounts each collaborative editor card,
 * syncs sidebar outline focus state, and connects the shared assistant panel.
 */
export class MultiEditorPage {
  private readonly config: PageConfig;
  private readonly user: User;
  private readonly editorsPane: HTMLElement;
  private readonly outline: HTMLElement;
  private readonly onEditorError: (error: unknown) => never;
  private focusedEditor: EditorId | undefined;

  constructor(config: PageConfig) {
    this.config = config;
    this.user = currentPerson(config.users);
    this.editorsPane = document.querySelector<HTMLElement>('#editors')!;
    this.outline = document.querySelector<HTMLElement>('#outline')!;
    this.onEditorError = showEditorErrors(this.editorsPane);
  }

  async start(): Promise<void> {
    showPerson(
      { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
      { name: this.user.name, role: 'Editor' },
      `Edits all ${EDITORS.length} documents`,
    );
    showPersonLinks(document.querySelector<HTMLElement>('#people')!, this.config.users, this.user);
    document.title = `Quarterly business review · ${this.user.name}`;

    const context = await this.createContext();

    await Promise.all(EDITORS.map(info => this.mountEditor(info, context)));

    const mode = createRadioGroup<EditMode>(document.querySelector<HTMLElement>('#apply-mode')!, {
      name: 'apply-mode',
      legend: 'AI changes',
      value: 'suggest',
      options: [
        { value: 'suggest', label: 'Suggest', title: 'The agent\'s edits arrive as suggestions, which you accept or reject' },
        { value: 'direct', label: 'Edit', title: 'The agent\'s edits change the document directly' },
      ],
    });

    new MultiEditorAssistant({
      container: document.querySelector<HTMLElement>('#assistant')!,
      user: this.user,
      getMode: () => mode.value,
      getFocusedEditor: () => this.focusedEditor,
    });
  }

  /**
   * The context holds what the editors share: the license key, one connection to Cloud Services, the comments
   * and the list of the people on the page. Each editor adds what is its own in `mountEditor()`.
   */
  private createContext(): Promise<Context> {
    return Context.create({
      plugins: CONTEXT_PLUGINS,
      licenseKey: this.config.licenseKey,
      cloudServices: {
        tokenUrl: `/token?user=${this.user.id}`,
        webSocketUrl: this.config.webSocketUrl,
      },
      // The channel of the page. It holds who is on the page, and no document.
      collaboration: { channelId: CONTEXT_CHANNEL_ID },
      presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
      comments: commentsEditorConfig(),
    }).catch(this.onEditorError);
  }

  private async mountEditor(info: EditorInfo, context: Context): Promise<void> {
    const card = this.createCard(info);
    const link = this.createOutlineLink(info, card);

    const editor = await ClassicEditor.create({
      attachTo: card.querySelector<HTMLElement>('div')!,
      context,
      plugins: EDITOR_PLUGINS[info.id],
      ...EDITOR_CONFIGS[info.id],
      ...TOOLBARS[info.id],
      // The editor takes the rest of `cloudServices` from the context.
      cloudServices: { bundleVersion: info.bundleVersion },
      collaboration: { channelId: info.documentId },
      initialData: initialData[info.id],
    }).catch(error => this.onEditorError(new Error(
      `"${info.title}": ${error instanceof Error ? error.message : String(error)}. Its editor bundle comes from npm run upload-bundle`,
      { cause: error },
    )));

    editor.ui.focusTracker.on('change:isFocused', (_event, _name, isFocused) => {
      if (isFocused) {
        this.setFocusedEditor(info.id, card, link);
      }
    });
  }

  private createCard({ id, title, description }: EditorInfo): HTMLElement {
    const card = document.createElement('article');

    card.id = `editor-${id}`;
    card.className = 'editor-card';
    card.innerHTML = '<header><h2></h2><p></p></header><div></div>';
    card.querySelector('h2')!.textContent = title;
    card.querySelector('p')!.textContent = description;
    this.editorsPane.append(card);

    return card;
  }

  private createOutlineLink({ title }: EditorInfo, card: HTMLElement): HTMLAnchorElement {
    const link = document.createElement('a');

    link.href = `#${card.id}`;
    link.className = 'outline__item';
    link.textContent = title;
    link.addEventListener('click', event => {
      event.preventDefault();
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    this.outline.append(link);

    return link;
  }

  private setFocusedEditor(id: EditorId, card: HTMLElement, link: HTMLElement): void {
    this.focusedEditor = id;
    this.editorsPane.querySelector('.editor-card_focused')?.classList.remove('editor-card_focused');
    this.outline.querySelector('.is-active')?.classList.remove('is-active');
    card.classList.add('editor-card_focused');
    link.classList.add('is-active');
  }
}

const page = new MultiEditorPage(await getPageConfig());

await page.start();
