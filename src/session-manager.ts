// src/session-manager.ts
import * as vscode from 'vscode';
import axios, { AxiosInstance } from 'axios';

export interface SessionContext {
  sessionId: string;
  workspacePath: string;
  documentTopics: string[];
  referencedPapers: string[];
  searchHistory: Array<{
    query: string;
    timestamp: Date;
    results: string[];
  }>;
  preferences: {
    preferredVenues: string[];
    excludedVenues: string[];
    citationThreshold?: number;
  };
}

export class SessionManager {
  private axiosInstance: AxiosInstance;
  private currentSession: SessionContext | null = null;
  private workspaceFolder: vscode.WorkspaceFolder | null = null;
  
  constructor(
    private context: vscode.ExtensionContext,
    private serverUrl: string
  ) {
    this.axiosInstance = axios.create({
      baseURL: serverUrl,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }
  
  async initializeSession(workspaceFolder: vscode.WorkspaceFolder): Promise<void> {
    this.workspaceFolder = workspaceFolder;
    
    try {
      // Check if server is available
      await this.axiosInstance.get('/health');
      
      // Create or resume session
      const sessionId = this.getSessionId(workspaceFolder);
      
      // Try to resume existing session
      try {
        const response = await this.axiosInstance.get(`/api/v2/sessions/${sessionId}`);
        this.currentSession = {
          sessionId,
          workspacePath: workspaceFolder.uri.fsPath,
          documentTopics: response.data.context?.paperTopic ? [response.data.context.paperTopic] : [],
          referencedPapers: response.data.context?.preferredPapers || [],
          searchHistory: response.data.history?.map((h: any) => ({
            query: h.query,
            timestamp: new Date(h.timestamp),
            results: h.results?.map((r: any) => r.literatureId) || []
          })) || [],
          preferences: {
            preferredVenues: response.data.preferences?.preferredVenues || [],
            excludedVenues: [],
            citationThreshold: response.data.preferences?.citationThreshold
          }
        };
        
        console.log(`Resumed session: ${sessionId}`);
      } catch (error) {
        // Create new session
        const config = vscode.workspace.getConfiguration('literatureSuggestion');
        
        const response = await this.axiosInstance.post('/api/v2/sessions', {
          userId: this.getUserId(),
          initialPreferences: {
            preferredVenues: config.get<string[]>('preferredVenues') || [],
            excludePreprints: true
          }
        });
        
        this.currentSession = {
          sessionId: response.data.sessionId,
          workspacePath: workspaceFolder.uri.fsPath,
          documentTopics: [],
          referencedPapers: [],
          searchHistory: [],
          preferences: {
            preferredVenues: config.get<string[]>('preferredVenues') || [],
            excludedVenues: config.get<string[]>('excludedVenues') || [],
            citationThreshold: 10
          }
        };
        
        console.log(`Created new session: ${response.data.sessionId}`);
      }
      
      // Store session ID in workspace state
      await this.context.workspaceState.update('literatureSessionId', this.currentSession.sessionId);
      
    } catch (error: any) {
      throw new Error(`Failed to initialize session: ${error.message}`);
    }
  }
  
  async searchInSession(query: string, options?: {
    limit?: number;
    useContext?: boolean;
  }): Promise<any[]> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      const response = await this.axiosInstance.post(
        `/api/v2/sessions/${this.currentSession.sessionId}/search`,
        {
          query,
          limit: options?.limit || 5,
          useContext: options?.useContext ?? true,
          useCache: true
        }
      );
      
      // Update session context
      this.currentSession.searchHistory.push({
        query,
        timestamp: new Date(),
        results: response.data.results.map((r: any) => r.id)
      });
      
      return response.data.results;
    } catch (error: any) {
      throw new Error(`Search failed: ${error.message}`);
    }
  }
  
  async provideFeedback(literatureId: string, relevant: boolean, notes?: string): Promise<void> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      await this.axiosInstance.post(
        `/api/v2/sessions/${this.currentSession.sessionId}/feedback`,
        {
          literatureId,
          relevant,
          notes
        }
      );
      
      // Update local context
      if (relevant) {
        if (!this.currentSession.referencedPapers.includes(literatureId)) {
          this.currentSession.referencedPapers.push(literatureId);
        }
      }
    } catch (error: any) {
      console.warn(`Failed to provide feedback: ${error.message}`);
    }
  }
  
  async updatePreferences(preferences: Partial<SessionContext['preferences']>): Promise<void> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      await this.axiosInstance.put(
        `/api/v2/sessions/${this.currentSession.sessionId}/preferences`,
        preferences
      );
      
      // Update local preferences
      this.currentSession.preferences = {
        ...this.currentSession.preferences,
        ...preferences
      };
    } catch (error: any) {
      throw new Error(`Failed to update preferences: ${error.message}`);
    }
  }
  
  async getSessionStats(): Promise<any> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      const response = await this.axiosInstance.get(
        `/api/v2/sessions/${this.currentSession.sessionId}/stats`
      );
      return response.data;
    } catch (error: any) {
      throw new Error(`Failed to get session stats: ${error.message}`);
    }
  }
  
  async getRecommendations(limit: number = 10): Promise<any[]> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      const response = await this.axiosInstance.get(
        `/api/v2/sessions/${this.currentSession.sessionId}/recommendations`,
        { params: { limit } }
      );
      return response.data.recommendations || [];
    } catch (error: any) {
      throw new Error(`Failed to get recommendations: ${error.message}`);
    }
  }
  
  async exportSession(): Promise<any> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      const response = await this.axiosInstance.get(
        `/api/v2/sessions/${this.currentSession.sessionId}/export`,
        { params: { format: 'json' } }
      );
      return response.data;
    } catch (error: any) {
      throw new Error(`Failed to export session: ${error.message}`);
    }
  }
  
  async refreshSession(): Promise<void> {
    if (!this.currentSession || !this.workspaceFolder) {
      throw new Error('No active session');
    }
    
    // Close current session and start fresh
    await this.closeSession();
    await this.initializeSession(this.workspaceFolder);
  }
  
  async clearCache(): Promise<void> {
    if (!this.currentSession) {
      throw new Error('No active session');
    }
    
    try {
      await this.axiosInstance.delete(
        `/api/v2/sessions/${this.currentSession.sessionId}/cache`
      );
    } catch (error: any) {
      throw new Error(`Failed to clear cache: ${error.message}`);
    }
  }
  
  async closeSession(): Promise<void> {
    if (!this.currentSession) {
      return;
    }
    
    try {
      await this.axiosInstance.delete(
        `/api/v2/sessions/${this.currentSession.sessionId}`,
        { data: { saveContext: true } }
      );
      console.log(`Session ${this.currentSession.sessionId} closed`);
    } catch (error: any) {
      console.warn(`Failed to close session: ${error.message}`);
    } finally {
      this.currentSession = null;
    }
  }
  
  getCurrentSession(): SessionContext | null {
    return this.currentSession;
  }
  
  getSessionId(workspaceFolder: vscode.WorkspaceFolder): string {
    // Generate consistent session ID based on workspace path
    const workspaceHash = this.hashString(workspaceFolder.uri.fsPath);
    return `vscode_${workspaceHash}`;
  }
  
  private getUserId(): string {
    // Generate user ID based on machine + user
    const machineId = require('os').hostname();
    const userId = require('os').userInfo().username;
    return this.hashString(`${machineId}_${userId}`);
  }
  
  private hashString(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  }
}