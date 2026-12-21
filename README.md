# MovieNote

**MovieNote** is a full-stack movie tracking application that helps users discover movies, explore details, build a personal Watchlist, and keep track of watched movies and viewing history.

The application supports both guest users and registered accounts. Guest data is stored locally in the browser, while registered users have private, persistent libraries stored in PostgreSQL.

## Live Demo

**Live Application:** [MovieNote](https://movie-explorer-3l5l.onrender.com)

## Features

### Movie Discovery

- Browse popular movies using data from The Movie Database (TMDB).
- Search for movies by title.
- View detailed movie information.
- Explore movies, animation, and series.
- Filter and discover content using advanced search options.
- View movie trailers where available.

### Personal Library

- Add movies to your Watchlist.
- Track movies you have watched.
- Keep a viewing history with viewing dates.
- Organize your personal movie collection.
- Access your library across sessions.

### Authentication and User Accounts

- User registration with first name, last name, email, and password.
- Secure login and logout.
- Password hashing using bcrypt.
- HTTP-only cookie-based authentication sessions.
- Persistent authentication across page refreshes and browser restarts.
- Private user libraries with server-side data isolation.
- Guest library import during registration or login.

### Guest Mode

- Use the application without creating an account.
- Store library data in browser localStorage.
- Import guest library items into a registered account.
- Continue using the application without authentication.

## Technology Stack

### Frontend

- **React 19** — component-based user interface.
- **TypeScript** — static typing and improved maintainability.
- **Vite** — frontend development server and build tool.
- **Tailwind CSS** — utility-first styling.
- **React Testing Library** — frontend component testing.
- **Vitest** — frontend unit and integration testing.

### Backend

- **Node.js** — JavaScript runtime.
- **Express 5** — REST API and server-side application logic.
- **TypeScript** — type-safe backend development.
- **PostgreSQL** — persistent relational database.
- **bcrypt** — secure password hashing.
- **HTTP-only cookies** — session-based authentication.

### External API

- **TMDB API** — movie information, search results, posters, and related content.

TMDB requests are handled through the Express backend. API credentials are stored in server-side environment variables and are never exposed to the browser.

### Testing and Code Quality

- **Vitest** — unit and integration tests.
- **React Testing Library** — frontend behavior testing.
- **Supertest** — backend API testing.
- **Playwright** — end-to-end testing.
- **ESLint** — code linting.
- **TypeScript** — static type checking.

## Application Architecture

MovieNote follows a client-server architecture.

```text
                 Browser
                    |
                    v
             React Frontend
              (Vite + TS)
                    |
                    v
             Express REST API
                    |
          +---------+---------+
          |                   |
          v                   v
      PostgreSQL           TMDB API
     User Accounts       Movie Data
     User Libraries
     Authentication
```

### Data Storage

The application uses two storage approaches:

**Guest users**

- Library data is stored in browser localStorage.
- No account is required.

**Registered users**

- User accounts and library data are stored in PostgreSQL.
- Passwords are stored as bcrypt hashes.
- Authentication uses HTTP-only cookies.
- Each user can access only their own library.
- Library data persists across sessions and devices.

When a guest registers or signs in, their local library is imported into their account without duplicating existing items or overwriting existing account data.

## Project Structure

```text
.
├── apps/
│   ├── web/                 # React frontend
│   └── api/                 # Express backend
├── e2e/                     # Playwright end-to-end tests
├── docs/                    # Project documentation
├── .opencode/               # OpenCode agents and commands
├── AGENTS.md                # AI agent instructions
├── opencode.jsonc           # OpenCode configuration
├── .env.example             # Environment variable template
├── package.json             # Root workspace configuration
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 22.18 or newer
- npm
- TMDB API credentials
- PostgreSQL database (required for registered accounts)

### Installation

Clone the repository:

```bash
git clone https://github.com/DimaDamage91/movie-explorer.git
cd movie-explorer
```

Install dependencies:

```bash
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

Configure the required environment variables in `.env`.

### Environment Variables

The application uses environment variables for API credentials and database configuration.

| Variable            | Description                                              |
| ------------------- | -------------------------------------------------------- |
| `TMDB_ACCESS_TOKEN` | TMDB API access token                                    |
| `TMDB_API_KEY`      | TMDB API key (if configured instead of the access token) |
| `DATABASE_URL`      | PostgreSQL connection string                             |

Use the variable names and configuration documented in `.env.example` and `docs/development.md`.

Never commit real API credentials, database passwords, or other secrets to the repository.

### Running Locally

Start the development environment:

```bash
npm run dev
```

Default development URLs:

- Frontend: http://localhost:5173
- Backend API: http://localhost:3001

### Running Tests

Run unit and integration tests:

```bash
npm run test
```

Run the complete verification workflow:

```bash
npm run verify
```

The verification workflow includes linting, type checking, tests, and production builds.

## Deployment

The application is deployed using **Render**, with **Neon PostgreSQL** as the managed database provider.

- Render hosts the application and Express backend.
- Neon provides persistent PostgreSQL storage.
- Environment variables are configured through the deployment environment.
- TMDB credentials remain on the server side.

## Third-Party Services

- [The Movie Database (TMDB)](https://www.themoviedb.org/) — movie metadata and related content.
- [Render](https://render.com/) — application hosting.
- [Neon](https://neon.com/) — managed PostgreSQL database.

This product uses the TMDB API but is not endorsed or certified by TMDB.

---

**MovieNote** — Discover movies. Build your watchlist. Remember what you've watched.
