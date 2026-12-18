import { COLLABORATION_PLUGINS, STANDARD_CONTENT_PLUGINS } from 'ckeditor5-ai-samples-shared/editor/presets';
import { ProductCard } from './product-card.js';

export const CONTENT_PLUGINS = [...STANDARD_CONTENT_PLUGINS, ProductCard];

export { COLLABORATION_PLUGINS };
