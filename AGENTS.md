# AGENTS.md

## Project

Maropost Neural Network is an AI-powered Product Documentation Intelligence Engine for Maropost products. It is a product intelligence operating system, not a chatbot project. It uses Galaxy and related product knowledge sources to support recursive ingestion, product hierarchy, link intelligence, module mapping, search, citations, gap analysis, drift detection, evidence tiers, and truth governance.

## GSD Workflow

- Project context lives in `.planning/PROJECT.md`.
- Requirements live in `.planning/REQUIREMENTS.md`.
- The execution roadmap lives in `.planning/ROADMAP.md`.
- Current state lives in `.planning/STATE.md`.
- Principal architecture lives in `.planning/ARCHITECTURE.md`.
- Start execution with `$gsd-discuss-phase 1`, then `$gsd-plan-phase 1`.

## Engineering Priorities

1. Preserve the ontology spine: Maropost -> Product -> Branch -> Module -> Folder -> Article -> Chunk -> Evidence -> Truth.
2. Preserve source fidelity: every indexed chunk needs source URL, source family, product, branch, module, freshness, evidence tier, and citation metadata.
3. Treat Link Intelligence as a first-class graph layer. Important links must be relationship records with `from_node`, `to_node`, `relationship_type`, `source`, `confidence`, `created_at`, and `last_verified_at`, not plain URL-only fields.
4. Treat product hierarchy and module mapping as first-class data.
5. Use React + Vite + TypeScript for frontend and Node.js + TypeScript for backend unless a later decision explicitly changes this.
6. Use Postgres, Redis, and vector retrieval with metadata filters for the MVP foundation.
7. Keep admin governance workflows separate from user-facing search workflows.
8. Build ingestion observability before expanding advanced AI features.
9. Do not generate or display unsupported answers as truth; cite evidence or mark insufficiency.

## Current Phase

Phase 1: Product Shell.

Goal: Establish the React/Vite product shell, Galaxy root, six products, universal branches, modules, product overview pages, and base link graph schema.
