import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccessTokenGuard } from '../../auth/access-token.guard';
import { AdminGuard } from '../admin.guard';
import { AdminDbController } from './admin-db.controller';
import { AdminDbService } from './admin-db.service';
import { DB_POLICY } from './db-policy';

const UUID = '11111111-1111-4111-8111-111111111111';
const ADMIN = '99999999-9999-4999-8999-999999999999';

function setup(rows: Record<string, Record<string, unknown>[]> = {}) {
  const audits: any[] = [];
  const calls: any[] = [];
  const store = (name: string) => rows[name] ?? [];
  const matches = (row: any, where: any) => Object.entries(where).every(([k, v]) => String(row[k]) === String(v));
  const delegate = (name: string) => ({
    count: async (args?: any) => { calls.push({ name, op: 'count', args }); return store(name).length; },
    findMany: async (args: any) => { calls.push({ name, op: 'findMany', args }); return store(name); },
    findUnique: async (args: any) => store(name).find((row) => matches(row, args.where)) ?? null,
    update: async ({ where, data }: any) => { calls.push({ name, op: 'update', data }); return { ...store(name).find((row) => matches(row, where)), ...data }; },
    delete: async ({ where }: any) => { calls.push({ name, op: 'delete', where }); return {}; }
  });
  const prisma: any = new Proxy({}, {
    get: (_t, prop: string) => (prop === 'auditLog' ? { ...delegate('auditLog'), create: async ({ data }: any) => { audits.push(data); } } : delegate(prop))
  });
  return { service: new AdminDbService(prisma), audits, calls };
}

describe('AdminDbController', () => {
  it('requires a valid access token and an admin email', () => {
    assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, AdminDbController), [AccessTokenGuard, AdminGuard]);
  });

  it('declares GET schema before GET :model so it is not read as a table name', () => {
    const names = Object.getOwnPropertyNames(AdminDbController.prototype);
    assert.ok(names.indexOf('schema') !== -1 && names.indexOf('schema') < names.indexOf('list'));
  });
});

describe('AdminDbService.schema', () => {
  it('returns every model, every foreign key from the DMMF and a layout node per model', async () => {
    const { service } = setup({ card: [{}, {}] });
    const schema = await service.schema();
    const dmmf = Prisma.dmmf.datamodel.models;
    assert.deepEqual(schema.models.map((m) => m.name).sort(), dmmf.map((m) => m.name).sort());
    const expected = dmmf.flatMap((m) => m.fields.filter((f) => f.kind === 'object' && f.relationFromFields?.length).map((f) => `${m.name}.${f.name}`)).sort();
    assert.deepEqual(schema.links.map((l) => `${l.from}.${l.field}`).sort(), expected);
    assert.deepEqual(schema.links.find((l) => l.from === 'Card' && l.field === 'week'), { from: 'Card', field: 'week', to: 'Week', fields: ['weekId'], references: ['id'], onDelete: 'Cascade', optional: false });
    assert.equal(schema.links.find((l) => l.from === 'Card' && l.field === 'capture')!.optional, true);
    assert.equal(schema.models.find((m) => m.name === 'Card')!.count, 2);
    assert.equal(schema.models.find((m) => m.name === 'Card')!.columns.find((c) => c.name === 'weekId')!.foreignKey, true);
    assert.deepEqual(schema.layout.nodes.map((n) => n.key).sort(), dmmf.map((m) => m.name).sort());
    const user = schema.layout.nodes.find((n) => n.key === 'User')!;
    assert.ok(schema.layout.nodes.find((n) => n.key === 'Card')!.layer > user.layer);
  });
});

describe('AdminDbService', () => {
  it('lists every DMMF model and masks passwordHash', async () => {
    const { service } = setup();
    const models = await service.models();
    assert.deepEqual(models.map((m) => m.name).sort(), Prisma.dmmf.datamodel.models.map((m) => m.name).sort());
    const user = models.find((m) => m.name === 'User')!;
    const hash = user.columns.find((c) => c.name === 'passwordHash')!;
    assert.equal(hash.masked, true);
    assert.equal(hash.editable, false);
    assert.equal(user.columns.find((c) => c.name === 'displayName')!.editable, true);
    assert.equal(models.find((m) => m.name === 'AuditLog')!.readOnly, true);
    assert.ok(user.columns.every((c) => c.name !== 'sessions'));
  });

  it('policy columns exist in the DMMF and never include ids', () => {
    for (const [name, rule] of Object.entries(DB_POLICY)) {
      const model = Prisma.dmmf.datamodel.models.find((m) => m.name === name)!;
      assert.ok(model, name);
      for (const col of [...rule.editable, ...rule.masked]) assert.ok(model.fields.some((f) => f.name === col), `${name}.${col}`);
      for (const col of rule.editable) assert.ok(!model.fields.find((f) => f.name === col)!.isId, `${name}.${col}`);
    }
  });

  it('masks columns and stringifies BigInt/Decimal in list rows', async () => {
    const { service } = setup({
      user: [{ id: UUID, email: 'a@b.c', passwordHash: 'secret', displayName: 'A', createdAt: new Date(0), tutorOptIn: false, deletedAt: null, sessions: [1] }],
      tutorSession: [{ id: UUID, costUsd: new Prisma.Decimal('1.2500'), endedAt: null }],
      auditLog: [{ id: 12n, action: 'X', actor: {} }]
    });
    const user = (await service.list('User', {})).rows[0]!;
    assert.equal(user.passwordHash, '•••');
    assert.equal(user.createdAt, '1970-01-01T00:00:00.000Z');
    assert.ok(!('sessions' in user));
    assert.equal((await service.list('TutorSession', {})).rows[0]!.costUsd, '1.25');
    const audit = (await service.list('AuditLog', {})).rows[0]!;
    assert.equal(audit.id, '12');
    assert.ok(!('actor' in audit));
  });

  it('404 for unknown model, clamps size, rejects bad sort', async () => {
    const { service, calls } = setup({ user: [] });
    await assert.rejects(service.list('Nope', {}), NotFoundException);
    const res = await service.list('User', { size: '500', page: '2' });
    assert.equal(res.size, 100);
    assert.equal(res.page, 2);
    const find = calls.find((c) => c.op === 'findMany');
    assert.equal(find.args.take, 100);
    assert.equal(find.args.skip, 100);
    await assert.rejects(service.list('User', { sort: 'passwordHash' }), BadRequestException);
    await assert.rejects(service.list('User', { sort: 'bogus' }), BadRequestException);
    await service.list('User', { sort: 'email', dir: 'desc' });
  });

  it('q searches unmasked strings and matches ids when it parses', async () => {
    const { service, calls } = setup({ user: [] });
    await service.list('User', { q: UUID });
    const where = calls.find((c) => c.op === 'findMany').args.where;
    const keys = JSON.stringify(where.OR);
    assert.match(keys, /"email":\{"contains"/);
    assert.doesNotMatch(keys, /passwordHash/);
    assert.match(keys, new RegExp(`"id":"${UUID}"`));
    assert.doesNotMatch(keys, /"id":\{"contains"/);
  });

  it('reads non-UUID primary keys and 404s malformed ids', async () => {
    const { service } = setup({ serverSetting: [{ id: 1, tutorForMembers: false }], auditLog: [{ id: 12n, action: 'X' }], user: [] });
    assert.equal((await service.get('ServerSetting', '1')).row.id, 1);
    assert.equal((await service.get('AuditLog', '12')).row.id, '12');
    await assert.rejects(service.get('User', 'abc'), NotFoundException);
    await assert.rejects(service.get('ServerSetting', 'abc'), NotFoundException);
    await assert.rejects(service.get('User', UUID), NotFoundException);
  });

  it('counts direct children per relation as cascade', async () => {
    const { service } = setup({ course: [{ id: UUID, title: 't' }], week: [{ id: 'w' }, { id: 'x' }] });
    const { cascade } = await service.get('Course', UUID);
    assert.deepEqual(cascade, [{ relation: 'weeks', model: 'Week', count: 2 }]);
  });

  it('PATCH updates allowed columns and audits before/after', async () => {
    const { service, audits, calls } = setup({ user: [{ id: UUID, email: 'a@b.c', displayName: 'Old', passwordHash: 'h', tutorOptIn: false }] });
    const { row } = await service.update(ADMIN, 'User', UUID, { displayName: 'New', tutorOptIn: true });
    assert.equal(row.displayName, 'New');
    assert.equal(row.passwordHash, '•••');
    assert.deepEqual(calls.find((c) => c.op === 'update').data, { displayName: 'New', tutorOptIn: true });
    assert.equal(audits[0].action, 'DB_ROW_UPDATED');
    assert.equal(audits[0].resourceType, 'User');
    assert.equal(audits[0].resourceId, UUID);
    assert.equal(audits[0].actorId, ADMIN);
    assert.deepEqual(audits[0].metadata, { changes: { displayName: { from: 'Old', to: 'New' }, tutorOptIn: { from: false, to: true } } });
  });

  it('PATCH rejects masked, locked, unknown and mistyped columns', async () => {
    const { service, audits } = setup({ user: [{ id: UUID, displayName: 'x' }], card: [{ id: UUID }] });
    for (const changes of [{ passwordHash: 'x' }, { email: 'x@y.z' }, { bogus: 1 }, { tutorOptIn: 'yes' }, { displayName: 5 }, {}, { deletedAt: 'not a date' }])
      await assert.rejects(service.update(ADMIN, 'User', UUID, changes as any), BadRequestException, JSON.stringify(changes));
    await assert.rejects(service.update(ADMIN, 'AuditLog', '1', { action: 'x' }), BadRequestException);
    await assert.rejects(service.update(ADMIN, 'Card', UUID, { front: null } as any), BadRequestException);
    await assert.rejects(service.update(ADMIN, 'Card', UUID, { state: 'BOGUS' } as any), BadRequestException);
    assert.equal(audits.length, 0);
  });

  it('PATCH accepts null on nullable columns and ISO dates', async () => {
    const { service, calls } = setup({ user: [{ id: UUID, displayName: 'x', deletedAt: null }] });
    await service.update(ADMIN, 'User', UUID, { displayName: null, deletedAt: '2026-01-02T00:00:00Z' });
    const data = calls.find((c) => c.op === 'update').data;
    assert.equal(data.displayName, null);
    assert.ok(data.deletedAt instanceof Date);
  });

  it('DELETE is forbidden on User, AuditLog, TutorEvent', async () => {
    const { service } = setup({ user: [{ id: UUID }], auditLog: [{ id: 1n }], tutorEvent: [{ id: 1n }] });
    await assert.rejects(service.remove(ADMIN, 'User', UUID), ForbiddenException);
    await assert.rejects(service.remove(ADMIN, 'AuditLog', '1'), ForbiddenException);
    await assert.rejects(service.remove(ADMIN, 'TutorEvent', '1'), ForbiddenException);
  });

  it('DELETE removes a Card and audits it', async () => {
    const { service, audits, calls } = setup({ card: [{ id: UUID, front: 'f' }] });
    assert.deepEqual(await service.remove(ADMIN, 'Card', UUID), { deleted: true });
    assert.equal(calls.filter((c) => c.op === 'delete').length, 1);
    assert.equal(audits[0].action, 'DB_ROW_DELETED');
    assert.equal(audits[0].resourceId, UUID);
    await assert.rejects(service.remove(ADMIN, 'Card', '22222222-2222-4222-8222-222222222222'), NotFoundException);
  });

  it('refuses to delete a live TutorSession', async () => {
    const live = setup({ tutorSession: [{ id: UUID, endedAt: null }] });
    await assert.rejects(live.service.remove(ADMIN, 'TutorSession', UUID), ForbiddenException);
    assert.equal(live.audits.length, 0);
    const done = setup({ tutorSession: [{ id: UUID, endedAt: new Date() }] });
    assert.deepEqual(await done.service.remove(ADMIN, 'TutorSession', UUID), { deleted: true });
  });

  it('refuses to delete the acting admin own login Session', async () => {
    const other = '33333333-3333-4333-8333-333333333333';
    const { service } = setup({ session: [{ id: UUID, userId: ADMIN, tokenHash: 'h' }, { id: other, userId: UUID }] });
    await assert.rejects(service.remove(ADMIN, 'Session', UUID), ForbiddenException);
    assert.deepEqual(await service.remove(ADMIN, 'Session', other), { deleted: true });
  });

  it('q that matches no column filters to nothing on any primary key name', async () => {
    const { service, calls } = setup();
    await service.list('IdempotencyRecord', { q: 'zzz' });
    assert.deepEqual(calls.find((c) => c.op === 'findMany').args.where, { key: { in: [] } });
  });

  it('turns a database constraint failure into a 400', async () => {
    const refused = async () => { throw new Prisma.PrismaClientKnownRequestError('too long', { code: 'P2000', clientVersion: 'test' }); };
    const table = { findUnique: async () => ({ id: UUID, displayName: 'A' }), update: refused, delete: refused };
    const service = new AdminDbService({ user: table, card: table, auditLog: { create: async () => undefined } } as any);
    await assert.rejects(service.update(ADMIN, 'User', UUID, { displayName: 'x' }), BadRequestException);
    await assert.rejects(service.remove(ADMIN, 'Card', UUID), BadRequestException);
  });
});
