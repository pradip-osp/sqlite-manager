import React, { useState, useEffect, useCallback } from 'react';
import vscode from '../vscode-api';
import './DataView.css';

interface DataViewProps {
    table: string | null;
    isQueryMode?: boolean;
}

interface TableColumnInfo {
    name: string;
    type: string;
    pk: number;
}

export default function DataView({ table, isQueryMode }: DataViewProps) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<{ columns: string[], values: any[][] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [editingCell, setEditingCell] = useState<{ row: number, col: number } | null>(null);
    const [editValue, setEditValue] = useState('');
    const [tableInfo, setTableInfo] = useState<TableColumnInfo[]>([]);
    
    // Pagination & Filter
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(100);
    const [filter, setFilter] = useState('');
    const [totalRows, setTotalRows] = useState(0);

    const fetchData = useCallback((t: string, p: number, ps: number, f: string, cols: TableColumnInfo[]) => {
        setLoading(true);
        const offset = (p - 1) * ps;
        let where = '';
        if (f && cols.length > 0) {
            const conditions = cols.map(c => `"${c.name}" LIKE '%${f.replace(/'/g, "''")}%'`);
            where = `WHERE ${conditions.join(' OR ')}`;
        }
        
        // Fetch Data
        const sql = `SELECT * FROM "${t}" ${where} LIMIT ${ps} OFFSET ${offset}`;
        vscode.postMessage({ command: 'exec', sql, queryId: 'data' });
        
        // Fetch Count
        const countSql = `SELECT COUNT(*) as count FROM "${t}" ${where}`;
        vscode.postMessage({ command: 'exec', sql: countSql, queryId: 'count' });
    }, []);

    useEffect(() => {
        if (table && !isQueryMode) {
            setPage(1);
            setFilter('');
            setTotalRows(0);
            setTableInfo([]);
            setResults(null);
            vscode.postMessage({ command: 'getTableInfo', tableName: table });
            // We can't fetch data yet because we don't have tableInfo for filtering (if filter was preserved).
            // But initially filter is empty, so we don't need columns.
            // However, to be consistent, let's wait for tableInfo? 
            // Actually, we can just fetch data without filter first.
            const sql = `SELECT * FROM "${table}" LIMIT 100 OFFSET 0`;
            vscode.postMessage({ command: 'exec', sql, queryId: 'data' });
            
            const countSql = `SELECT COUNT(*) as count FROM "${table}"`;
            vscode.postMessage({ command: 'exec', sql: countSql, queryId: 'count' });

        } else if (isQueryMode) {
            setResults(null);
            setError(null);
            setTableInfo([]);
        }
    }, [table, isQueryMode]);

    useEffect(() => {
        const handler = (event: MessageEvent) => {
            const message = event.data;
            if (message.command === 'result') {
                if (message.queryId === 'data') {
                    setLoading(false);
                    if (message.data && message.data.length > 0) {
                        setResults({
                            columns: message.data[0].columns,
                            values: message.data[0].values
                        });
                    } else {
                        setResults({ columns: [], values: [] });
                    }
                } else if (message.queryId === 'count') {
                     if (message.data && message.data.length > 0 && message.data[0].values.length > 0) {
                         setTotalRows(Number(message.data[0].values[0][0]));
                     }
                } else if (message.queryId === 'select') {
                    // Manual query result
                    setLoading(false);
                    if (message.data && message.data.length > 0) {
                        setResults({
                            columns: message.data[0].columns,
                            values: message.data[0].values
                        });
                    } else {
                        setResults({ columns: [], values: [] });
                    }
                }
            } else if (message.command === 'tableInfo') {
                if (message.tableName === table) {
                    setTableInfo(message.data);
                }
            } else if (message.command === 'run-complete') {
                 if (!isQueryMode && table) {
                     // Refresh data
                     fetchData(table, page, pageSize, filter, tableInfo);
                 } else {
                     setLoading(false);
                 }
            } else if (message.command === 'error') {
                setLoading(false);
                setError(message.message);
            }
        };
        window.addEventListener('message', handler);
        return () => window.removeEventListener('message', handler);
    }, [table, isQueryMode, page, pageSize, filter, tableInfo, fetchData]);

    const handlePageChange = (newPage: number) => {
        if (newPage < 1) return;
        setPage(newPage);
        if (table) fetchData(table, newPage, pageSize, filter, tableInfo);
    };

    const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFilter(e.target.value);
    };

    const handleFilterSubmit = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && table) {
            setPage(1);
            fetchData(table, 1, pageSize, filter, tableInfo);
        }
    };

    const runQuery = (sql: string) => {
        setLoading(true);
        setError(null);
        vscode.postMessage({ command: 'exec', sql, queryId: 'select' });
    };

    const handleRunClick = () => {
        runQuery(query);
    };

    const handleCellDoubleClick = (row: number, col: number, value: any) => {
        if (isQueryMode) return;
        setEditingCell({ row, col });
        setEditValue(value === null ? '' : String(value));
    };

    const getWhereClause = (rowIdx: number) => {
        if (!results) return null;
        const pkCols = tableInfo.filter(c => c.pk > 0);
        
        if (pkCols.length > 0) {
            return pkCols.map(pk => {
                const colIdx = results.columns.indexOf(pk.name);
                if (colIdx === -1) return null;
                const val = results.values[rowIdx][colIdx];
                return val === null ? `"${pk.name}" IS NULL` : `"${pk.name}" = '${String(val).replace(/'/g, "''")}'`;
            }).filter(x => x !== null).join(' AND ');
        } else {
            return results.columns.map((c, i) => {
                const val = results.values[rowIdx][i];
                return val === null ? `"${c}" IS NULL` : `"${c}" = '${String(val).replace(/'/g, "''")}'`;
            }).join(' AND ');
        }
    };

    const handleEditSave = () => {
        if (!editingCell || !results || !table) return;

        const { row, col } = editingCell;
        const column = results.columns[col];
        
        const whereClause = getWhereClause(row);
        if (!whereClause) {
            setError("Could not identify row for update");
            return;
        }

        const updateSql = `UPDATE "${table}" SET "${column}" = '${editValue.replace(/'/g, "''")}' WHERE ${whereClause}`;
        
        vscode.postMessage({ command: 'run', sql: updateSql });
        setEditingCell(null);
        setLoading(true);
    };

    const handleDeleteRow = (rowIndex: number) => {
        if (!results || !table) return;
        if (!confirm('Are you sure you want to delete this row?')) return;

        const whereClause = getWhereClause(rowIndex);
        if (!whereClause) {
            setError("Could not identify row for deletion");
            return;
        }

        const deleteSql = `DELETE FROM "${table}" WHERE ${whereClause}`;
        vscode.postMessage({ command: 'run', sql: deleteSql });
        setLoading(true);
    }

    const totalPages = Math.ceil(totalRows / pageSize);

    return (
        <div className="dataview">
            {isQueryMode ? (
                <div className="query-editor">
                    <textarea 
                        value={query} 
                        onChange={e => setQuery(e.target.value)} 
                        placeholder="Enter SQL query..."
                    />
                    <div className="query-actions">
                        <button onClick={handleRunClick} disabled={loading}>Run Query</button>
                    </div>
                </div>
            ) : (
                <div className="toolbar">
                    <div className="filter-container">
                        <input 
                            placeholder="Filter rows (Press Enter)..." 
                            value={filter}
                            onChange={handleFilterChange}
                            onKeyDown={handleFilterSubmit}
                        />
                    </div>
                    <div className="pagination">
                         <button disabled={page <= 1} onClick={() => handlePageChange(page - 1)}>Prev</button>
                         <span>Page {page} of {totalPages || 1} ({totalRows} rows)</span>
                         <button disabled={page >= totalPages} onClick={() => handlePageChange(page + 1)}>Next</button>
                    </div>
                </div>
            )}
            
            {error && <div className="error-banner">{error}</div>}

            <div className="results-area">
                {loading && <div className="loading">Loading...</div>}
                
                {!loading && results && (
                    <div className="table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    {!isQueryMode && <th>Actions</th>}
                                    {results.columns.map(col => <th key={col}>{col}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {results.values.map((row, rIdx) => (
                                    <tr key={rIdx}>
                                        {!isQueryMode && (
                                            <td className="actions-cell">
                                                <button onClick={() => handleDeleteRow(rIdx)} title="Delete Row">🗑️</button>
                                            </td>
                                        )}
                                        {row.map((val: any, cIdx: number) => (
                                            <td 
                                                key={cIdx}
                                                onDoubleClick={() => handleCellDoubleClick(rIdx, cIdx, val)}
                                            >
                                                {editingCell?.row === rIdx && editingCell?.col === cIdx ? (
                                                    <input 
                                                        autoFocus
                                                        value={editValue}
                                                        onChange={e => setEditValue(e.target.value)}
                                                        onBlur={handleEditSave}
                                                        onKeyDown={e => {
                                                            if (e.key === 'Enter') handleEditSave();
                                                            if (e.key === 'Escape') setEditingCell(null);
                                                        }}
                                                    />
                                                ) : (
                                                    val === null ? <span className="null-value">NULL</span> : String(val)
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
