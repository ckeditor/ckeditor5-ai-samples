---
name: product-card
description: Product card widget that shows one product of the Northwind catalog with its name, SKU and price. Use when asked to add, insert, update or remove a product, a product card, a product tile or an offer.
configKey: productCard
---

## Examples

A product card:

<div class="product-card" data-sku="NW-2040" data-name="Ridge tent 2P" data-price="€249" data-variant="default"></div>

A featured product card after a paragraph:

<p>Our pick for this autumn:</p>
<div class="product-card" data-sku="NW-1001" data-name="Trail backpack 30 L" data-price="€89" data-variant="featured"></div>

## Rules

- The card is a block element with no content. Never place it inside a paragraph, a list item or a table cell.
- `data-sku`, `data-name`, `data-price` and `data-variant` are required, in this order.
- Take the SKU, the name and the price from the product catalog. Never invent them.
- `data-variant` is one of the values in the `variants` option of `productCard` in the editor configuration.
- To change a product, replace the whole card.
