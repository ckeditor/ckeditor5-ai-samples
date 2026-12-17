import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

import { ClassicEditor } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import { RTC_PLUGINS, commentsEditorConfig } from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { currentPerson } from 'ckeditor5-ai-samples-shared/frontend/people';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { CONTENT_CONFIG, CONTENT_PLUGINS, SECTION_HEADING } from '../../editor/plugins.js';
import reportHtml from '../../document/document.html?raw';
import { getAccess, getPageConfig, type Access, type Section } from './api.js';
import { ReportAssistant } from './assistant.js';
import { SectionAccess } from './section-access.js';
import { TrackChangesMenu } from './track-changes-menu.js';

const { licenseKey, webSocketUrl, bundleVersion, documentId, users } = await getPageConfig();
const access = await getAccess(currentPerson(users).id);

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#access')! },
  { name: access.user.name, role: access.user.role, tone: access.user.team },
  `${capitalize(access.user.team)} · edits ${access.editableSectionIds.length} of ${access.sections.length} sections`,
);
document.title = `Annual report · ${access.user.name}`;
showOutline(access);

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [...CONTENT_PLUGINS, ...RTC_PLUGINS, PresenceList, SectionAccess, TrackChangesMenu],
  toolbar: [
    'undo',
    'redo',
    '|',
    'heading',
    '|',
    'bold',
    'italic',
    'underline',
    '|',
    'link',
    'insertTable',
    '|',
    'bulletedList',
    'numberedList',
    '|',
    'comment',
    'trackChangesMenu',
  ],
  image: {
    toolbar: ['imageStyle:inline', 'imageStyle:block', '|', 'toggleImageCaption', 'imageTextAlternative'],
  },
  table: {
    contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties'],
  },
  ...CONTENT_CONFIG,
  heading: {
    options: CONTENT_CONFIG.heading.options.filter(option => option.model !== SECTION_HEADING.model),
  },
  cloudServices: { tokenUrl: `/token?user=${access.user.id}`, webSocketUrl, bundleVersion },
  collaboration: { channelId: documentId },
  presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
  sectionAccess: { sections: access.sections, editableSectionIds: access.editableSectionIds },
  comments: commentsEditorConfig(),
  initialData: reportHtml,
}).catch(onEditorError);

new ReportAssistant(access).mount(document.querySelector<HTMLElement>('#assistant')!);

function showOutline({ sections, editableSectionIds }: Access): void {
  const outline = document.querySelector<HTMLElement>('#outline')!;

  document.querySelector('#outline-summary')!.textContent =
    `${editableSectionIds.length} yours · ${sections.length - editableSectionIds.length} read only`;

  for (const section of sections) {
    const editable = editableSectionIds.includes(section.id);
    const link = document.createElement('a');

    link.href = `#${section.id}`;
    link.className = `outline__item outline__item_${section.readOnly ? 'read-only' : section.owner}${editable ? ' is-mine' : ''}`;
    link.title = outlineTitle(section, editable);
    link.innerHTML = '<span class="outline__dot"></span><span class="outline__title"></span><span class="outline__lock"></span>';
    link.querySelector('.outline__title')!.textContent = section.title;
    link.addEventListener('click', event => {
      event.preventDefault();
      document
        .querySelector(`.ck-editor__editable h2[id="${CSS.escape(section.id)}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    outline.append(link);
  }
}

function outlineTitle(section: Section, editable: boolean): string {
  if (editable) {
    return 'Your section';
  }

  if (section.readOnly) {
    return 'Read only for everyone';
  }

  return `${capitalize(section.owner)} team`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
