PROMPT STARTS HERE

You are a senior backend architect and infrastructure engineer.

I am building a venture-scale Assessment Data Infrastructure Engine.

This is NOT a UI project.
This is NOT a simple converter.
This must be built as a scalable backend system.

I want you to design and implement a production-ready backend architecture using:

Node.js

TypeScript

Express (or Fastify)

PostgreSQL

Clean architecture principles

The goal is to transform messy question banks (CSV, Excel, QTI XML) into a canonical internal schema, validate them, detect duplicates, and export structured formats.

1️⃣ System Requirements

Build the following core modules:

A. Canonical Question Schema

Design a robust internal schema that includes:

id (UUID)

type (mcq | msq | numeric | subjective)

stem

options (array)

correctAnswer

solution

metadata:

subject

topic

difficulty (float)

bloomsLevel

tags

source

version

validationStatus

qualityScore

createdAt

updatedAt

This schema must be future-proof and extensible.

B. Ingestion Layer

Build modular ingestion services:

CSV parser

Excel (.xlsx) parser

QTI XML parser

Each must:

Parse input

Map fields to canonical schema

Normalize formatting

Store structured data in PostgreSQL

Use clean separation of concerns.

C. Validation Engine

Build a validation module that checks:

Missing correct answers

Duplicate options

Empty fields

Broken HTML

Inconsistent question types

Metadata completeness

Invalid difficulty ranges

Return structured validation reports with:

error list

severity levels

suggested fixes

D. Duplicate Detection Engine

Implement:

Text normalization

Hash-based exact duplicate detection

Basic fuzzy matching using cosine similarity (TF-IDF or simple embeddings)

Duplicate cluster grouping

Store duplicate groups in DB.

E. Export Layer

Implement pluggable export modules:

Canonical JSON export

QTI 1.2 export

QTI 2.1 export

Use adapter pattern.

Exports must validate before generating output.

2️⃣ API Layer

Design RESTful endpoints:

POST /upload
POST /validate
GET /questions/:id
POST /export
GET /duplicates
GET /validation-report/:batchId

Use DTO validation (Zod or class-validator).

3️⃣ Architecture Requirements

Use layered architecture (Controller → Service → Repository)

Use dependency injection

Use environment config

Use logging middleware

Handle errors properly

Use async/await

Ensure scalability

4️⃣ Database Design

Design PostgreSQL tables for:

questions

metadata

validation_results

duplicate_clusters

upload_batches

Provide schema.sql.

5️⃣ Code Quality Requirements

Strong TypeScript typing

No any types

Modular folder structure

No business logic in controllers

Proper separation of parsing logic

Clear interfaces

6️⃣ Output

Generate:

Project folder structure

package.json

tsconfig.json

Database schema

Core service code

Example CSV ingestion example

Example validation output

Example duplicate detection output

Do NOT generate frontend UI.

Focus only on backend infrastructure.

Think like you're building something that must handle 5 million questions.

Avoid shortcuts.

Design for scale.

PROMPT ENDS HERE
🧠 How You Should Use This

Do NOT:

Ask AI to build everything in one shot.

Blindly copy code.

Skip architecture review.

Instead:

Generate architecture.

Review structure.

Refine schema.

Implement module-by-module.

Test each layer.

⚠️ Important

If you give weak prompts like:

“Build a question parser backend”

You will get a toy.

If you give structured prompts like above,
you get infrastructure-grade thinking.