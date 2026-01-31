// src/suggestion-service.ts
import * as vscode from 'vscode';
import { SessionManager } from './session-manager';
import { LatexAnalyzer } from './latex-analyzer';

export interface LiteratureSuggestion {
  id: string;
  title: string;
  authors: string[];
  venue: string;
  year: number;
  abstract: string;
  score: number;
  explanation: string;
  citationCount?: number;
  pdfUrl?: string;
}

export interface DocumentSection {
  range: vscode.Range;
  text: string;
  suggestions: LiteratureSuggestion[];
  topic: string;
}

export class SuggestionService {
  private latexAnalyzer: LatexAnalyzer;
  
  constructor(private sessionManager: SessionManager) {
    this.latexAnalyzer = new LatexAnalyzer();
  }
  
  async getSuggestions(text: string, document: vscode.TextDocument): Promise<LiteratureSuggestion[]> {
    try {
      // Extract topics from text
      const topics = this.extractTopics(text);
      
      // Update session context with document topics
      const session = this.sessionManager.getCurrentSession();
      if (session) {
        session.documentTopics = [...new Set([...session.documentTopics, ...topics])];
      }
      
      // Search for each topic
      const allSuggestions: LiteratureSuggestion[] = [];
      
      for (const topic of topics.slice(0, 3)) { // Limit to top 3 topics
        const results = await this.sessionManager.searchInSession(topic, {
          limit: 5,
          useContext: true
        });
        
        const suggestions = results.map((result: any): LiteratureSuggestion => ({
          id: result.id,
          title: result.title,
          authors: result.authors || [],
          venue: result.venue || 'Unknown',
          year: new Date(result.publicationDate).getFullYear(),
          abstract: result.preview?.abstract || result.abstract || '',
          score: result.score,
          explanation: result.explanation || `Relevant to: ${topic}`,
          citationCount: result.citationCount,
          pdfUrl: result.pdfUrl
        }));
        
        allSuggestions.push(...suggestions);
      }
      
      // Remove duplicates and sort by score
      const uniqueSuggestions = this.removeDuplicates(allSuggestions);
      return uniqueSuggestions.sort((a, b) => b.score - a.score).slice(0, 10);
      
    } catch (error: any) {
      throw new Error(`Failed to get suggestions: ${error.message}`);
    }
  }
  
  async analyzeDocument(document: vscode.TextDocument): Promise<DocumentSection[]> {
    const sections: DocumentSection[] = [];
    
    // For LaTeX documents, use specialized analyzer
    if (document.languageId === 'latex') {
      const latexSections = this.latexAnalyzer.analyzeDocument(document);
      
      for (const section of latexSections) {
        if (section.text.length < 100) continue; // Skip very short sections
        
        const suggestions = await this.getSuggestions(section.text, document);
        sections.push({
          range: section.range,
          text: section.text,
          suggestions,
          topic: section.topic || this.extractTopics(section.text)[0] || 'general'
        });
      }
    } else {
      // For other documents, split into paragraphs
      const text = document.getText();
      const paragraphs = text.split(/\n\s*\n/);
      
      let currentPosition = 0;
      for (const paragraph of paragraphs) {
        if (paragraph.trim().length < 200) {
          currentPosition += paragraph.length + 2; // +2 for newlines
          continue;
        }
        
        const startPos = document.positionAt(currentPosition);
        const endPos = document.positionAt(currentPosition + paragraph.length);
        const range = new vscode.Range(startPos, endPos);
        
        const suggestions = await this.getSuggestions(paragraph, document);
        sections.push({
          range,
          text: paragraph,
          suggestions,
          topic: this.extractTopics(paragraph)[0] || 'general'
        });
        
        currentPosition += paragraph.length + 2;
      }
    }
    
    return sections;
  }
  
  async insertCitation(editor: vscode.TextEditor, suggestion: LiteratureSuggestion): Promise<void> {
    const config = vscode.workspace.getConfiguration('literatureSuggestion');
    const citationStyle = config.get<string>('citationStyle') || '\\cite{}';
    
    // Replace {} with the citation key
    const citationCommand = citationStyle.replace('{}', `{${suggestion.id}}`);
    
    // Insert at cursor or replace selection
    await editor.edit(editBuilder => {
      if (!editor.selection.isEmpty) {
        editBuilder.replace(editor.selection, citationCommand);
      } else {
        editBuilder.insert(editor.selection.active, citationCommand);
      }
    });
    
    // Provide feedback to session
    await this.sessionManager.provideFeedback(
      suggestion.id,
      true,
      'Citation inserted in document'
    );
  }
  
  async markAsNotRelevant(suggestion: LiteratureSuggestion): Promise<void> {
    await this.sessionManager.provideFeedback(
      suggestion.id,
      false,
      'Marked as not relevant by user'
    );
  }
  
  async getPaperDetails(paperId: string): Promise<any> {
    try {
      const session = this.sessionManager.getCurrentSession();
      if (!session) {
        throw new Error('No active session');
      }
      
      // This would require adding a method to SessionManager to fetch paper details
      // For now, return basic info
      return {
        id: paperId,
        title: 'Paper details would be fetched from server'
      };
    } catch (error: any) {
      throw new Error(`Failed to get paper details: ${error.message}`);
    }
  }
  
  private extractTopics(text: string): string[] {
    // Simple topic extraction
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 20);
    const topics: string[] = [];
    
    for (const sentence of sentences.slice(0, 5)) {
      // Remove common words and extract key phrases
      const words = sentence.toLowerCase().split(/\s+/).filter(word => 
        word.length > 3 && !this.isCommonWord(word)
      );
      
      if (words.length >= 3) {
        // Create 2-3 word phrases
        for (let i = 0; i < words.length - 1; i++) {
          const phrase = `${words[i]} ${words[i + 1]}`;
          topics.push(phrase);
        }
      }
    }
    
    // Remove duplicates and return
    return [...new Set(topics)].slice(0, 10);
  }
  
  private isCommonWord(word: string): boolean {
    const commonWords = new Set([
      'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what',
      'which', 'their', 'there', 'about', 'would', 'these', 'other', 'into',
      'could', 'should', 'because', 'however', 'therefore', 'additionally'
    ]);
    return commonWords.has(word);
  }
  
  private removeDuplicates(suggestions: LiteratureSuggestion[]): LiteratureSuggestion[] {
    const seen = new Set<string>();
    return suggestions.filter(suggestion => {
      if (seen.has(suggestion.id)) {
        return false;
      }
      seen.add(suggestion.id);
      return true;
    });
  }
}