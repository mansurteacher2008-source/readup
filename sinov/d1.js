// Sinov uchun Cloudflare D1 o‘rnini bosadigan xotiradagi SQLite. Interfeysi D1 bilan bir xil.
import { DatabaseSync } from 'node:sqlite';

export function d1() {
  const db = new DatabaseSync(':memory:');
  let soni = 0;

  class Buyruq {
    constructor(sql, qiymat = []) {
      this.sql = sql;
      this.qiymat = qiymat;
    }
    bind(...qiymat) {
      // Haqiqiy D1 ham undefined qabul qilmaydi
      qiymat.forEach((q, i) => {
        if (q === undefined || typeof q === 'boolean') throw new TypeError(`D1_TYPE_ERROR: ?${i + 1} = ${q}: ${this.sql.slice(0, 80)}`);
      });
      return new Buyruq(this.sql, qiymat);
    }
    hammasi() {
      soni++;
      const st = db.prepare(this.sql.replace(/\?(\d+)/g, ':p$1'));
      const o = {};
      const kerak = new Set([...this.sql.matchAll(/\?(\d+)/g)].map((m) => +m[1]));
      if (Math.max(0, ...kerak) !== this.qiymat.length) throw new Error(`Parametrlar soni mos emas: ${this.sql.slice(0, 120)}`);
      for (const n of kerak) o[`p${n}`] = this.qiymat[n - 1];
      return kerak.size ? st.all(o) : st.all();
    }
    async first(ustun) {
      const q = this.hammasi()[0] ?? null;
      const oddiy = q && { ...q };
      return ustun && oddiy ? oddiy[ustun] : oddiy;
    }
    async all() {
      return { success: true, meta: {}, results: this.hammasi().map((q) => ({ ...q })) };
    }
    async run() {
      return this.all();
    }
  }

  return {
    prepare: (sql) => new Buyruq(sql),
    async batch(buyruqlar) {
      db.exec('BEGIN');
      try {
        const r = buyruqlar.map((b) => ({ success: true, meta: {}, results: b.hammasi().map((q) => ({ ...q })) }));
        db.exec('COMMIT');
        return r;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    xom: db,
    get buyruqlarSoni() {
      return soni;
    },
  };
}
