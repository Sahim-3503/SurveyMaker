# Development Guide

This guide covers the development workflow, architecture decisions, and coding standards for the SurveyJS + Supabase platform.

## 📋 SDLC Overview - Week Development Process

### Day 1-2: Foundation & Setup
- **Challenge**: Integrating SurveyJS with React and Supabase
- **Solution**: Created modular architecture with separate components
- **Tech Decision**: Used Vite for fast development and modern bundling
- **Work Done**: Basic project setup, component structure, Supabase integration

### Day 3-4: Core Features
- **Challenge**: Managing survey state between creation and response collection
- **Solution**: Implemented slug-based routing and JSON storage in Supabase
- **Tech Decision**: Used SurveyJS Creator for builder, separate component for responses
- **Work Done**: Survey creation, sharing mechanism, basic response collection

### Day 5-6: Analytics & Visualization
- **Challenge**: Creating meaningful charts from survey response data
- **Solution**: Custom Chart.js integration with dynamic data processing
- **Tech Decision**: Chart.js over other libraries for flexibility and performance
- **Work Done**: Dashboard with multiple chart types, color-coded visualizations

### Day 7: Polish & Deployment Prep
- **Challenge**: Styling conflicts between global CSS and SurveyJS components
- **Solution**: Targeted CSS overrides and component isolation
- **Tech Decision**: Custom CSS over CSS-in-JS for better SurveyJS integration
- **Work Done**: UI refinements, responsive design, production preparation

## 🏗 Architecture Decisions

### Frontend Stack
- **React 19**: Latest features, concurrent rendering
- **Vite 7**: Fast HMR, modern bundling, ES modules
- **React Router**: Client-side navigation, slug-based URLs
- **SurveyJS Suite**: Comprehensive survey functionality

**Why this stack?**
- Modern development experience
- Fast build times and hot reload
- Component-based architecture
- Strong TypeScript support (future enhancement)

### Backend Choice
- **Supabase**: PostgreSQL + real-time + auth ready
- **Row Level Security**: Database-level access control
- **Real-time subscriptions**: Future live analytics

**Why Supabase over alternatives?**
- Rapid development without backend code
- Built-in authentication (future feature)
- Real-time capabilities out of the box
- PostgreSQL reliability and features

### Database Design
```sql
surveys (metadata) -> survey_questions (analytics) 
                  -> survey_responses -> survey_answers
```

**Design principles:**
- Normalized for efficient queries
- Denormalized questions table for fast analytics
- JSON storage for flexible survey definitions
- Audit trails with timestamps

## 🛠 Development Workflow

### Getting Started
```bash
# Clone and setup
git clone <repo>
cd surveyTest
npm install

# Environment setup
cp .env.example .env
# Fill in Supabase credentials

# Database setup
supabase db push  # or run SQL manually

# Start development
npm run dev
```

### Code Organization
```
src/
├── App.jsx              # Main router and navigation
├── supabaseClient.js    # Database layer and helpers
├── SurveyBuilder.jsx    # Survey creation interface
├── RunSurvey.jsx        # Response collection
├── Dashboard.jsx        # Analytics and charts
├── Home.jsx            # Landing page
├── App.css             # Global styles and overrides
└── main.jsx            # React entry point
```

### Coding Standards

#### Component Structure
```jsx
/**
 * Component description and purpose
 */
import React, { useState, useEffect } from 'react';

/**
 * Component documentation
 * @param {Object} props - Component props
 * @returns {JSX.Element} Component JSX
 */
function ComponentName({ prop1, prop2 }) {
  // State declarations
  const [state, setState] = useState(null);
  
  // Effects and lifecycle
  useEffect(() => {
    // Effect logic
  }, [dependencies]);
  
  // Event handlers
  const handleEvent = () => {
    // Handler logic
  };
  
  // Render
  return (
    <div className="component-container">
      {/* JSX content */}
    </div>
  );
}

export default ComponentName;
```

#### Database Functions
```javascript
/**
 * Function description
 * @param {Object} params - Parameters object
 * @returns {Promise<Object>} Return description
 */
export async function databaseFunction({ param1, param2 }) {
  if (!supabase) throw new Error("Supabase not configured");
  
  try {
    const { data, error } = await supabase
      .from('table')
      .select('columns')
      .eq('condition', value);
      
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Function failed:', err);
    throw err;
  }
}
```

### Styling Guidelines

#### CSS Organization
```css
/* Global variables */
:root {
  --primary-color: #007bff;
  --background-color: #494b52;
}

/* Component styles */
.component-name {
  /* Layout properties */
  /* Visual properties */
  /* Typography */
  /* Interactions */
}

/* SurveyJS overrides */
.sd-root-modern {
  /* Targeted overrides */
}
```

#### Responsive Design
- Mobile-first approach
- CSS Grid for layouts
- Flexible chart containers
- Touch-friendly interactions

## 🎯 Key Technical Challenges & Solutions

### 1. SurveyJS Integration
**Challenge**: SurveyJS has its own styling system that conflicts with global styles

**Solution**: 
- Isolated SurveyJS components with targeted CSS
- Used CSS specificity to override SurveyJS defaults
- Maintained clean white backgrounds for surveys

```css
.survey-container .sd-root-modern {
  background: white !important;
}
```

### 2. Dynamic Chart Generation
**Challenge**: Converting flexible survey responses to meaningful visualizations

**Solution**:
- Created question type detection system
- Implemented multiple chart types (pie, bar, rating)
- Added color palettes for visual distinction

```javascript
// Dynamic chart type detection
const chartType = question.question_type === 'rating' ? 'bar' : 'pie';
```

### 3. Database Schema Design
**Challenge**: Balancing flexibility with query performance

**Solution**:
- Stored survey definitions as JSON
- Denormalized questions for analytics
- Used indexes for common query patterns

### 4. Real-time Considerations
**Challenge**: Preparing for real-time analytics updates

**Solution**:
- Structured data for efficient subscriptions
- Used Supabase real-time features
- Designed for eventual live dashboard updates

## 🔧 Development Tools

### Recommended VS Code Extensions
- ES7+ React/Redux/React-Native snippets
- Auto Rename Tag
- Prettier - Code formatter
- ESLint
- Thunder Client (API testing)

### Debugging Setup
```javascript
// Environment-based debugging
const DEBUG = import.meta.env.VITE_DEBUG_MODE === 'true';

if (DEBUG) {
  console.log('Debug info:', data);
}
```

### Testing Strategy (Future Enhancement)
- Component testing with React Testing Library
- Integration tests for database operations
- E2E tests with Playwright
- Performance testing for chart rendering

## 🚀 Performance Optimizations

### Implemented
- Vite code splitting and tree shaking
- Lazy loading for Chart.js
- Efficient database queries with indexes
- CSS optimization for SurveyJS override

### Future Enhancements
- React.memo for expensive components
- Virtual scrolling for large datasets
- Service worker for offline capabilities
- CDN for static assets

## 🛡 Security Considerations

### Current Implementation
- Row Level Security (RLS) in Supabase
- Environment variable protection
- Client-side input validation
- Safe slug generation

### Future Security Features
- User authentication and authorization
- Rate limiting for API calls
- Input sanitization and validation
- Audit logging for sensitive operations

## 🔍 Debugging Common Issues

### Survey Not Loading
1. Check Supabase connection in browser dev tools
2. Verify RLS policies allow public access
3. Inspect network tab for failed requests
4. Check environment variables

### Charts Not Rendering
1. Ensure Chart.js is loaded properly
2. Check data format matches chart expectations
3. Verify container has proper dimensions
4. Look for JavaScript errors in console

### Styling Conflicts
1. Use browser inspector to check CSS specificity
2. Verify SurveyJS classes are being overridden
3. Check for conflicting global styles
4. Test responsive behavior on different screens

## 📊 Performance Monitoring

### Metrics to Track
- Page load times
- Chart render performance
- Database query response times
- User interaction latency

### Tools and Setup
```javascript
// Performance monitoring example
const startTime = performance.now();
// Operation
const endTime = performance.now();
console.log(`Operation took ${endTime - startTime} milliseconds`);
```

## 🎨 Design System

### Color Palette
```css
:root {
  --primary-blue: #007bff;
  --background-gray: #494b52;
  --card-white: #ffffff;
  --text-dark: #333333;
  --border-light: #e0e0e0;
}
```

### Chart Colors
- Pie charts: Vibrant rainbow palette
- Bar charts: Blue gradient series
- Rating scales: Green to red progression

### Typography
- Primary: System font stack
- Headings: Bold weights
- Body: Regular weights with good line height

## 📈 Future Roadmap

### Short Term (Next Sprint)
- User authentication integration
- Survey templates library
- Advanced question types
- Export functionality (CSV/PDF)

### Medium Term (Next Month)
- Multi-language support
- Advanced analytics (filtering, date ranges)
- Survey collaboration features
- Mobile app development

### Long Term (Next Quarter)
- White-label solutions
- Advanced reporting dashboard
- Integration marketplace
- Enterprise features

---

This development guide should help new contributors understand the codebase and continue development effectively. For questions or clarifications, please create an issue in the repository.
