// src/ui/suggestion-panel.ts
import * as vscode from 'vscode';
import { LiteratureSuggestion, DocumentSection } from '../suggestion-service';

export class SuggestionPanel {
  public static currentPanel: SuggestionPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];
  private currentSuggestions: LiteratureSuggestion[] = [];
  private currentSelection?: vscode.Selection;
  private currentDocumentAnalysis?: DocumentSection[];

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    private suggestionService: any
  ) {
    this.panel = panel;
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.html = this.getWebviewContent();
    this.setupWebviewMessageListener();
  }

  public static createOrShow(extensionUri: vscode.Uri, suggestionService: any) {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    if (SuggestionPanel.currentPanel) {
      SuggestionPanel.currentPanel.panel.reveal(column);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'literatureSuggestion',
      'Literature Suggestions',
      column || vscode.ViewColumn.Two,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [extensionUri]
      }
    );

    SuggestionPanel.currentPanel = new SuggestionPanel(panel, extensionUri, suggestionService);
  }

  public updateSuggestions(suggestions: LiteratureSuggestion[], selection?: vscode.Selection) {
    this.currentSuggestions = suggestions;
    this.currentSelection = selection;
    this.currentDocumentAnalysis = undefined;
    
    this.panel.webview.postMessage({
      command: 'updateSuggestions',
      suggestions: this.formatSuggestions(suggestions),
      selectionText: selection ? this.getSelectionText() : undefined
    });
  }

  public updateAutoSuggestions(suggestions: LiteratureSuggestion[], range: vscode.Range) {
    if (suggestions.length === 0) return;
    
    this.currentSuggestions = suggestions;
    this.panel.webview.postMessage({
      command: 'updateAutoSuggestions',
      suggestions: this.formatSuggestions(suggestions),
      range: {
        start: range.start,
        end: range.end
      }
    });
  }

  public updateDocumentAnalysis(sections: DocumentSection[]) {
    this.currentDocumentAnalysis = sections;
    this.currentSuggestions = [];
    
    const totalSuggestions = sections.reduce((sum, section) => sum + section.suggestions.length, 0);
    
    this.panel.webview.postMessage({
      command: 'updateDocumentAnalysis',
      sections: sections.map(section => ({
        topic: section.topic,
        text: section.text.substring(0, 200) + (section.text.length > 200 ? '...' : ''),
        suggestionCount: section.suggestions.length,
        suggestions: this.formatSuggestions(section.suggestions.slice(0, 3))
      })),
      totalSuggestions
    });
  }

  public reveal() {
    this.panel.reveal();
  }

  private getWebviewContent(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Literature Suggestions</title>
          <style>
              body {
                  font-family: var(--vscode-font-family);
                  padding: 20px;
                  color: var(--vscode-foreground);
                  background-color: var(--vscode-editor-background);
              }
              
              .header {
                  margin-bottom: 20px;
                  padding-bottom: 10px;
                  border-bottom: 1px solid var(--vscode-panel-border);
              }
              
              .suggestion-list {
                  display: flex;
                  flex-direction: column;
                  gap: 15px;
              }
              
              .suggestion-card {
                  background-color: var(--vscode-editor-inactiveSelectionBackground);
                  border: 1px solid var(--vscode-panel-border);
                  border-radius: 4px;
                  padding: 15px;
                  transition: all 0.2s;
              }
              
              .suggestion-card:hover {
                  background-color: var(--vscode-editor-selectionBackground);
                  border-color: var(--vscode-focusBorder);
              }
              
              .suggestion-title {
                  font-weight: bold;
                  margin-bottom: 8px;
                  color: var(--vscode-textLink-foreground);
              }
              
              .suggestion-meta {
                  font-size: 12px;
                  color: var(--vscode-descriptionForeground);
                  margin-bottom: 8px;
              }
              
              .suggestion-abstract {
                  font-size: 13px;
                  line-height: 1.4;
                  margin-bottom: 10px;
                  color: var(--vscode-foreground);
              }
              
              .suggestion-score {
                  display: inline-block;
                  background-color: var(--vscode-badge-background);
                  color: var(--vscode-badge-foreground);
                  padding: 2px 8px;
                  border-radius: 10px;
                  font-size: 11px;
                  margin-right: 8px;
              }
              
              .action-buttons {
                  display: flex;
                  gap: 8px;
                  margin-top: 10px;
              }
              
              button {
                  background-color: var(--vscode-button-background);
                  color: var(--vscode-button-foreground);
                  border: none;
                  padding: 6px 12px;
                  border-radius: 2px;
                  cursor: pointer;
                  font-size: 12px;
              }
              
              button:hover {
                  background-color: var(--vscode-button-hoverBackground);
              }
              
              button.secondary {
                  background-color: transparent;
                  border: 1px solid var(--vscode-button-secondaryBackground);
                  color: var(--vscode-button-secondaryForeground);
              }
              
              button.secondary:hover {
                  background-color: var(--vscode-button-secondaryHoverBackground);
              }
              
              .empty-state {
                  text-align: center;
                  padding: 40px 20px;
                  color: var(--vscode-descriptionForeground);
              }
              
              .section-analysis {
                  margin-bottom: 20px;
                  padding: 15px;
                  background-color: var(--vscode-editor-inactiveSelectionBackground);
                  border-radius: 4px;
              }
              
              .section-header {
                  font-weight: bold;
                  margin-bottom: 8px;
                  color: var(--vscode-textLink-foreground);
              }
              
              .section-topic {
                  font-size: 12px;
                  color: var(--vscode-descriptionForeground);
                  margin-bottom: 8px;
              }
          </style>
      </head>
      <body>
          <div class="header">
              <h2>📚 Literature Suggestions</h2>
              <div id="selection-info"></div>
          </div>
          
          <div id="content">
              <div class="empty-state">
                  Select text and use Ctrl+Shift+L to get literature suggestions
              </div>
          </div>
          
          <script>
              const vscode = acquireVsCodeApi();
              
              // Handle messages from extension
              window.addEventListener('message', event => {
                  const message = event.data;
                  
                  switch (message.command) {
                      case 'updateSuggestions':
                          updateSuggestionsUI(message.suggestions, message.selectionText);
                          break;
                      case 'updateAutoSuggestions':
                          updateAutoSuggestionsUI(message.suggestions, message.range);
                          break;
                      case 'updateDocumentAnalysis':
                          updateDocumentAnalysisUI(message.sections, message.totalSuggestions);
                          break;
                  }
              });
              
              function updateSuggestionsUI(suggestions, selectionText) {
                  const content = document.getElementById('content');
                  const selectionInfo = document.getElementById('selection-info');
                  
                  if (selectionText) {
                      selectionInfo.innerHTML = \`<p>Suggestions for: "\${selectionText}"</p>\`;
                  } else {
                      selectionInfo.innerHTML = '';
                  }
                  
                  if (suggestions.length === 0) {
                      content.innerHTML = '<div class="empty-state">No suggestions found. Try different text.</div>';
                      return;
                  }
                  
                  let html = '<div class="suggestion-list">';
                  
                  suggestions.forEach(suggestion => {
                      html += \`
                          <div class="suggestion-card" data-id="\${suggestion.id}">
                              <div class="suggestion-title">\${suggestion.title}</div>
                              <div class="suggestion-meta">
                                  <span class="suggestion-score">\${suggestion.score.toFixed(3)}</span>
                                  \${suggestion.authors.join(', ')} | \${suggestion.venue} (\${suggestion.year})
                                  \${suggestion.citationCount ? ' | ' + suggestion.citationCount + ' citations' : ''}
                              </div>
                              <div class="suggestion-abstract">\${suggestion.abstract}</div>
                              <div class="action-buttons">
                                  <button onclick="insertCitation('\${suggestion.id}')">Insert Citation</button>
                                  <button onclick="showDetails('\${suggestion.id}')" class="secondary">Details</button>
                                  <button onclick="markNotRelevant('\${suggestion.id}')" class="secondary">Not Relevant</button>
                              </div>
                          </div>
                      \`;
                  });
                  
                  html += '</div>';
                  content.innerHTML = html;
              }
              
              function updateAutoSuggestionsUI(suggestions, range) {
                  const content = document.getElementById('content');
                  const selectionInfo = document.getElementById('selection-info');
                  
                  selectionInfo.innerHTML = '<p>🔍 Auto-suggestions for visible text</p>';
                  
                  if (suggestions.length === 0) {
                      return;
                  }
                  
                  let html = '<div class="suggestion-list">';
                  
                  suggestions.slice(0, 3).forEach(suggestion => {
                      html += \`
                          <div class="suggestion-card" data-id="\${suggestion.id}">
                              <div class="suggestion-title">\${suggestion.title}</div>
                              <div class="suggestion-meta">
                                  <span class="suggestion-score">\${suggestion.score.toFixed(3)}</span>
                                  \${suggestion.authors.join(', ')} | \${suggestion.venue}
                              </div>
                              <div class="action-buttons">
                                  <button onclick="insertCitation('\${suggestion.id}')">Insert Citation</button>
                              </div>
                          </div>
                      \`;
                  });
                  
                  html += '</div>';
                  content.innerHTML = html;
              }
              
              function updateDocumentAnalysisUI(sections, totalSuggestions) {
                  const content = document.getElementById('content');
                  const selectionInfo = document.getElementById('selection-info');
                  
                  selectionInfo.innerHTML = \`<p>📄 Document Analysis: Found \${totalSuggestions} potential references</p>\`;
                  
                  if (sections.length === 0) {
                      content.innerHTML = '<div class="empty-state">No sections analyzed</div>';
                      return;
                  }
                  
                  let html = '';
                  
                  sections.forEach((section, index) => {
                      if (section.suggestionCount === 0) return;
                      
                      html += \`
                          <div class="section-analysis">
                              <div class="section-header">Section \${index + 1}</div>
                              <div class="section-topic">Topic: \${section.topic || 'General'}</div>
                              <div class="section-text">\${section.text}</div>
                              <div style="margin-top: 10px;">
                                  <strong>Top suggestions:</strong>
                                  <div class="suggestion-list" style="margin-top: 10px;">
                      \`;
                      
                      section.suggestions.forEach(suggestion => {
                          html += \`
                              <div class="suggestion-card" style="padding: 10px;">
                                  <div style="font-weight: bold;">\${suggestion.title}</div>
                                  <div style="font-size: 11px; color: #666; margin-top: 4px;">
                                      \${suggestion.authors.join(', ')} | \${suggestion.venue}
                                  </div>
                                  <button onclick="insertCitation('\${suggestion.id}')" style="margin-top: 8px; font-size: 11px;">
                                      Insert Citation
                                  </button>
                              </div>
                          \`;
                      });
                      
                      html += \`
                                  </div>
                              </div>
                          </div>
                      \`;
                  });
                  
                  content.innerHTML = html || '<div class="empty-state">No suggestions found in document</div>';
              }
              
              function insertCitation(paperId) {
                  vscode.postMessage({
                      command: 'insertCitation',
                      paperId: paperId
                  });
              }
              
              function showDetails(paperId) {
                  vscode.postMessage({
                      command: 'showDetails',
                      paperId: paperId
                  });
              }
              
              function markNotRelevant(paperId) {
                  vscode.postMessage({
                      command: 'markNotRelevant',
                      paperId: paperId
                  });
              }
          </script>
      </body>
      </html>
    `;
  }

  private setupWebviewMessageListener() {
    this.panel.webview.onDidReceiveMessage(
      async (message) => {
        switch (message.command) {
          case 'insertCitation':
            await this.handleInsertCitation(message.paperId);
            break;
          case 'showDetails':
            await this.handleShowDetails(message.paperId);
            break;
          case 'markNotRelevant':
            await this.handleMarkNotRelevant(message.paperId);
            break;
        }
      },
      null,
      this.disposables
    );
  }

  private async handleInsertCitation(paperId: string) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage('No active editor');
      return;
    }

    const suggestion = this.currentSuggestions.find(s => s.id === paperId);
    if (!suggestion) {
      vscode.window.showErrorMessage('Suggestion not found');
      return;
    }

    try {
      await this.suggestionService.insertCitation(editor, suggestion);
      vscode.window.showInformationMessage(`Citation inserted for: ${suggestion.title}`);
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to insert citation: ${error.message}`);
    }
  }

  private async handleShowDetails(paperId: string) {
    try {
      const details = await this.suggestionService.getPaperDetails(paperId);
      const suggestion = this.currentSuggestions.find(s => s.id === paperId);
      
      const message = suggestion
        ? `**${suggestion.title}**\n\n` +
          `Authors: ${suggestion.authors.join(', ')}\n` +
          `Venue: ${suggestion.venue} (${suggestion.year})\n` +
          `Score: ${suggestion.score.toFixed(3)}\n\n` +
          `${suggestion.abstract}\n\n` +
          `Citation count: ${suggestion.citationCount || 'N/A'}`
        : `Details for paper: ${paperId}`;
      
      vscode.window.showInformationMessage(message, { modal: true });
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to get details: ${error.message}`);
    }
  }

  private async handleMarkNotRelevant(paperId: string) {
    const suggestion = this.currentSuggestions.find(s => s.id === paperId);
    if (!suggestion) return;

    try {
      await this.suggestionService.markAsNotRelevant(suggestion);
      
      // Remove from current suggestions
      this.currentSuggestions = this.currentSuggestions.filter(s => s.id !== paperId);
      this.updateSuggestions(this.currentSuggestions, this.currentSelection);
      
      vscode.window.showInformationMessage(`Marked as not relevant: ${suggestion.title}`);
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to mark as not relevant: ${error.message}`);
    }
  }

  private formatSuggestions(suggestions: LiteratureSuggestion[]): any[] {
    return suggestions.map(suggestion => ({
      ...suggestion,
      authors: suggestion.authors.slice(0, 3), // Limit authors for display
      abstract: suggestion.abstract.substring(0, 300) + (suggestion.abstract.length > 300 ? '...' : ''),
      score: suggestion.score || 0
    }));
  }

  private getSelectionText(): string {
    if (!this.currentSelection) return '';
    
    const editor = vscode.window.activeTextEditor;
    if (!editor) return '';
    
    const text = editor.document.getText(this.currentSelection);
    return text.length > 100 ? text.substring(0, 100) + '...' : text;
  }

  private dispose() {
    SuggestionPanel.currentPanel = undefined;
    this.panel.dispose();
    this.disposables.forEach(d => d.dispose());
  }
}