import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { layoutPlan } from '../../tutor/plan-layout';
import { DbColumn, DbModel, MASK, catalog, parseValue, plain } from './db-catalog';

type Row = Record<string, unknown>;
const MAX_SIZE = 100;

@Injectable()
export class AdminDbService {
  constructor(private readonly prisma: PrismaService) {}

  async models() {
    return Promise.all([...catalog().values()].map(async (model) => ({
      name: model.name,
      count: await this.delegate(model).count(),
      readOnly: model.readOnly,
      deletable: model.deletable,
      columns: model.columns.map(({ uuid, foreignKey, ...column }) => column)
    })));
  }

  /**
   * The relationship diagram: read from the DMMF at runtime, so it always matches the deployed schema.
   * A table sits below the tables its foreign keys point at (the roadmap layout, reused).
   */
  async schema() {
    const models = [...catalog().values()];
    const counts = await Promise.all(models.map((model) => this.delegate(model).count()));
    const links = models.flatMap((model) => model.links);
    return {
      models: models.map((model, i) => ({
        name: model.name,
        count: counts[i]!,
        columns: model.columns.map(({ name, type, isId, nullable, foreignKey }) => ({ name, type, isId, nullable, foreignKey }))
      })),
      links,
      layout: layoutPlan(models.map((model) => ({ key: model.name, dependsOn: model.links.map((link) => link.to) })))
    };
  }

  async list(modelName: string, query: { page?: string | number; size?: string | number; sort?: string; dir?: string; q?: string }) {
    const model = this.model(modelName);
    const size = Math.min(MAX_SIZE, Math.max(1, Math.floor(Number(query.size)) || 25));
    const page = Math.max(1, Math.floor(Number(query.page)) || 1);
    const sortName = query.sort ?? (model.columns.some((c) => c.name === 'createdAt') ? 'createdAt' : model.idColumn.name);
    const sort = model.columns.find((c) => c.name === sortName);
    if (!sort || sort.masked) throw new BadRequestException('Không thể sắp xếp theo cột này.');
    const where = this.search(model, query.q?.trim());
    const delegate = this.delegate(model);
    const [rows, total] = await Promise.all([
      delegate.findMany({ where, orderBy: { [sort.name]: query.dir === 'asc' ? 'asc' : 'desc' }, skip: (page - 1) * size, take: size, select: this.select(model) }),
      delegate.count({ where })
    ]);
    return { rows: (rows as Row[]).map((row) => this.view(model, row)), total, page, size };
  }

  async get(modelName: string, rawId: string) {
    const model = this.model(modelName);
    const row = await this.find(model, rawId);
    return { row: this.view(model, row), cascade: await this.cascade(model, row) };
  }

  async update(actorId: string, modelName: string, rawId: string, changes: Row) {
    const model = this.model(modelName);
    const id = this.id(model, rawId);
    const data = this.coerce(model, changes);
    const before = await this.find(model, rawId);
    const row = (await this.write(() => this.delegate(model).update({ where: { [model.idColumn.name]: id }, data, select: this.select(model) }))) as Row;
    const audited = Object.fromEntries(Object.keys(data).map((name) => [name, { from: plain(before[name]), to: plain(row[name]) }]));
    await this.audit(actorId, 'DB_ROW_UPDATED', model, rawId, { changes: audited });
    return { row: this.view(model, row) };
  }

  async remove(actorId: string, modelName: string, rawId: string) {
    const model = this.model(modelName);
    if (!model.deletable) throw new ForbiddenException('Bảng này không cho phép xoá bản ghi.');
    const row = await this.find(model, rawId);
    if (model.name === 'TutorSession' && !row.endedAt) throw new ForbiddenException('Phiên gia sư còn đang chạy, chưa thể xoá.');
    if (model.name === 'Session' && row.userId === actorId) throw new ForbiddenException('Không thể thu hồi phiên đăng nhập của chính bạn.');
    await this.write(() => this.delegate(model).delete({ where: { [model.idColumn.name]: this.id(model, rawId) } }));
    await this.audit(actorId, 'DB_ROW_DELETED', model, rawId);
    return { deleted: true as const };
  }

  /** A constraint the database enforces (length, unique, foreign key) is the admin's input error, not a server fault. */
  private async write<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) throw new BadRequestException(`Cơ sở dữ liệu từ chối thay đổi (${error.code}).`);
      if (error instanceof Prisma.PrismaClientValidationError) throw new BadRequestException('Giá trị không hợp lệ với cơ sở dữ liệu.');
      throw error;
    }
  }

  private model(name: string): DbModel {
    const model = catalog().get(name);
    if (!model) throw new NotFoundException('Không có bảng này.');
    return model;
  }

  private delegate(model: DbModel) { return (this.prisma as any)[model.delegate]; }

  private id(model: DbModel, raw: string) {
    const id = parseValue(model.idColumn, raw);
    if (id === undefined) throw new NotFoundException('Không có bản ghi này.');
    return id;
  }

  private select(model: DbModel) { return Object.fromEntries(model.columns.map((c) => [c.name, true])); }

  private async find(model: DbModel, rawId: string): Promise<Row> {
    const row = await this.delegate(model).findUnique({ where: { [model.idColumn.name]: this.id(model, rawId) }, select: this.select(model) });
    if (!row) throw new NotFoundException('Không có bản ghi này.');
    return row as Row;
  }

  /** Only catalog columns, masked ones replaced, BigInt/Decimal/Date as strings. */
  private view(model: DbModel, row: Row): Row {
    return Object.fromEntries(model.columns.map((c) => {
      const value = row[c.name];
      return [c.name, c.masked && value != null ? MASK : plain(value)];
    }));
  }

  private search(model: DbModel, q: string | undefined) {
    if (!q) return undefined;
    const OR: Row[] = [];
    for (const c of model.columns) {
      if (c.masked) continue;
      if (c.type === 'String' && !c.uuid && !c.enumValues) OR.push({ [c.name]: { contains: q, mode: 'insensitive' } });
      if (c.isId || c.foreignKey) {
        const value = parseValue(c, q);
        if (value !== undefined) OR.push({ [c.name]: value });
      }
    }
    return OR.length ? { OR } : { [model.idColumn.name]: { in: [] } };
  }

  private coerce(model: DbModel, changes: Row): Row {
    const names = Object.keys(changes ?? {});
    if (!names.length) throw new BadRequestException('Không có thay đổi nào.');
    const data: Row = {};
    for (const name of names) {
      const column = model.columns.find((c) => c.name === name);
      if (!column?.editable) throw new BadRequestException(`Cột "${name}" không được phép sửa.`);
      data[name] = this.value(column, changes[name]);
    }
    return data;
  }

  private value(column: DbColumn, value: unknown) {
    const bad = () => new BadRequestException(`Giá trị của cột "${column.name}" không hợp lệ.`);
    if (value === null) {
      if (!column.nullable) throw bad();
      return null;
    }
    if (column.enumValues) {
      if (typeof value !== 'string' || !column.enumValues.includes(value)) throw bad();
      return value;
    }
    switch (column.type) {
      case 'String': if (typeof value !== 'string') throw bad(); return value;
      case 'Boolean': if (typeof value !== 'boolean') throw bad(); return value;
      case 'Int': if (!Number.isSafeInteger(value) || Math.abs(value as number) > 2_147_483_647) throw bad(); return value;
      case 'Float': if (typeof value !== 'number' || !Number.isFinite(value)) throw bad(); return value;
      case 'DateTime': {
        const date = typeof value === 'string' ? new Date(value) : undefined;
        if (!date || Number.isNaN(date.getTime())) throw bad();
        return date;
      }
      case 'Json': return value;
      default: throw bad();
    }
  }

  private async cascade(model: DbModel, row: Row) {
    const id = row[model.idColumn.name];
    const out: { relation: string; model: string; count: number }[] = [];
    for (const relation of model.relations) {
      if (!relation.foreignKey) continue;
      const child = catalog().get(relation.model);
      if (!child) continue;
      out.push({ relation: relation.name, model: relation.model, count: await this.delegate(child).count({ where: { [relation.foreignKey]: id } }) });
    }
    return out;
  }

  private async audit(actorId: string, action: string, model: DbModel, resourceId: string, metadata?: Row) {
    await this.prisma.auditLog.create({ data: { actorId, action, resourceType: model.name, resourceId, ...(metadata ? { metadata: metadata as any } : {}) } });
  }
}
