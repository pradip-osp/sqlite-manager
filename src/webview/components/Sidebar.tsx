import React, { useState } from 'react';
import './Sidebar.css';

interface SidebarProps {
    tables: string[];
    activeTable: string | null;
    onSelectTable: (table: string) => void;
    onOpenQuery: () => void;
}

export default function Sidebar({ tables, activeTable, onSelectTable, onOpenQuery }: SidebarProps) {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredTables = tables.filter(t => t.toLowerCase().includes(searchTerm.toLowerCase()));

    return (
        <div className="sidebar">
            <div className="sidebar-header">
                <div className="header-top">
                    <span>TABLES</span>
                    <button className="query-btn" onClick={onOpenQuery} title="New Query">SQL</button>
                </div>
                <input 
                    className="table-search"
                    placeholder="Filter tables..." 
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />
            </div>
            <div className="table-list">
                {filteredTables.map(table => (
                    <div 
                        key={table} 
                        className={`table-item ${activeTable === table ? 'active' : ''}`}
                        onClick={() => onSelectTable(table)}
                    >
                        <span className="icon-table">⊞</span> {table}
                    </div>
                ))}
            </div>
        </div>
    );
}
