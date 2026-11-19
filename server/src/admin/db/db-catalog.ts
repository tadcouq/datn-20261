import { Prisma } from '@prisma/client';
import { DB_POLICY } from './db-policy';

export const MASK = '•••';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DbColumn {
  name: string; type: string; isId: boolean; nullable: boolean; editable: boolean; masked: boolean; enumValues?: string[];
  /** Postgres uuid column: no substring match. */
  uuid: boolean; foreignKey: boolean;
}
export interface DbRelation { name: string; model: string; foreignKey: string | null; list: boolean }
/** A foreign key seen from the model that holds it: `from.field` points at `to` (`fields` → `references`). */
export interface DbLink { from: string; field: string; to: string; fields: string[]; references: string[]; onDelete: string | null; optional: boolean }
export interface DbModel {
  name: string; delegate: string; idColumn: DbColumn; columns: DbColumn[]; relations: DbRelation[]; links: DbLink[];
  readOnly: boolean; deletable: boolean;
}

let cache: Map<string, DbModel> | undefined;

/** Scalar and enum columns, child relations and foreign keys, straight from the Prisma DMMF. */
export function catalog(): Map<string, DbModel> {
  if (cache) return cache;
  const { models, enums } = Prisma.dmmf.datamodel;
  cache = new Map();
  for (const model of models) {
    const rule = DB_POLICY[model.name];
    const fks = new Set(model.fields.flatMap((f) => f.relationFromFields ?? []));
    const columns: DbColumn[] = model.fields.filter((f) => f.kind === 'scalar' || f.kind === 'enum').map((f) => {
      const masked = f.type === 'Bytes' || !!rule?.masked.includes(f.name);
      return {
        name: f.name, type: f.type, isId: f.isId, nullable: !f.isRequired, masked,
        editable: !masked && !f.isId && !!rule?.editable.includes(f.name),
        ...(f.kind === 'enum' ? { enumValues: enums.find((e) => e.name === f.type)?.values.map((v) => v.name) ?? [] } : {}),
        uuid: (f.nativeType?.[0] ?? '') === 'Uuid', foreignKey: fks.has(f.name)
      };
    });
    const relations: DbRelation[] = model.fields.filter((f) => f.kind === 'object' && !(f.relationFromFields?.length)).map((f) => {
      const child = models.find((m) => m.name === f.type)!;
      const back = child.fields.find((c) => c.relationName === f.relationName && c.relationFromFields?.length);
      return { name: f.name, model: f.type, foreignKey: back?.relationFromFields?.[0] ?? null, list: f.isList };
    });
    const links: DbLink[] = model.fields.filter((f) => f.kind === 'object' && f.relationFromFields?.length).map((f) => ({
      from: model.name, field: f.name, to: f.type, fields: [...f.relationFromFields!], references: [...(f.relationToFields ?? [])],
      onDelete: f.relationOnDelete ?? null, optional: !f.isRequired
    }));
    cache.set(model.name, {
      name: model.name, delegate: model.name.charAt(0).toLowerCase() + model.name.slice(1),
      idColumn: columns.find((c) => c.isId)!, columns, relations, links,
      readOnly: !rule || rule.editable.length === 0, deletable: !!rule?.deletable
    });
  }
  return cache;
}

/** Parses a raw id by the primary key's type; undefined when it cannot be one. */
export function parseValue(column: DbColumn, raw: string): string | number | bigint | undefined {
  if (column.type === 'Int') return /^\d{1,9}$/.test(raw) ? Number(raw) : undefined;
  if (column.type === 'BigInt') return /^\d{1,18}$/.test(raw) ? BigInt(raw) : undefined;
  if (column.type !== 'String' || !raw) return undefined;
  return column.uuid && !UUID_RE.test(raw) ? undefined : raw;
}

/** JSON-safe view of one stored value. */
export function plain(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object' && Prisma.Decimal.isDecimal(value)) return value.toString();
  return value;
}
