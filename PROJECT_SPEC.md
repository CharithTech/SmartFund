# SmartFund Project Specification

## Objectives

SmartFund is an AI-driven platform that enables startups and investors to discover mutually relevant matches.

The project aims to:

- Provide role-based experiences for startups, investors, and administrators.
- Capture structured startup and investor profiles.
- Use embeddings and vector search to support semantic matching.
- Use Gemini API capabilities to assist matching insights and platform interactions.
- Provide secure, maintainable APIs and a responsive web interface.
- Build the platform in stages without coupling frontend and backend business logic.

## User Roles

### Startup

Startups can maintain their organizational profile, describe funding requirements, and discover relevant investor opportunities.

### Investor

Investors can maintain investment preferences and discover startups matching their sector, stage, funding, and location interests.

### Admin

Administrators can oversee platform users and data, moderate content, and support platform operations.

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | React.js, Vite |
| Styling | Tailwind CSS |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Vector database | ChromaDB |
| Embeddings | Sentence Transformers |
| LLM | Gemini API |
| Authentication | JWT |

## Core Requirements

1. Independent frontend and backend applications.
2. Secure environment-based configuration and secret management.
3. JWT authentication and role-based authorization.
4. Startup and investor profile management.
5. Admin user and platform-management capabilities.
6. Semantic embedding generation and vector-based retrieval.
7. AI-assisted startup-investor matching explanations.
8. PostgreSQL persistence through SQLAlchemy.
9. RESTful, documented FastAPI APIs.
10. Responsive Tailwind CSS interface.
11. Modular and maintainable project structure.

## Initial Scope

The initial implementation includes project structure and configuration only. Authentication, database models, matching algorithms, and user interfaces are milestone work for later development phases.
