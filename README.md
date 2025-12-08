# SurveyMaker - Enterprise Survey Platform

A full-stack enterprise survey creation, distribution, and analytics platform built with React, SurveyJS, and Supabase.

## 🚀 Features

### Core Features

- **Survey Builder**: Intuitive drag-and-drop survey creation using SurveyJS Creator
- **Survey Distribution**: Generate shareable links for anonymous survey responses
- **Real-time Analytics**: Interactive charts and visualizations of survey responses
- **Data Management**: Secure response storage with Supabase backend
- **Responsive Design**: Mobile-friendly interface with modern UI/UX

### Enterprise Features (Implemented)

- **Authentication**: Email/password authentication with Supabase Auth
- **Organizations**: Create organizations with Free, Pro, and Enterprise plans
- **Plan Tiers**: Different feature limits based on plan selection
- **Isolated Survey Responses**: Anonymous response collection without user context
- **Protected Routes**: Role-based route access control

### Enterprise Features (Work in Progress)

- **Team Invitations**: Invite team members by email (UI ready, functionality pending)
- **Member Management**: Manage organization members and permissions (in development)
- **Role-Based Access Control**: Full RBAC for Owner, Admin, Editor, Viewer roles (backend ready, UI integration pending)
- **Organization Settings**: Complete organization management interface (partial implementation)

## 🛠 Tech Stack

### Frontend

- **React 19** - Modern UI library
- **Vite 7** - Fast build tool and dev server
- **React Router** - Client-side routing
- **SurveyJS** - Survey creation and rendering
  - survey-core 2.3.5
  - survey-creator-react 2.3.5
  - survey-react-ui 2.3.5
- **Chart.js** - Interactive data visualization

### Backend

- **Supabase** - Backend-as-a-Service
  - PostgreSQL database
  - Row Level Security (RLS)
  - Real-time subscriptions
  - Authentication ready

### Deployment

- **Vite** - Production build
- **Supabase CLI** - Database migrations

## � For Employers & Code Reviewers

### 🎥 **Live Demo**

- **Live Platform**: [Coming Soon - Deployment Link]
- **Demo Features**: Create surveys, collect responses, view analytics
- **Test Data**: Platform includes sample surveys and responses

### 🔍 **Database Architecture Review**

- **Schema**: Complete SQL schema in `supabase-schema.sql`
- **Migrations**: All database changes tracked in `supabase/migrations/`
- **RLS Policies**: Row Level Security implementation documented
- **Query Examples**: See `src/supabaseClient.js` for all database interactions.

### 📊 **Technical Highlights**

- **Scalable Architecture**: Supabase backend handles thousands of responses
- **Real-time Capabilities**: Built-in WebSocket support for live analytics
- **Security First**: RLS policies ensure data isolation
- **Production Ready**: Complete error handling and validation

### 🧪 **Quick Local Setup for Review**

```bash
# 1. Clone and install
git clone https://github.com/Sahim-3503/SurveyMaker.git
cd SurveyMaker && npm install

# 2. Set up environment (contact for demo credentials)
cp .env.example .env
# Add Supabase URL and key

# 3. Run locally
npm run dev
# Visit http://localhost:5173
```

## �📋 Prerequisites

- Node.js 16+ and npm
- Supabase account
- Git

## 🔧 Installation & Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd surveyTest
npm install
```

### 2. Environment Configuration

Create a `.env` file in the root directory:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 3. Database Setup

#### Option A: Using Supabase CLI (Recommended)

```bash
# Install Supabase CLI
npm install -g @supabase/cli

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref your-project-ref

# Run migrations
supabase db push
```

#### Option B: Manual Setup

Run the SQL schema found in `supabase-schema.sql` in your Supabase SQL editor.

### 4. Start Development Server

```bash
npm run dev
```

Visit `http://localhost:5173` to see the application.

## 📊 Database Schema

### Tables

- **surveys** - Survey metadata and JSON definitions
- **survey_questions** - Question snapshots for analytics
- **survey_responses** - Response tracking and metadata
- **survey_answers** - Individual question answers

### Key Features

- **Row Level Security** - Public read access for published surveys
- **JSON Storage** - Flexible survey definition storage
- **Audit Trail** - Created/updated timestamps
- **Response Analytics** - Efficient querying for charts

## 🎯 Usage

### Creating a Survey

1. Navigate to the Survey Builder
2. Use the drag-and-drop interface to add questions
3. Configure question types (text, radio, checkbox, rating, etc.)
4. Preview your survey
5. Save and get a shareable link

### Collecting Responses

1. Share the generated survey link
2. Respondents fill out the survey
3. Responses are automatically saved to Supabase

### Viewing Analytics

1. Go to the Dashboard
2. Select your survey
3. View response counts and interactive charts
4. Analyze data with various chart types (pie, bar, rating scales)

## 🏗 Project Structure

```
src/
├── App.jsx              # Main app component with routing
├── App.css              # Global styles and SurveyJS overrides
├── main.jsx            # React app entry point
├── SurveyBuilder.jsx   # Survey creation interface
├── RunSurvey.jsx       # Survey response collection
├── Dashboard.jsx       # Analytics and visualization
└── supabaseClient.js   # Database client and helpers

supabase/
└── migrations/         # Database schema migrations

public/
└── vite.svg           # Vite logo
```

## 🎨 Styling & UI

- **Custom CSS Variables** - Consistent theming
- **SurveyJS Theme Override** - Clean white backgrounds
- **Responsive Grid** - Charts adapt to screen size
- **Modern UI** - Clean, professional interface
- **Color Palettes** - Distinct colors for different chart types

## 🔒 Security Features

- **Row Level Security** - Database-level access control
- **Environment Variables** - Secure API key management
- **Public Survey Access** - Safe anonymous response collection
- **Input Validation** - Client and server-side validation

## 🚢 Deployment

### Frontend Deployment

```bash
npm run build
# Deploy the 'dist' folder to your hosting platform
```

### Database Deployment

Supabase handles database hosting. Ensure your environment variables are configured in your deployment platform.

## 📈 Development Roadmap

### Completed Features ✅

- Survey creation and editing
- Response collection and storage
- Interactive analytics dashboard
- Shareable survey links
- Mobile responsive design
- Database schema with RLS
- Chart visualizations
- User authentication (email/password)
- Organization creation with plan tiers
- Protected routes and auth context
- Anonymous survey response pages

### In Progress 🚧

- Team member invitations and management
- Full role-based access control integration
- Organization settings and member management
- Survey ownership and organization association
- Plan limit enforcement

### Future Enhancements 🔮

- Advanced question types
- Export functionality (CSV/PDF)
- Email notifications
- Survey templates
- Advanced analytics (filtering, date ranges)
- Survey collaboration features

## 🐛 Troubleshooting

### Common Issues

1. **Blank surveys** - Check environment variables are set correctly
2. **Database errors** - Ensure Supabase migrations are applied
3. **Charts not loading** - Verify response data exists
4. **Styling issues** - Check for SurveyJS CSS conflicts

### Development Tips

- Use browser dev tools to inspect SurveyJS element structure
- Check Supabase dashboard for database queries
- Monitor network tab for API call issues

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is open source and available under the MIT License.

## 🙏 Acknowledgments

- **SurveyJS** - Powerful survey creation library
- **Supabase** - Excellent backend-as-a-service platform
- **Chart.js** - Beautiful chart visualizations
- **Vite** - Lightning-fast build tool

---

Built with ❤️ using modern web technologies
