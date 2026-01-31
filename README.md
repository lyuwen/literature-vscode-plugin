# Literature Suggestion VS Code Extension

An intelligent VS Code extension that suggests relevant literature references while you write academic papers.

## Features

### 🎯 **Smart Suggestions**
- **Background analysis**: Automatically analyzes your writing as you type
- **Selection-based**: Select text and get instant literature suggestions
- **Document analysis**: Analyze entire document for comprehensive references

### 📝 **LaTeX Integration**
- **Automatic citation insertion**: Insert LaTeX `\cite{}` commands with one click
- **Section-aware**: Understands LaTeX document structure (abstract, introduction, related work, etc.)
- **BibTeX generation**: Export all referenced papers as a BibTeX file

### 🔄 **Session Management**
- **Workspace-based sessions**: Each project directory is a separate session
- **Context learning**: Learns from your feedback and preferences
- **Session persistence**: Resume work across VS Code sessions

### ⚙️ **Configuration**
- **Multiple embedding providers**: Choose between SentenceTransformers (free), OpenAI (high quality), or mock (testing)
- **Custom preferences**: Set preferred venues, citation styles, and more
- **Server configuration**: Connect to your own literature suggestion server

## Installation

### Prerequisites
1. **Literature Suggestion Server**: Must be running locally or accessible
   ```bash
   cd literature-suggestion-tool
   EMBEDDING_PROVIDER=sentence-transformers npm run start:stateful
   ```

2. **VS Code**: Version 1.85 or higher

### Installation Methods

#### From VSIX (Recommended)
1. Package the extension:
   ```bash
   npm install -g @vscode/vsce
   vsce package
   ```
2. Install in VS Code:
   - Open VS Code
   - Go to Extensions view (Ctrl+Shift+X)
   - Click "..." menu → "Install from VSIX..."
   - Select the generated `.vsix` file

#### From Source
1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd literature-vscode-plugin
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Open in VS Code:
   ```bash
   code .
   ```

4. Press F5 to run in Extension Development Host

## Usage

### Basic Workflow
1. **Open a LaTeX or Markdown document**
2. **Select text** you want literature for
3. **Press Ctrl+Shift+L** (Cmd+Shift+L on Mac)
4. **Browse suggestions** in the side panel
5. **Click "Insert Citation"** to add to your document
6. **Export BibTeX** when ready

### Commands
- `Literature: Get suggestions for selected text` (Ctrl+Shift+L)
- `Literature: Analyze entire document`
- `Literature: Export BibTeX for all references`
- `Literature: Open suggestion panel`
- `Literature: Refresh session context`
- `Literature: Clear local cache`

### Configuration
Add to your VS Code settings (`settings.json`):
```json
{
  "literatureSuggestion.serverUrl": "http://localhost:3001",
  "literatureSuggestion.autoAnalyze": true,
  "literatureSuggestion.analysisInterval": 3000,
  "literatureSuggestion.maxSuggestions": 5,
  "literatureSuggestion.citationStyle": "\\cite{}",
  "literatureSuggestion.preferredVenues": ["NeurIPS", "ICML", "ACL"],
  "literatureSuggestion.embeddingProvider": "sentence-transformers",
  "literatureSuggestion.openaiApiKey": ""
}
```

## Architecture

### Components
1. **Session Manager**: Manages workspace-based sessions with the literature server
2. **Suggestion Service**: Handles text analysis and suggestion retrieval
3. **LaTeX Analyzer**: Parses LaTeX documents and understands structure
4. **BibTeX Generator**: Creates BibTeX files from referenced papers
5. **UI Components**: Suggestion panel, status bar, and webviews

### Integration Points
- **Literature Suggestion Server**: Communicates via REST API
- **VS Code API**: Uses editor, workspace, and UI APIs
- **LaTeX Documents**: Specialized analysis for academic writing

## Development

### Project Structure
```
literature-vscode-plugin/
├── src/
│   ├── extension.ts          # Main extension entry point
│   ├── session-manager.ts    # Directory-based session management
│   ├── latex-analyzer.ts     # LaTeX parsing and analysis
│   ├── suggestion-service.ts # Integration with literature service
│   ├── ui/
│   │   ├── suggestion-panel.ts
│   │   └── status-bar.ts
│   └── utils/
│       └── bibtex-generator.ts
├── package.json              # Extension manifest
└── tsconfig.json            # TypeScript configuration
```

### Building
```bash
# Install dependencies
npm install

# Compile TypeScript
npm run compile

# Watch for changes
npm run watch

# Package for distribution
vsce package
```

### Testing
```bash
# Run tests (when implemented)
npm test

# Run in Extension Development Host
npm run compile
# Then press F5 in VS Code
```

## Dependencies

### Runtime
- **axios**: HTTP client for server communication
- **VS Code API**: Provided by VS Code runtime

### Development
- **TypeScript**: Language and type definitions
- **@types/vscode**: VS Code API type definitions
- **@types/node**: Node.js type definitions

## Roadmap

### Short-term (v0.2)
- [ ] Real paper details fetching
- [ ] Advanced filtering and sorting
- [ ] Citation style customization
- [ ] Performance optimizations

### Medium-term (v0.5)
- [ ] Multi-document session support
- [ ] Collaborative filtering
- [ ] Advanced LaTeX parsing
- [ ] Integration with reference managers

### Long-term (v1.0)
- [ ] Offline mode with local embeddings
- [ ] AI-powered writing suggestions
- [ ] Conference/journal-specific templates
- [ ] Integration with academic databases

## License

MIT License - see LICENSE file for details

## Support

- **Issues**: Report bugs and feature requests on GitHub
- **Documentation**: See the main [Literature Suggestion Tool](https://github.com/your-org/literature-suggestion-tool) repository
- **Server Setup**: Ensure the literature suggestion server is running and accessible