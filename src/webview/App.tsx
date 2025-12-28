import React, { useEffect, useState, useCallback } from 'react';
import vscode from './vscode-api';
import Sidebar from './components/Sidebar';
import DataView from './components/DataView';
import './App.css';

interface QueryResult {
    columns: string[];
    values: any[][];
}

const App: React.FC = () => {
    const [tables, setTables] = useState<string[]>([]);
    const [activeTable, setActiveTable] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'table' | 'query'>('table');

    useEffect(() => {
        // Request tables on load
        vscode.postMessage({ command: 'getTables' });

        const handler = (event: MessageEvent) => {
            const message = event.data;
            switch (message.command) {
                case 'tables':
                    setTables(message.data);
                    if (message.data.length > 0 && !activeTable) {
                        // setActiveTable(message.data[0]);
                    }
                    break;
            }
        };

        window.addEventListener('message', handler);
        return () => window.removeEventListener('message', handler);
    }, []);

    const handleSelectTable = (table: string) => {
        setActiveTable(table);
        setViewMode('table');
    };

    return (
        <div className="app-container">
            <Sidebar 
                tables={tables} 
                activeTable={activeTable} 
                onSelectTable={handleSelectTable} 
                onOpenQuery={() => setViewMode('query')}
            />
            <div className="main-content">
                {viewMode === 'table' && activeTable && (
                    <DataView key={activeTable} table={activeTable} />
                )}
                {viewMode === 'query' && (
                    <DataView table={null} isQueryMode={true} />
                )}
                {viewMode === 'table' && !activeTable && (
                    <div className="empty-state">Select a table to view data</div>
                )}
            </div>
        </div>
    );
};

export default App;
