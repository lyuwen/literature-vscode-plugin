// src/extension.ts
import * as vscode from 'vscode';
import { SessionManager } from './session-manager';
import { SuggestionService } from './suggestion-service';
import { BibtexGenerator } from './utils/bibtex-generator';
import { SuggestionPanel } from './ui/suggestion-panel';
import { StatusBar } from './ui/status-bar';

export async function activate(context: vscode.ExtensionContext) {
  console.log('Literature Suggestion extension is now active!');
  
  // Get configuration
  const config = vscode.workspace.getConfiguration('literatureSuggestion');
  const serverUrl = config.get<string>('serverUrl') || 'http://localhost:3001';
  
  // Initialize services
  const sessionManager = new SessionManager(context, serverUrl);
  const suggestionService = new SuggestionService(sessionManager);
  const bibtexGenerator = new BibtexGenerator(sessionManager);
  const statusBar = new StatusBar();
  const suggestionPanel = new SuggestionPanel(context.extensionUri, suggestionService);
  
  // Register commands
  const analyzeSelectionCommand = vscode.commands.registerCommand(
    'literature-suggestion.analyzeSelection',
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
      }
      
      const selection = editor.selection;
      const text = editor.document.getText(selection);
      
      if (!text.trim()) {
        vscode.window.showWarningMessage('Please select some text first');
        return;
      }
      
      statusBar.showLoading();
      try {
        const suggestions = await suggestionService.getSuggestions(text, editor.document);
        suggestionPanel.updateSuggestions(suggestions, selection);
        suggestionPanel.reveal();
        statusBar.showSuccess(`Found ${suggestions.length} suggestions`);
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to get suggestions: ${error.message}`);
        statusBar.showError();
      }
    }
  );
  
  const analyzeDocumentCommand = vscode.commands.registerCommand(
    'literature-suggestion.analyzeDocument',
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
      }
      
      const document = editor.document;
      const fullText = document.getText();
      
      statusBar.showLoading();
      try {
        // Analyze document in sections
        const sections = await suggestionService.analyzeDocument(document);
        const totalSuggestions = sections.reduce((sum, section) => sum + section.suggestions.length, 0);
        
        vscode.window.showInformationMessage(
          `Document analysis complete. Found ${totalSuggestions} potential references.`
        );
        
        // Show summary in panel
        suggestionPanel.updateDocumentAnalysis(sections);
        suggestionPanel.reveal();
        statusBar.showSuccess(`Analyzed document: ${totalSuggestions} suggestions`);
      } catch (error: any) {
        vscode.window.showErrorMessage(`Document analysis failed: ${error.message}`);
        statusBar.showError();
      }
    }
  );
  
  const exportBibtexCommand = vscode.commands.registerCommand(
    'literature-suggestion.exportBibtex',
    async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage('No active editor found');
        return;
      }
      
      try {
        const document = editor.document;
        const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
        
        if (!workspaceFolder) {
          vscode.window.showErrorMessage('No workspace folder found');
          return;
        }
        
        const defaultPath = vscode.Uri.joinPath(workspaceFolder.uri, 'references.bib');
        const fileUri = await vscode.window.showSaveDialog({
          defaultUri: defaultPath,
          filters: {
            'BibTeX': ['bib'],
            'All files': ['*']
          }
        });
        
        if (fileUri) {
          statusBar.showLoading();
          const bibtexContent = await bibtexGenerator.generateForSession();
          await vscode.workspace.fs.writeFile(fileUri, Buffer.from(bibtexContent, 'utf8'));
          vscode.window.showInformationMessage(`BibTeX exported to ${fileUri.fsPath}`);
          statusBar.showSuccess('BibTeX exported');
        }
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to export BibTeX: ${error.message}`);
        statusBar.showError();
      }
    }
  );
  
  const openPanelCommand = vscode.commands.registerCommand(
    'literature-suggestion.openPanel',
    () => {
      suggestionPanel.reveal();
    }
  );
  
  const refreshSessionCommand = vscode.commands.registerCommand(
    'literature-suggestion.refreshSession',
    async () => {
      try {
        await sessionManager.refreshSession();
        vscode.window.showInformationMessage('Session refreshed successfully');
        statusBar.updateSessionInfo();
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to refresh session: ${error.message}`);
      }
    }
  );
  
  const clearCacheCommand = vscode.commands.registerCommand(
    'literature-suggestion.clearCache',
    async () => {
      try {
        await sessionManager.clearCache();
        vscode.window.showInformationMessage('Local cache cleared');
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to clear cache: ${error.message}`);
      }
    }
  );
  
  // Register auto-analysis if enabled
  if (config.get<boolean>('autoAnalyze')) {
    const analysisInterval = config.get<number>('analysisInterval') || 3000;
    let analysisTimeout: NodeJS.Timeout;
    
    const autoAnalyzeDisposable = vscode.workspace.onDidChangeTextDocument(async (event) => {
      clearTimeout(analysisTimeout);
      
      analysisTimeout = setTimeout(async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor || event.document !== editor.document) {
          return;
        }
        
        const visibleRange = editor.visibleRanges[0];
        if (!visibleRange) return;
        
        // Analyze visible text
        const visibleText = editor.document.getText(visibleRange);
        if (visibleText.trim().length < 50) return; // Too short
        
        try {
          const suggestions = await suggestionService.getSuggestions(visibleText, editor.document);
          if (suggestions.length > 0) {
            suggestionPanel.updateAutoSuggestions(suggestions, visibleRange);
          }
        } catch (error) {
          // Silent fail for auto-analysis
          console.debug('Auto-analysis failed:', error);
        }
      }, analysisInterval);
    });
    
    context.subscriptions.push(autoAnalyzeDisposable);
  }
  
  // Initialize session when workspace opens
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (workspaceFolders && workspaceFolders.length > 0) {
    try {
      await sessionManager.initializeSession(workspaceFolders[0]);
      statusBar.updateSessionInfo();
      vscode.window.showInformationMessage(
        `Literature suggestion session started for ${workspaceFolders[0].name}`
      );
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to initialize session: ${error.message}`);
    }
  }
  
  // Add to subscriptions
  context.subscriptions.push(
    analyzeSelectionCommand,
    analyzeDocumentCommand,
    exportBibtexCommand,
    openPanelCommand,
    refreshSessionCommand,
    clearCacheCommand,
    statusBar,
    suggestionPanel
  );
  
  // Show welcome message
  vscode.window.showInformationMessage(
    'Literature Suggestion extension activated. Use Ctrl+Shift+L (Cmd+Shift+L on Mac) to get suggestions.'
  );
}

export function deactivate() {
  console.log('Literature Suggestion extension deactivated');
}