export interface KnowledgeLink {
  id: string;
  sourceType: 'pdf' | 'notebook';
  sourceId: string;
  sourcePage?: number;
  targetType: 'pdf' | 'notebook';
  targetId: string;
  targetPage?: number;
  label: string;
  createdAt: number;
}

export interface DocumentTagRecord {
  docKey: string;
  docType: 'pdf' | 'notebook';
  docId: string;
  tags: string[];
  topic: string;
  updatedAt: number;
}

export interface KnowledgeGraphNode {
  id: string;
  docKey: string;
  docType: 'pdf' | 'notebook';
  docId: string;
  label: string;
  topic: string;
  tags: string[];
}

export interface KnowledgeGraphEdge {
  id: string;
  from: string;
  to: string;
  label: string;
}

export interface KnowledgeGraphData {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
}

export interface SmartSearchResult {
  id: string;
  docType: 'pdf' | 'notebook';
  docId: string;
  title: string;
  snippet: string;
  matchKind: 'document' | 'content' | 'tag';
  pageNumber?: number;
  pageId?: string;
}

export function makeDocKey(docType: 'pdf' | 'notebook', docId: string): string {
  return `${docType}:${docId}`;
}
