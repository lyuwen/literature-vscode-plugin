// src/ui/status-bar.ts
import * as vscode from 'vscode';

export class StatusBar implements vscode.Disposable {
  private statusBarItem: vscode.StatusBarItem;
  private sessionInfo: {
    sessionId?: string;
    suggestionCount: number;
    citationCount: number;
    isConnected: boolean;
  } = {
    suggestionCount: 0,
    citationCount: 0,
    isConnected: false
  };

  constructor() {
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.statusBarItem.command = 'literature-suggestion.openPanel';
    this.updateStatusBar();
    this.statusBarItem.show();
  }

  updateSessionInfo(sessionId?: string, citationCount: number = 0) {
    this.sessionInfo.sessionId = sessionId;
    this.sessionInfo.citationCount = citationCount;
    this.sessionInfo.isConnected = !!sessionId;
    this.updateStatusBar();
  }

  showLoading() {
    this.statusBarItem.text = '$(loading) Literature: Searching...';
    this.statusBarItem.tooltip = 'Searching for literature suggestions';
  }

  showSuccess(message?: string) {
    this.updateStatusBar();
    if (message) {
      vscode.window.setStatusBarMessage(`$(check) ${message}`, 3000);
    }
  }

  showError() {
    this.statusBarItem.text = '$(error) Literature: Error';
    this.statusBarItem.tooltip = 'Error connecting to literature service';
    setTimeout(() => this.updateStatusBar(), 3000);
  }

  incrementSuggestionCount() {
    this.sessionInfo.suggestionCount++;
    this.updateStatusBar();
  }

  incrementCitationCount() {
    this.sessionInfo.citationCount++;
    this.updateStatusBar();
  }

  private updateStatusBar() {
    if (!this.sessionInfo.isConnected) {
      this.statusBarItem.text = '$(plug) Literature: Disconnected';
      this.statusBarItem.tooltip = 'Click to connect to literature suggestion service';
      return;
    }

    const parts: string[] = ['$(book) Literature'];
    
    if (this.sessionInfo.citationCount > 0) {
      parts.push(`$(references) ${this.sessionInfo.citationCount}`);
    }
    
    if (this.sessionInfo.suggestionCount > 0) {
      parts.push(`$(lightbulb) ${this.sessionInfo.suggestionCount}`);
    }

    this.statusBarItem.text = parts.join(' ');
    
    const tooltipParts: string[] = ['Literature Suggestion Tool'];
    
    if (this.sessionInfo.sessionId) {
      tooltipParts.push(`Session: ${this.sessionInfo.sessionId.substring(0, 8)}...`);
    }
    
    if (this.sessionInfo.citationCount > 0) {
      tooltipParts.push(`Citations: ${this.sessionInfo.citationCount}`);
    }
    
    if (this.sessionInfo.suggestionCount > 0) {
      tooltipParts.push(`Suggestions: ${this.sessionInfo.suggestionCount}`);
    }
    
    this.statusBarItem.tooltip = tooltipParts.join('\n');
  }

  dispose() {
    this.statusBarItem.dispose();
  }
}