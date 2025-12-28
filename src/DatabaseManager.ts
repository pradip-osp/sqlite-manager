import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import initSqlJs, { Database, QueryExecResult } from 'sql.js';

export class DatabaseManager {
    private db: Database | null = null;
    private dbPath: string;

    constructor(dbPath: string) {
        this.dbPath = dbPath;
    }

    async init() {
        try {
            const SQL = await initSqlJs({
                locateFile: (file) => path.join(__dirname, file)
            });
            const filebuffer = fs.readFileSync(this.dbPath);
            this.db = new SQL.Database(filebuffer);
        } catch (err) {
            vscode.window.showErrorMessage(`Failed to load database: ${err}`);
            throw err;
        }
    }

    getTables(): string[] {
        if (!this.db) { return []; }
        const result = this.db.exec("SELECT name FROM sqlite_master WHERE type='table'");
        if (result.length > 0 && result[0].values) {
            return result[0].values.map(row => row[0] as string);
        }
        return [];
    }

    // Get table info including PK
    getTableInfo(tableName: string) {
        if (!this.db) { return []; }
        // Use parameterized query if possible, but sql.js exec doesn't support it directly in the string.
        // run supports binding. exec does not?
        // Actually exec takes a query string. We must be careful with injection.
        // For internal use, tableName comes from getTables so it's safe-ish, but better to be safe.
        // sql.js doesn't support parameterized exec easily for PRAGMA?
        // We can just query.
        const res = this.db.exec(`PRAGMA table_info("${tableName}")`);
        if (res.length > 0) {
            return res[0].values.map((row: any) => ({
                name: row[1],
                type: row[2],
                pk: row[5] // 1 if pk
            }));
        }
        return [];
    }

    exec(sql: string): QueryExecResult[] {
        if (!this.db) { throw new Error("Database not initialized"); }
        return this.db.exec(sql);
    }

    run(sql: string) {
        if (!this.db) { throw new Error("Database not initialized"); }
        this.db.run(sql);
        this.save();
    }

    // Save changes back to disk
    save() {
        if (!this.db) { return; }
        const data = this.db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(this.dbPath, buffer);
    }

    close() {
        if (this.db) {
            this.db.close();
            this.db = null;
        }
    }
}
