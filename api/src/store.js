import { TableClient } from '@azure/data-tables';

export const ITEMS_TABLE = 'WorkItems';
export const PUBLISHED_TABLE = 'PublishedItems';

const clone = (v) => structuredClone(v);

/** In-memory store for tests and the local dev server. */
export class MemoryStore {
  constructor() {
    this.items = new Map();
    this.published = new Map();
  }
  async listItems() { return [...this.items.values()].map(clone); }
  async getItem(id) { return this.items.has(id) ? clone(this.items.get(id)) : null; }
  async putItem(item) { this.items.set(item.id, clone(item)); }
  async deleteItem(id) { this.items.delete(id); }
  async listPublished() { return [...this.published.values()].map(clone); }
  async putPublished(copy) { this.published.set(copy.id, clone(copy)); }
  async deletePublished(publicId) { this.published.delete(publicId); }
}

const isNotFound = (e) => e?.statusCode === 404;

/**
 * Azure Table Storage. Private items and the published copy live in separate tables,
 * so the public endpoint never reads the private table.
 */
export class TableStore {
  constructor({ endpoint, credential, connectionString }) {
    const make = (table) => (connectionString
      ? TableClient.fromConnectionString(connectionString, table, { allowInsecureConnection: connectionString.includes('127.0.0.1') })
      : new TableClient(endpoint, table, credential));
    this.items = make(ITEMS_TABLE);
    this.published = make(PUBLISHED_TABLE);
  }

  async ensureTables() {
    await this.items.createTable();
    await this.published.createTable();
  }

  static toEntity(item) {
    return {
      partitionKey: 'item',
      rowKey: item.id,
      publicId: item.publicId ?? '',
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      owned: JSON.stringify(item.owned),
      links: JSON.stringify(item.links),
    };
  }

  static fromEntity(e) {
    return {
      id: e.rowKey,
      publicId: e.publicId || null,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
      owned: JSON.parse(e.owned),
      links: JSON.parse(e.links),
    };
  }

  async listItems() {
    const out = [];
    for await (const e of this.items.listEntities({ queryOptions: { filter: "PartitionKey eq 'item'" } })) out.push(TableStore.fromEntity(e));
    return out;
  }

  async getItem(id) {
    try {
      return TableStore.fromEntity(await this.items.getEntity('item', id));
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }

  async putItem(item) { await this.items.upsertEntity(TableStore.toEntity(item), 'Replace'); }

  async deleteItem(id) {
    try { await this.items.deleteEntity('item', id); } catch (e) { if (!isNotFound(e)) throw e; }
  }

  async listPublished() {
    const out = [];
    for await (const e of this.published.listEntities({ queryOptions: { filter: "PartitionKey eq 'published'" } })) out.push(JSON.parse(e.data));
    return out;
  }

  async putPublished(copy) {
    await this.published.upsertEntity({ partitionKey: 'published', rowKey: copy.id, data: JSON.stringify(copy) }, 'Replace');
  }

  async deletePublished(publicId) {
    try { await this.published.deleteEntity('published', publicId); } catch (e) { if (!isNotFound(e)) throw e; }
  }
}
