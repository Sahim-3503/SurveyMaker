# SurveyTip Frontend

Frontend application for the SurveyTip enterprise survey platform. Built with React, SurveyJS, and Vite.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the Application](#running-the-application)
- [Database Setup](#database-setup)
- [Project Structure](#project-structure)
- [Technology Stack](#technology-stack)
- [Available Scripts](#available-scripts)
- [Database Schema](#database-schema)

## Prerequisites

Ensure you have the following installed on your machine:

- **Node.js**: v20.x or higher (tested on v24.7.0)
- **npm**: v10.x or higher (tested on v11.5.1)
- **Git**: Latest version
- **Supabase CLI** (optional, for database migrations): `npm install -g @supabase/cli`

## Installation

1. Clone the repository:

```bash
git clone https://github.com/brewrivertech/surveytip-frontend.git
cd surveytip-frontend
```

2. Install dependencies:

```bash
npm install
```

## Configuration

1. Create a `.env` file in the root directory by copying the example:

```bash
cp .env.example .env
```

2. Contact the team lead to obtain the Supabase credentials and update the `.env` file:

```env
VITE_SUPABASE_URL=<provided_by_team_lead>
VITE_SUPABASE_ANON_KEY=<provided_by_team_lead>
```

3. **Supabase Project URL**: https://supabase.com/dashboard/project/[project-id]

## Running the Application

Start the development server:

```bash
npm run dev
```

The application will be available at `http://localhost:5173`

## Database Setup

The project connects to a shared Supabase database instance. Database credentials will be provided by the team lead.

### Option 1: Using Supabase CLI (Recommended)

If you need to run migrations locally:

```bash
# Install Supabase CLI globally
npm install -g @supabase/cli

# Login to Supabase
supabase login

# Link to the project (project-ref will be provided)
supabase link --project-ref <project-ref>

# Pull remote changes
supabase db pull

# Apply migrations (if needed)
supabase db push
```

### Option 2: Direct SQL Editor

Migrations can also be run directly in the Supabase dashboard:

1. Navigate to the SQL Editor in the Supabase dashboard
2. Run migration files from `supabase/migrations/` in chronological order

### Migration Files

Migrations are located in `supabase/migrations/` and should be applied in order:

- `20250917_init.sql` - Initial schema
- `20250201_enterprise_roles.sql` - Enterprise features and RBAC
- `20251119_profiles.sql` - User profiles
- Additional migrations as numbered

## Project Structure

```
surveytip-frontend/
├── src/
│   ├── App.jsx                    # Main application with routing
│   ├── App.css                    # Global styles
│   ├── main.jsx                   # Application entry point
│   ├── AuthContext.jsx            # Authentication state management
│   ├── supabaseClient.js          # Supabase client and database functions
│   ├── SurveyBuilder.jsx          # Survey creation interface
│   ├── RunSurvey.jsx              # Survey response page
│   ├── Dashboard.jsx              # Analytics dashboard
│   ├── Login.jsx                  # Login page
│   ├── Pricing.jsx                # Plan selection page
│   ├── Home.jsx                   # Landing page
│   ├── OrganizationSettings.jsx  # Organization management
│   ├── FeatureGate.jsx            # Feature access control
│   └── assets/                    # Static assets
├── public/                        # Public static files
├── supabase/
│   └── migrations/                # Database migration files
├── .env                           # Environment variables (not in git)
├── .env.example                   # Environment template
├── package.json                   # Dependencies and scripts
├── vite.config.js                 # Vite configuration
└── README.md                      # This file
```

## Technology Stack

### Core Dependencies

- **React** 19.1.1 - UI library
- **React Router DOM** 7.8.2 - Client-side routing
- **Vite** 5.0.0 - Build tool and dev server

### Survey Components

- **SurveyJS Core** 2.3.5 - Survey engine
- **SurveyJS Creator** 2.3.5 - Survey builder
- **SurveyJS React UI** 2.3.5 - React components
- **SurveyJS Analytics** 2.3.5 - Analytics visualization

### Backend & Data

- **Supabase JS Client** 2.57.4 - Database and auth client
- **Chart.js** 4.5.0 - Data visualization

### Development Tools

- **ESLint** 9.33.0 - Code linting
- **Vite Plugin React** 5.0.0 - React fast refresh

## Available Scripts

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Run linter
npm run lint
```

## Database Schema

### Core Tables

**surveys**

- Survey metadata and JSON definitions
- Stores SurveyJS configuration
- Includes owner and organization references

**survey_responses**

- Response tracking and metadata
- Links to survey and user (if authenticated)

**survey_answers**

- Individual question-answer pairs
- References response and question

**survey_questions**

- Denormalized question snapshots for analytics

### Enterprise Tables

**organizations**

- Organization metadata
- Plan type and limits (free, pro, enterprise)

**user_roles**

- User-organization membership
- Role assignment (owner, admin, editor, viewer, member)

**user_profiles**

- Extended user information
- Profile metadata

**organization_invitations**

- Email-based team invitations
- Invitation tokens and expiry

### Security

All tables are protected by Row Level Security (RLS) policies:

- Survey responses are publicly readable for published surveys
- Organization data is accessible only to members
- User roles determine write permissions
- Anonymous survey submissions are isolated from user context

## Development Notes

### Authentication

- Uses Supabase Auth with email/password
- AuthContext provides global auth state
- Protected routes require authentication

### Survey Response Flow

- Survey response pages (`/run/:id`) show minimal navigation
- No user context is displayed to ensure anonymous responses
- Responses are stored with optional user association

### Organization Management

- Users can create and join multiple organizations
- Each organization has a plan tier with specific limits
- Role-based permissions control feature access

## Troubleshooting

**Port already in use:**

```bash
# Kill process on port 5173 (Windows)
netstat -ano | findstr :5173
taskkill /PID <PID> /F
```

**Module not found errors:**

```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

**Supabase connection issues:**

- Verify environment variables are set correctly
- Check Supabase project is not paused
- Confirm network connectivity to Supabase

**Build errors:**

- Ensure Node.js version is compatible (v20+)
- Clear Vite cache: `rm -rf node_modules/.vite`

## Support

For setup issues or questions, contact the team lead.

## 🙏 Acknowledgments

- **SurveyJS** - Powerful survey creation library
- **Supabase** - Excellent backend-as-a-service platform
- **Chart.js** - Beautiful chart visualizations
- **Vite** - Lightning-fast build tool

---

Built with ❤️ using modern web technologies
