<div align="center">
  <img
    src="https://github.com/user-attachments/assets/75e1d7d1-b5d8-427a-b192-c666d4f077fa"
    alt="JIPAN, PandAI's panda study companion, on a pine-green hero banner"
    width="1568"
    height="900"
  />

  <h1 align="center">PandAI</h1>

  <p align="center">
    <strong>Study planner for college students.</strong><br />
    Estimates how long each assignment will take with machine learning and schedules study blocks around your classes, sleep, and focus hours.
  </p>

  <p align="center">
    <a href="#getting-started"><img src="https://img.shields.io/badge/Run_Locally-2F6B4F?style=for-the-badge" alt="Run Locally" width="115" height="28" /></a>&nbsp;
    <a href="https://github.com/diptaz/PandAI/issues/new?labels=bug&template=bug_report.md"><img src="https://img.shields.io/badge/Report_a_Bug-57665E?style=for-the-badge" alt="Report a Bug" width="122" height="28" /></a>&nbsp;
    <a href="https://github.com/diptaz/PandAI/issues/new?labels=enhancement&template=user_story.md"><img src="https://img.shields.io/badge/Request_a_Feature-57665E?style=for-the-badge" alt="Request a Feature" width="162" height="28" /></a>
  </p>

  <p align="center">
    <a href="https://github.com/diptaz/PandAI/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/diptaz/PandAI/ci.yml?branch=integration%2Fpandai&style=flat-square&label=CI" alt="PandAI CI status on integration/pandai" height="20" /></a>&nbsp;
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-2F6B4F?style=flat-square" alt="MIT License" width="82" height="20" /></a>
  </p>

  <p align="center">
    <a href="#overview">Overview</a> ·
    <a href="#repository-structure">Structure</a> ·
    <a href="#tech-stack">Tech Stack</a> ·
    <a href="#contributing--git-workflow">Contributing</a> ·
    <a href="#core-team">Team</a>
  </p>
</div>

---

## Overview

PandAI helps college students turn deadlines into realistic study schedules without manual planning. Instead of guessing how long an assignment will take, the app estimates task duration from course mastery, task type, and workload size, then fits study sessions around existing classes, sleep hours, and personal focus times.

The monorepo splits responsibilities across three services:

| Service | Stack | Role |
| :--- | :--- | :--- |
| Mobile app | Expo (React Native) | Onboarding, routine setup, course management, and daily schedule UI |
| Core API | NestJS, Prisma, PostgreSQL | Authentication, user preferences, routines, courses, and schedule logic |
| ML service | FastAPI, scikit-learn | Deterministic task duration prediction with latency under 100 ms |

## Getting Started

The backend, ML service, and database run together in Docker Compose so every contributor works against the same environment.

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running)
- Expo Go installed on an iOS or Android device (or a local emulator)
- Node.js 26 LTS and Python 3.15.2 (optional, only needed when running services outside Docker)

### Local Setup

1. **Create your local environment file**

   Copy `.env.example` to `.env` in the repository root and set `JWT_SECRET` and `ML_API_KEY` (see comments inside `.env.example` for generating random values):

   ```bash
   cp .env.example .env
   ```

2. **Start the API, ML service, and PostgreSQL**

   From the repository root, build and start all containerized services:

   ```bash
   docker compose up -d --build
   ```

   On the first run, push the Prisma schema to PostgreSQL:

   ```bash
   docker compose exec backend npx prisma db push
   ```

   | Service | Local Endpoint | Notes |
   | :--- | :--- | :--- |
   | NestJS API | `http://localhost:3000` | Interactive Swagger docs at `http://localhost:3000/docs` |
   | FastAPI ML | `http://localhost:8000` | Health check at `http://localhost:8000/ml/health` |
   | PostgreSQL | `localhost:5432` | Uses `POSTGRES_PORT` from `.env` if overridden |

3. **Start the mobile client (Expo)**

   In a separate terminal, install mobile dependencies and launch Metro:

   ```bash
   cd apps/mobile
   npm install
   npx expo start -c
   ```

   Scan the QR code in your terminal using Expo Go, or press `a` / `i` to open on a local emulator.

## Repository Structure

```text
PandAI/
├── .github/
│   └── workflows/        # GitHub Actions CI quality gates
├── apps/
│   ├── api/              # NestJS backend & Prisma schema
│   └── mobile/           # Expo (React Native) client
├── datasheet/            # Training datasets
├── machine-learning/     # Training notebooks & tuning artifacts
├── ml-service/           # FastAPI inference service & contract tests
├── .env.example
└── docker-compose.yml
```

## Tech Stack

<div align="center">

[![Pydantic][Pydantic-badge]][Pydantic-url]
[![NestJS][NestJS-badge]][NestJS-url]
[![Postman][Postman-badge]][Postman-url]
[![Jupyter][Jupyter-badge]][Jupyter-url]
[![scikit-learn][Sklearn-badge]][Sklearn-url]
[![Prettier][Prettier-badge]][Prettier-url]
[![JavaScript][JS-badge]][JS-url]
[![Swagger][Swagger-badge]][Swagger-url]
[![Vitest][Vitest-badge]][Vitest-url]
[![Conda-Forge][Conda-badge]][Conda-url]
[![Node.js][Node-badge]][Node-url]
[![Pytest][Pytest-badge]][Pytest-url]
[![Docker][Docker-badge]][Docker-url]
[![GitHub Actions][GitHub-badge]][GitHub-url]
[![TypeScript][TS-badge]][TS-url]
[![Python][Python-badge]][Python-url]
[![PostgreSQL][Postgres-badge]][Postgres-url]
[![k6][K6-badge]][K6-url]
[![Axios][Axios-badge]][Axios-url]
[![Pandas][Pandas-badge]][Pandas-url]
[![FastAPI][FastAPI-badge]][FastAPI-url]
[![NumPy][NumPy-badge]][NumPy-url]
[![Prisma][Prisma-badge]][Prisma-url]
[![React Native][React-badge]][React-url]
[![Expo][Expo-badge]][Expo-url]
[![Oxlint][Oxlint-badge]][Oxlint-url]
[![JWT][JWT-badge]][JWT-url]

</div>

## Contributing & Git Workflow

Direct pushes to `main` and `integration/pandai` are restricted. All changes go through Pull Requests and must pass the `ci-quality-gate` workflow before merge.

### Branching Strategy

Merge flow: `feat/KAN-XX-*` -> `integration/pandai` -> `main`

| Branch | PR Target | Purpose |
| :--- | :--- | :--- |
| `main` | From `integration/pandai` | Stable release branch for sprint delivery |
| `integration/pandai` | From feature, fix, or docs branches | Pre-production integration branch; triggers automated CI checks |
| `feat/KAN-XX-*`, `fix/*`, `docs/*` | `integration/pandai` | Scoped feature, bug fix, and documentation work |

### Commit Message Convention

All commits follow Conventional Commits linked to a Jira issue key:

```text
<type>(KAN-xx): <concise description>
```

| Type | Purpose |
| :--- | :--- |
| `feat` | New feature or capability |
| `fix` | Bug fix |
| `refactor` | Code restructuring without functional changes |
| `test` | Adding or updating automated tests |
| `docs` | Documentation updates |

Example: `feat(KAN-26): add regression endpoint for study duration prediction`

## Core Team

<div align="center">
<table>
  <tr>
    <td align="center" width="220">
      <a href="https://github.com/diptaz">
        <img src="https://images.weserv.nl/?url=github.com/diptaz.png&w=160&h=160&fit=cover&mask=circle" width="72" height="72" alt="" /><br />
        <strong>I Gede Wahyu Dipta Pariandika</strong>
      </a><br />
      Product Owner
    </td>
    <td align="center" width="220">
      <a href="https://github.com/MaulidanFazri">
        <img src="https://images.weserv.nl/?url=github.com/MaulidanFazri.png&w=160&h=160&fit=cover&mask=circle" width="72" height="72" alt="" /><br />
        <strong>Maulidan Fazri</strong>
      </a><br />
      Quality Assurance
    </td>
    <td align="center" width="220">
      <a href="https://github.com/allanfisthiantara">
        <img src="https://images.weserv.nl/?url=github.com/allanfisthiantara.png&w=160&h=160&fit=cover&mask=circle" width="72" height="72" alt="" /><br />
        <strong>Bernardus Allan Fisthiantara</strong>
      </a><br />
      ML Engineer
    </td>
  </tr>
</table>
<table>
  <tr>
    <td align="center" width="220">
      <a href="https://github.com/FriskaDeviana">
        <img src="https://images.weserv.nl/?url=github.com/FriskaDeviana.png&w=160&h=160&fit=cover&mask=circle" width="72" height="72" alt="" /><br />
        <strong>Friska Deviana</strong>
      </a><br />
      Frontend Developer
    </td>
    <td align="center" width="220">
      <a href="https://github.com/AldridgeHanselRobin">
        <img src="https://images.weserv.nl/?url=github.com/AldridgeHanselRobin.png&w=160&h=160&fit=cover&mask=circle" width="72" height="72" alt="" /><br />
        <strong>Aldridge Hansel Robin</strong>
      </a><br />
      Backend Developer
    </td>
  </tr>
</table>
</div>

<!-- MARKDOWN LINKS & IMAGES -->
[Expo-badge]: https://img.shields.io/badge/Expo-1B1F23?style=for-the-badge&logo=expo&logoColor=white
[Expo-url]: https://expo.dev/
[React-badge]: https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[React-url]: https://reactnative.dev/
[JS-badge]: https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black
[JS-url]: https://developer.mozilla.org/en-US/docs/Web/JavaScript
[NestJS-badge]: https://img.shields.io/badge/NestJS-E0234E?style=for-the-badge&logo=nestjs&logoColor=white
[NestJS-url]: https://nestjs.com/
[TS-badge]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[TS-url]: https://www.typescriptlang.org/
[Node-badge]: https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white
[Node-url]: https://nodejs.org/
[Prisma-badge]: https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white
[Prisma-url]: https://www.prisma.io/
[Postgres-badge]: https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white
[Postgres-url]: https://www.postgresql.org/
[Swagger-badge]: https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black
[Swagger-url]: https://swagger.io/
[JWT-badge]: https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white
[JWT-url]: https://jwt.io/
[Axios-badge]: https://img.shields.io/badge/Axios-5A29E4?style=for-the-badge&logo=axios&logoColor=white
[Axios-url]: https://axios-http.com/
[FastAPI-badge]: https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi
[FastAPI-url]: https://fastapi.tiangolo.com/
[Python-badge]: https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white
[Python-url]: https://www.python.org/
[Sklearn-badge]: https://img.shields.io/badge/scikit--learn-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white
[Sklearn-url]: https://scikit-learn.org/
[Pandas-badge]: https://img.shields.io/badge/Pandas-150458?style=for-the-badge&logo=pandas&logoColor=white
[Pandas-url]: https://pandas.pydata.org/
[NumPy-badge]: https://img.shields.io/badge/NumPy-013243?style=for-the-badge&logo=numpy&logoColor=white
[NumPy-url]: https://numpy.org/
[Pydantic-badge]: https://img.shields.io/badge/Pydantic-E92063?style=for-the-badge&logo=pydantic&logoColor=white
[Pydantic-url]: https://docs.pydantic.dev/
[Jupyter-badge]: https://img.shields.io/badge/Jupyter-F37626?style=for-the-badge&logo=jupyter&logoColor=white
[Jupyter-url]: https://jupyter.org/
[Conda-badge]: https://img.shields.io/badge/Conda--Forge-44A833?style=for-the-badge&logo=condaforge&logoColor=white
[Conda-url]: https://conda-forge.org/
[Vitest-badge]: https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white
[Vitest-url]: https://vitest.dev/
[Pytest-badge]: https://img.shields.io/badge/Pytest-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white
[Pytest-url]: https://docs.pytest.org/
[Oxlint-badge]: https://img.shields.io/badge/Oxlint-1B1F23?style=for-the-badge&logo=oxc&logoColor=white
[Oxlint-url]: https://oxc.rs/docs/guide/usage/linter.html
[Prettier-badge]: https://img.shields.io/badge/Prettier-F7B93E?style=for-the-badge&logo=prettier&logoColor=black
[Prettier-url]: https://prettier.io/
[Postman-badge]: https://img.shields.io/badge/Postman-FF6C37?style=for-the-badge&logo=postman&logoColor=white
[Postman-url]: https://www.postman.com/
[K6-badge]: https://img.shields.io/badge/k6-7D64FF?style=for-the-badge&logo=k6&logoColor=white
[K6-url]: https://k6.io/
[Docker-badge]: https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white
[Docker-url]: https://www.docker.com/
[GitHub-badge]: https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=github-actions&logoColor=white
[GitHub-url]: https://github.com/features/actions
