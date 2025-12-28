import * as vscode from 'vscode';
import * as path from 'path';
import { DatabaseManager } from './DatabaseManager';

export function activate(context: vscode.ExtensionContext) {
    context.subscriptions.push(SQLiteEditorProvider.register(context));
}

class SQLiteEditorProvider implements vscode.CustomEditorProvider {

    public static register(context: vscode.ExtensionContext): vscode.Disposable {
        const provider = new SQLiteEditorProvider(context);
        const providerRegistration = vscode.window.registerCustomEditorProvider(SQLiteEditorProvider.viewType, provider);
        return providerRegistration;
    }

    private static readonly viewType = 'sqlite-manager.editor';

    constructor(
        private readonly context: vscode.ExtensionContext
    ) { }

    private readonly _onDidChangeCustomDocument = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<vscode.CustomDocument>>();
    public readonly onDidChangeCustomDocument = this._onDidChangeCustomDocument.event;

    async saveCustomDocument(document: vscode.CustomDocument, cancellation: vscode.CancellationToken): Promise<void> {
        // We handle auto-save in the manager for now, or we could trigger it here.
        // Since we write to disk on every update in this simple version, this might be empty.
    }

    async saveCustomDocumentAs(document: vscode.CustomDocument, destination: vscode.Uri, cancellation: vscode.CancellationToken): Promise<void> {
        // Implement save as
    }

    async revertCustomDocument(document: vscode.CustomDocument, cancellation: vscode.CancellationToken): Promise<void> {
        // Reload
    }

    async backupCustomDocument(document: vscode.CustomDocument, context: vscode.CustomDocumentBackupContext, cancellation: vscode.CancellationToken): Promise<vscode.CustomDocumentBackup> {
        return {
            id: context.destination.toString(),
            delete: () => { }
        };
    }

    async openCustomDocument(
        uri: vscode.Uri,
        openContext: vscode.CustomDocumentOpenContext,
        token: vscode.CancellationToken
    ): Promise<vscode.CustomDocument> {
        return { uri, dispose: () => { } };
    }

    async resolveCustomEditor(
        document: vscode.CustomDocument,
        webviewPanel: vscode.WebviewPanel,
        _token: vscode.CancellationToken
    ): Promise<void> {
        webviewPanel.webview.options = {
            enableScripts: true,
        };

        const dbPath = document.uri.fsPath;
        const dbManager = new DatabaseManager(dbPath);
        
        try {
            await dbManager.init();
        } catch (e) {
            webviewPanel.webview.html = `<h1>Error loading database</h1><p>${e}</p>`;
            return;
        }

        webviewPanel.webview.html = this.getHtmlForWebview(webviewPanel.webview);

        webviewPanel.webview.onDidReceiveMessage(async (message) => {
            try {
                switch (message.command) {
                    case 'getTables':
                        const tables = dbManager.getTables();
                        webviewPanel.webview.postMessage({ command: 'tables', data: tables });
                        break;
                    case 'getTableInfo':
                        const info = dbManager.getTableInfo(message.tableName);
                        webviewPanel.webview.postMessage({ command: 'tableInfo', data: info, tableName: message.tableName });
                        break;
                    case 'exec':
                        // SELECT query
                        const result = dbManager.exec(message.sql);
                        webviewPanel.webview.postMessage({ command: 'result', data: result, queryId: message.queryId });
                        break;
                    case 'run':
                        // INSERT/UPDATE/DELETE
                        dbManager.run(message.sql);
                        webviewPanel.webview.postMessage({ command: 'run-complete', queryId: message.queryId });
                        break;
                }
            } catch (err: any) {
                webviewPanel.webview.postMessage({ command: 'error', message: err.message, queryId: message.queryId });
            }
        });
    }

    private getHtmlForWebview(webview: vscode.Webview): string {
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.js'));
        // We can inject some styles here if needed, or load from a css file
        const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.css')); // if we had one, but we use style-loader so it might be in js or we need to extract it.
        // With style-loader, css is injected by js.

        return `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>SQLite Viewer</title>
            </head>
            <body>
                <div id="root"></div>
                <script src="${scriptUri}"></script>
            </body>
            </html>
        `;
    }
}
