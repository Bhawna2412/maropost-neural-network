# Architecture: Maropost Neural Network

**Created:** 2026-04-28
**Sources:** User architecture brief, `/Users/0441mpind/Desktop/maropost-knowledge-universe-blueprint.docx`, and `https://v0-system-architecture-design-sandy-eta.vercel.app/`

## Principal Architecture View

Maropost Neural Network is a product intelligence operating system. It should not be planned as a chatbot with documents attached. The system is a governed knowledge pipeline that converts fragmented product documentation into evidence-backed, product-aware truth records.

## Ontology Spine

Every component must preserve lineage through:

```text
Maropost -> Product -> Branch -> Module -> Folder -> Article -> Chunk -> Evidence -> Truth
```

If a record, endpoint, worker, or UI screen cannot connect back to this spine, it should be questioned before implementation.

## Products

1. Commerce Cloud
2. Marketing Cloud
3. Merchandising Cloud
4. Service Cloud
5. Neto by Maropost
6. Retail Express by Maropost

## Universal Branch Template

Each product uses the same source branch template:

1. Help Articles
2. Release Notes
3. API Documentation
4. Resources & Blogs
5. Community Discussions
6. Product Ideas
7. Training Videos

This creates 42 connector instances in a fully configured deployment: 6 products x 7 branch types.

## Architecture Layers

| Layer | Responsibility |
|-------|----------------|
| Source Hierarchy | Defines Galaxy root, products, branches, modules, folders, articles, chunks, evidence, and truth lineage. |
| Connector | Fetches raw content per product and branch with isolated credentials and source-specific rules. |
| Processing | Converts raw payloads through fetch, normalize, enrich, chunk, embed, and module mapping stages. |
| Storage | Preserves immutable raw payloads, canonical artifacts, versions, chunks, embeddings, evidence, audit events, and truth records. |
| Intelligence | Powers intent routing, tier-aware retrieval, evidence ranking, answers, gap analysis, and drift detection. |
| Truth & Governance | Applies evidence tiers, source priority, module policies, conflict checks, human approval, and resolved truth records. |
| Application | Provides RBAC-separated user and admin consoles. |
| Observability | Tracks freshness, pipeline SLAs, failures, retries, dead letters, circuit breakers, logs, alerts, and audit trails. |

## Processing Pipeline

1. Connector fetches source content.
2. Raw payload is stored immutably.
3. Connector publishes `content.fetched`.
4. Workers normalize raw content into canonical artifacts.
5. Enrichment extracts headings, module candidates, claims, references, and search tags.
6. Chunking creates semantic chunks using branch-specific strategies.
7. Embedding generation writes vector records.
8. Module mapping assigns chunks using category paths, content analysis, and module policies.
9. Evidence records are created for chunks that can support answers or truth resolution.

Each stage must be retryable independently. Failed stages use exponential backoff, dead letter queues, and circuit breakers.

## Intelligence Pipeline

User questions flow through:

1. Intent router: determines product, branch, module, and evidence needs.
2. Tier-aware retrieval: searches filtered vector and keyword indexes.
3. Evidence ranking: combines source authority, freshness, module match, semantic similarity, and conflict status.
4. Answer generation: produces cited answers only from ranked evidence and flags low-confidence claims.

## Gap And Drift Signals

Gap analysis should use at least these signals:

- Release note drift: new or changed behavior without matching help/API/training content.
- Search no-result events: users asked for a topic with no useful result.
- Low-confidence answers: retrieval found weak or insufficient evidence.
- Negative feedback: users marked an answer inaccurate or unhelpful.
- Source freshness drift: source updated but artifact/chunk/evidence is stale.
- Module policy drift: existing mappings no longer satisfy current policy rules.

## Application Surfaces

### User Console

- Dashboard with product cards, health indicators, latest changes, open gaps, and global search.
- Product pages with overview, hierarchy/explorer, search, gaps, and source context.
- Search with product, branch, module, evidence tier, and freshness filters.
- Answers with inline citations, supporting chunks, confidence meter, and feedback.

### Admin Console

- Products and module management.
- Connector configuration and 42-instance dashboard.
- Ingestion run monitoring.
- Source health dashboard.
- Module policy editor.
- Gap review queue.
- Truth conflict queue.
- Audit log viewer.

## Data Model Groups

- Core entities: organizations, products, product branches, modules.
- Ingestion: connectors, connector configs, ingestion runs, ingestion run steps.
- Content: raw payloads, artifacts, artifact versions, chunks, chunk embeddings.
- Knowledge structure: categories, folders, articles, module chunk mappings.
- Intelligence: release notes, release change events, KB claims, gap insights.
- Truth and governance: evidence records, truth records, conflict records, governance resolutions.
- UAT and audit: UAT runs, observations, screenshots, audit events.
- Access control: users, roles, permissions.

## Stack

- Frontend: React + Vite + TypeScript.
- Backend: Node.js + TypeScript.
- Database: Postgres.
- Queue: Redis.
- Search: vector retrieval plus metadata filters.
- UI style: enterprise clean, dark/light mode, graph-friendly dashboards, fast navigation, modular panels.

## Success Metrics

- 70% faster answer retrieval.
- Reduced stale documentation.
- Faster release note alignment.
- Higher support efficiency.
- Trusted AI answers with citations.
