// src/latex-analyzer.ts
import * as vscode from 'vscode';

export interface LatexSection {
  range: vscode.Range;
  text: string;
  sectionType: 'abstract' | 'introduction' | 'related' | 'method' | 'experiment' | 'conclusion' | 'other';
  topic?: string;
}

export class LatexAnalyzer {
  private sectionPatterns = {
    abstract: /\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/gi,
    section: /\\section\{([^}]+)\}([\s\S]*?)(?=\\section|\\end\{document\})/gi,
    subsection: /\\subsection\{([^}]+)\}([\s\S]*?)(?=\\section|\\subsection|\\end\{document\})/gi,
    citation: /\\cite\{([^}]+)\}/g
  };
  
  analyzeDocument(document: vscode.TextDocument): LatexSection[] {
    const sections: LatexSection[] = [];
    const text = document.getText();
    
    // Extract abstract
    const abstractMatch = this.sectionPatterns.abstract.exec(text);
    if (abstractMatch) {
      const startPos = document.positionAt(abstractMatch.index);
      const endPos = document.positionAt(abstractMatch.index + abstractMatch[0].length);
      sections.push({
        range: new vscode.Range(startPos, endPos),
        text: abstractMatch[1].trim(),
        sectionType: 'abstract',
        topic: this.extractTopicFromText(abstractMatch[1])
      });
    }
    
    // Extract sections
    let lastIndex = 0;
    this.sectionPatterns.section.lastIndex = 0;
    
    let match;
    while ((match = this.sectionPatterns.section.exec(text)) !== null) {
      const sectionTitle = match[1].toLowerCase();
      const sectionContent = match[2].trim();
      const sectionType = this.determineSectionType(sectionTitle);
      
      const startPos = document.positionAt(match.index);
      const endPos = document.positionAt(match.index + match[0].length);
      
      sections.push({
        range: new vscode.Range(startPos, endPos),
        text: sectionContent,
        sectionType,
        topic: this.extractTopicFromText(sectionContent)
      });
      
      lastIndex = this.sectionPatterns.section.lastIndex;
    }
    
    // Extract subsections if no sections found
    if (sections.length <= 1) { // Only abstract or no sections
      this.sectionPatterns.subsection.lastIndex = 0;
      
      while ((match = this.sectionPatterns.subsection.exec(text)) !== null) {
        const subsectionTitle = match[1].toLowerCase();
        const subsectionContent = match[2].trim();
        const sectionType = this.determineSectionType(subsectionTitle);
        
        const startPos = document.positionAt(match.index);
        const endPos = document.positionAt(match.index + match[0].length);
        
        sections.push({
          range: new vscode.Range(startPos, endPos),
          text: subsectionContent,
          sectionType,
          topic: this.extractTopicFromText(subsectionContent)
        });
      }
    }
    
    // If still no sections, split by paragraphs
    if (sections.length === 0) {
      const paragraphs = text.split(/\n\s*\n/);
      let currentPosition = 0;
      
      for (const paragraph of paragraphs) {
        if (paragraph.trim().length < 100) {
          currentPosition += paragraph.length + 2;
          continue;
        }
        
        const startPos = document.positionAt(currentPosition);
        const endPos = document.positionAt(currentPosition + paragraph.length);
        
        sections.push({
          range: new vscode.Range(startPos, endPos),
          text: paragraph,
          sectionType: 'other',
          topic: this.extractTopicFromText(paragraph)
        });
        
        currentPosition += paragraph.length + 2;
      }
    }
    
    return sections;
  }
  
  extractCitations(text: string): string[] {
    const citations: string[] = [];
    this.sectionPatterns.citation.lastIndex = 0;
    
    let match;
    while ((match = this.sectionPatterns.citation.exec(text)) !== null) {
      const citationKeys = match[1].split(',').map(key => key.trim());
      citations.push(...citationKeys);
    }
    
    return [...new Set(citations)]; // Remove duplicates
  }
  
  isCitationInText(text: string, citationKey: string): boolean {
    const citationPattern = new RegExp(`\\\\cite\\{[^}]*${citationKey}[^}]*\\}`, 'i');
    return citationPattern.test(text);
  }
  
  suggestCitationPosition(document: vscode.TextDocument, section: LatexSection): vscode.Position {
    // Find a good position to insert citation in the section
    const text = section.text;
    
    // Look for sentences that end with punctuation
    const sentences = text.split(/[.!?]+/);
    let currentLength = 0;
    
    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i].trim();
      if (sentence.length > 50 && i < sentences.length - 1) {
        // Position at end of this sentence
        const positionInSection = currentLength + sentence.length;
        const documentPosition = document.positionAt(
          document.offsetAt(section.range.start) + positionInSection
        );
        return documentPosition;
      }
      currentLength += sentence.length + 1; // +1 for punctuation
    }
    
    // Default to end of section
    return section.range.end;
  }
  
  private determineSectionType(title: string): LatexSection['sectionType'] {
    const lowerTitle = title.toLowerCase();
    
    if (lowerTitle.includes('intro')) return 'introduction';
    if (lowerTitle.includes('related') || lowerTitle.includes('literature')) return 'related';
    if (lowerTitle.includes('method') || lowerTitle.includes('approach')) return 'method';
    if (lowerTitle.includes('experiment') || lowerTitle.includes('result')) return 'experiment';
    if (lowerTitle.includes('conclusion') || lowerTitle.includes('discussion')) return 'conclusion';
    if (lowerTitle.includes('abstract')) return 'abstract';
    
    return 'other';
  }
  
  private extractTopicFromText(text: string): string {
    // Extract key phrases from text
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 30);
    
    if (sentences.length === 0) return '';
    
    // Use first significant sentence
    const firstSentence = sentences[0].trim();
    const words = firstSentence.toLowerCase().split(/\s+/).filter(word => 
      word.length > 3 && !this.isCommonWord(word)
    );
    
    if (words.length >= 2) {
      return `${words[0]} ${words[1]}`;
    } else if (words.length === 1) {
      return words[0];
    }
    
    return '';
  }
  
  private isCommonWord(word: string): boolean {
    const commonWords = new Set([
      'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what',
      'which', 'their', 'there', 'about', 'would', 'these', 'other', 'into',
      'could', 'should', 'because', 'however', 'therefore', 'additionally',
      'paper', 'study', 'research', 'work', 'propose', 'show', 'demonstrate'
    ]);
    return commonWords.has(word);
  }
}