// ═══════════════════════════════════════════════════════════════
// ✅ عميل خفيف جدًا فوق MongoDB — بيحاكي واجهة Prisma حرفيًا
// نفس الاستدعاءات: findFirst / findUnique / findMany / create /
// update / updateMany / count / delete + where / OR / include / orderBy
// الكنترولرز مش هتحس بأي فرق — بس الـ import هيتغير
// ═══════════════════════════════════════════════════════════════
import { Collection, Document, Filter, Sort } from 'mongodb';
import { getDb } from '../utils/db';
import { MODELS, ModelDef } from './schema';

// ─────────────────────────────────────────────
// ✅ تحويل where من صيغة Prisma إلى فلتر Mongo JSON
// ─────────────────────────────────────────────
const OPS: Record<string, string> = {
  gt: '$gt', gte: '$gte', lt: '$lt', lte: '$lte',
  in: '$in', notIn: '$nin', equals: '$eq',
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mapField = (key: string) => (key === 'id' ? '_id' : key);

function buildWhere(where: any = {}): Filter<Document> {
  const out: any = {};
  for (const [key, value] of Object.entries(where ?? {})) {
    if (value === undefined) continue;

    if (key === 'OR') { out.$or = (value as any[]).map((w) => buildWhere(w)); continue; }
    if (key === 'AND') { out.$and = (value as any[]).map((w) => buildWhere(w)); continue; }
    if (key === 'NOT') {
      out.$nor = Array.isArray(value) ? value.map((w) => buildWhere(w)) : [buildWhere(value)];
      continue;
    }

    const field = mapField(key);

    if (value !== null && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value)) {
      const ops: any = {};
      for (const [op, v] of Object.entries(value as any)) {
        if (v === undefined) continue;
        if (op === 'contains') ops.$regex = escapeRegex(String(v));
        else if (op === 'startsWith') ops.$regex = '^' + escapeRegex(String(v));
        else if (op === 'endsWith') ops.$regex = escapeRegex(String(v)) + '$';
        else if (op === 'not') ops.$ne = v;
        else if (OPS[op]) ops[OPS[op]] = v;
        else ops[op] = v; // ✅ دعم عمليات Mongo الخام ($gt, $ne, ...) مباشرة
      }
      out[field] = ops;
    } else {
      // ✅ null في Mongo بيطابق null أو الحقل غير الموجود — نفس سلوك Postgres
      out[field] = value;
    }
  }
  return out;
}

function buildSort(orderBy: any): Sort | undefined {
  if (!orderBy) return undefined;
  const entries = Array.isArray(orderBy) ? orderBy : [orderBy];
  const sort: any = {};
  for (const e of entries) {
    for (const [k, v] of Object.entries(e)) sort[mapField(k)] = v === 'desc' ? -1 : 1;
  }
  return sort;
}

function buildProjection(select?: any): any {
  if (!select) return undefined;
  const p: any = { _id: 1 };
  for (const [k, v] of Object.entries(select)) if (v && k !== 'id') p[k] = 1;
  return p;
}

// ✅ تحويل المستند للشكل العام: _id → id (نفس شكل Prisma بالظبط)
function toPublic(doc: any, def: ModelDef): any {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return def.autoId ? { id: _id, ...rest } : { ...rest };
}

function cleanData(data: any): any {
  const out: any = {};
  for (const [k, v] of Object.entries(data ?? {})) if (v !== undefined) out[k] = v;
  return out;
}

// ─────────────────────────────────────────────
// ✅ عدّاد ذري للـ IDs الرقمية (بديل autoincrement)
// ─────────────────────────────────────────────
async function nextId(collection: string): Promise<number> {
  const db = await getDb();
  const res: any = await db.collection('counters').findOneAndUpdate(
    { _id: collection as any },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return res.seq;
}

// ✅ لو دخل id صريح (الترحيل مثلًا) نضمن إن العدّاد مش هيرجع لورا
async function bumpCounter(collection: string, id: number): Promise<void> {
  const db = await getDb();
  await db.collection('counters').updateOne(
    { _id: collection as any },
    { $max: { seq: id } },
    { upsert: true }
  );
}

// ─────────────────────────────────────────────
// ✅ Delegate لكل موديل — نفس واجهة Prisma
// ─────────────────────────────────────────────
export class ModelDelegate {
  constructor(private name: string, private def: ModelDef) {}

  private async col(): Promise<Collection> {
    return (await getDb()).collection(this.def.collection);
  }

  // ✅ include بعلاقات Batch (استعلام واحد لكل علاقة — مش N+1)
  private async attachInclude(docs: any[], include?: any): Promise<any[]> {
    if (!include || !this.def.relations || docs.length === 0) return docs;
    for (const [key, val] of Object.entries(include)) {
      if (!val) continue;
      const rel = this.def.relations[key];
      if (!rel) continue;
      const relDef = MODELS[rel.model];
      if (!relDef) continue;
      const ids = [...new Set(docs.map((d) => d[rel.localField]).filter((x) => x != null))];
      const relCol = (await getDb()).collection(relDef.collection);
      const found = ids.length ? await relCol.find({ _id: { $in: ids } }).toArray() : [];
      const map = new Map(found.map((f: any) => [f._id, toPublic(f, relDef)]));
      for (const d of docs) {
        d[key] = d[rel.localField] == null ? null : (map.get(d[rel.localField]) ?? null);
      }
    }
    return docs;
  }

  async findUnique(args: { where: any; include?: any; select?: any }): Promise<any> {
    const col = await this.col();
    const doc = await col.findOne(buildWhere(args.where), { projection: buildProjection(args.select) });
    const pub = toPublic(doc, this.def);
    if (pub && args.include) await this.attachInclude([pub], args.include);
    return pub;
  }

  async findFirst(args: any = {}): Promise<any> {
    const col = await this.col();
    let cursor = col.find(buildWhere(args.where), { projection: buildProjection(args.select) });
    const sort = buildSort(args.orderBy);
    if (sort) cursor = cursor.sort(sort);
    const doc = await cursor.limit(1).next();
    const pub = toPublic(doc, this.def);
    if (pub && args.include) await this.attachInclude([pub], args.include);
    return pub;
  }

  async findMany(args: any = {}): Promise<any[]> {
    const col = await this.col();
    let cursor = col.find(buildWhere(args.where), { projection: buildProjection(args.select) });
    const sort = buildSort(args.orderBy);
    if (sort) cursor = cursor.sort(sort);
    if (args.skip) cursor = cursor.skip(Number(args.skip));
    if (args.take != null) cursor = cursor.limit(Number(args.take));
    const docs = (await cursor.toArray()).map((d) => toPublic(d, this.def));
    if (args.include) await this.attachInclude(docs, args.include);
    return docs;
  }

  async create(args: { data: any; include?: any }): Promise<any> {
    const col = await this.col();
    const data = cleanData(args.data);
    const doc: any = { ...this.def.defaults(), ...data };

    if (this.def.autoId) {
      const explicitId = data.id != null ? Number(data.id) : null;
      const id = explicitId ?? (await nextId(this.def.collection));
      doc._id = id;
      delete doc.id;
      if (explicitId != null) await bumpCounter(this.def.collection, explicitId);
    } else {
      delete doc.id;
    }

    try {
      await col.insertOne(doc);
    } catch (e: any) {
      if (e?.code === 11000) {
        throw new Error(`Unique constraint failed on ${this.def.collection}`);
      }
      throw e;
    }

    const pub = toPublic(doc, this.def);
    if (args.include) await this.attachInclude([pub], args.include);
    return pub;
  }

  async update(args: { where: any; data: any; include?: any }): Promise<any> {
    const col = await this.col();
    const data = cleanData(args.data);
    delete data.id;
    if (this.def.updatedAt) data.updated_at = new Date(); // ✅ نفس @updatedAt

    const updated = await col.findOneAndUpdate(
      buildWhere(args.where),
      { $set: data },
      { returnDocument: 'after' }
    );
    if (!updated) throw new Error(`Record to update not found in ${this.def.collection}`);

    const pub = toPublic(updated, this.def);
    if (args.include) await this.attachInclude([pub], args.include);
    return pub;
  }

  async updateMany(args: { where?: any; data: any }): Promise<{ count: number }> {
    const col = await this.col();
    const data = cleanData(args.data);
    delete data.id;
    if (this.def.updatedAt) data.updated_at = new Date();
    const res = await col.updateMany(buildWhere(args.where), { $set: data });
    return { count: res.matchedCount };
  }

  async count(args: { where?: any } = {}): Promise<number> {
    const col = await this.col();
    return col.countDocuments(buildWhere(args.where));
  }

  async delete(args: { where: any }): Promise<any> {
    const col = await this.col();
    const doc = await col.findOneAndDelete(buildWhere(args.where));
    if (!doc) throw new Error(`Record to delete not found in ${this.def.collection}`);
    return toPublic(doc, this.def);
  }

  async deleteMany(args: { where?: any } = {}): Promise<{ count: number }> {
    const col = await this.col();
    const res = await col.deleteMany(buildWhere(args.where));
    return { count: res.deletedCount };
  }
}

// ─────────────────────────────────────────────
// ✅ العميل نفسه — prisma.tenant / prisma.branch / ...
// ─────────────────────────────────────────────
const delegates = new Map<string, ModelDelegate>();

function getDelegate(name: string): ModelDelegate {
  const def = MODELS[name];
  if (!def) throw new Error(`Unknown model: ${name}`);
  let d = delegates.get(name);
  if (!d) {
    d = new ModelDelegate(name, def);
    delegates.set(name, d);
  }
  return d;
}

export const prisma: Record<string, ModelDelegate> = new Proxy(
  {} as Record<string, ModelDelegate>,
  {
    get(_target, prop) {
      if (typeof prop !== 'string') return undefined;
      if (prop === 'then') return undefined;
      if (!MODELS[prop]) return undefined;
      return getDelegate(prop);
    },
  }
);

export default prisma;