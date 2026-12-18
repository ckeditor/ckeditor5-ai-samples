import { Plugin, Widget, toWidget, type ModelElement, type ViewDowncastWriter } from 'ckeditor5';

const CARD_ATTRIBUTES = ['sku', 'name', 'price', 'variant'];

export class ProductCard extends Plugin {
  static get requires() {
    return [Widget] as const;
  }

  static get pluginName() {
    return 'ProductCard' as const;
  }

  init(): void {
    const editor = this.editor;

    editor.config.define('productCard', { variants: ['default', 'featured'] });

    const variants = editor.config.get('productCard.variants') as string[];

    editor.model.schema.register('productCard', {
      inheritAllFrom: '$blockObject',
      allowAttributes: CARD_ATTRIBUTES,
    });

    editor.conversion.for('upcast').elementToElement({
      view: { name: 'div', classes: 'product-card', attributes: { 'data-sku': true } },
      model: (viewElement, { writer }) =>
        writer.createElement('productCard', {
          sku: viewElement.getAttribute('data-sku'),
          name: viewElement.getAttribute('data-name') ?? '',
          price: viewElement.getAttribute('data-price') ?? '',
          variant: viewElement.getAttribute('data-variant') ?? variants[0],
        }),
    });

    editor.conversion.for('dataDowncast').elementToElement({
      model: { name: 'productCard', attributes: CARD_ATTRIBUTES },
      view: (modelElement, { writer }) =>
        writer.createEmptyElement('div', {
          class: 'product-card',
          'data-sku': String(modelElement.getAttribute('sku')),
          'data-name': String(modelElement.getAttribute('name')),
          'data-price': String(modelElement.getAttribute('price')),
          'data-variant': String(modelElement.getAttribute('variant')),
        }),
    });

    editor.conversion.for('editingDowncast').elementToElement({
      model: { name: 'productCard', attributes: CARD_ATTRIBUTES },
      view: (modelElement, { writer }) => toWidget(createCardView(modelElement, writer), writer, { label: 'product card widget' }),
    });

    if (editor.plugins.has('AIEditorConfig')) {
      editor.plugins.get('AIEditorConfig').add(editor, 'productCard', { variants });
    }
  }
}

function createCardView(modelElement: ModelElement, writer: ViewDowncastWriter) {
  const text = (className: string, value: unknown) =>
    writer.createContainerElement('span', { class: className }, [writer.createText(String(value))]);

  return writer.createContainerElement('div', { class: `product-card product-card_${String(modelElement.getAttribute('variant'))}` }, [
    text('product-card__name', modelElement.getAttribute('name')),
    text('product-card__sku', modelElement.getAttribute('sku')),
    text('product-card__price', modelElement.getAttribute('price')),
  ]);
}
