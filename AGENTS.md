# AGENTS.md

## Project

Maropost Neural Network is an AI-powered product documentation intelligence platform for Maropost products. It uses Galaxy and related product knowledge sources to support recursive ingestion, product hierarchy, module mapping, search, citations, gap analysis, and truth governance.

## GSD Workflow

- Project context lives in `.planning/PROJECT.md`.
- Requirements live in `.planning/REQUIREMENTS.md`.
- The execution roadmap lives in `.planning/ROADMAP.md`.
- Current state lives in `.planning/STATE.md`.
- Start execution with `$gsd-discuss-phase 1`, then `$gsd-plan-phase 1`.

## Engineering Priorities

1. Preserve source fidelity: every indexed chunk needs source URL, source family, product, module, and citation metadata.
2. Treat product hierarchy and module mapping as first-class data.
3. Keep admin governance workflows separate from user-facing search workflows.
4. Build ingestion observability before expanding advanced AI features.
5. Do not generate or display unsupported answers as truth; cite evidence or mark insufficiency.

## Current Phase

Phase 1: Product Taxonomy And Source Registry.

Goal: Establish the product/module hierarchy and governed source configuration foundation.
