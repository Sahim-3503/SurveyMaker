# Deployment Guide

This guide covers deploying the SurveyJS + Supabase platform to various hosting providers.

## Prerequisites

- Node.js 16+ installed
- Supabase project with database schema applied
- Environment variables configured
- Git repository (for automatic deployments)

## Frontend Deployment Options

### Option 1: Vercel (Recommended)

1. **Connect Repository**
   ```bash
   # Push your code to GitHub/GitLab/Bitbucket
   git add .
   git commit -m "Production ready"
   git push origin main
   ```

2. **Deploy to Vercel**
   - Visit [vercel.com](https://vercel.com) and sign up
   - Import your repository
   - Configure environment variables in Vercel dashboard:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
   - Deploy automatically

3. **Custom Domain** (Optional)
   - Add your domain in Vercel project settings
   - Update DNS records as instructed

### Option 2: Netlify

1. **Build Setup**
   ```bash
   npm run build
   ```

2. **Manual Deploy**
   - Visit [netlify.com](https://netlify.com)
   - Drag and drop the `dist` folder
   - Configure environment variables in site settings

3. **Git Integration**
   - Connect your repository
   - Set build command: `npm run build`
   - Set publish directory: `dist`

### Option 3: GitHub Pages

1. **Install gh-pages**
   ```bash
   npm install --save-dev gh-pages
   ```

2. **Update package.json**
   ```json
   {
     "homepage": "https://yourusername.github.io/surveyTest",
     "scripts": {
       "predeploy": "npm run build",
       "deploy": "gh-pages -d dist"
     }
   }
   ```

3. **Deploy**
   ```bash
   npm run deploy
   ```

### Option 4: AWS S3 + CloudFront

1. **Build for Production**
   ```bash
   npm run build
   ```

2. **Create S3 Bucket**
   - Enable static website hosting
   - Upload `dist` folder contents

3. **Configure CloudFront**
   - Create distribution pointing to S3 bucket
   - Set up custom domain and SSL certificate

## Database Deployment (Supabase)

### Supabase Hosting (Recommended)

Your database is automatically hosted by Supabase. Ensure:

1. **Production Environment Variables**
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-production-anon-key
   ```

2. **Database Migrations Applied**
   ```bash
   # Using Supabase CLI
   supabase db push
   
   # Or manually run SQL in Supabase dashboard
   ```

3. **Row Level Security Enabled**
   - Verify RLS policies are active
   - Test public survey access

### Self-Hosted PostgreSQL (Advanced)

If you prefer self-hosting:

1. **PostgreSQL Setup**
   ```bash
   # Install PostgreSQL
   sudo apt update
   sudo apt install postgresql postgresql-contrib
   
   # Create database
   sudo -u postgres createdb survey_platform
   ```

2. **Run Schema**
   ```bash
   psql -U postgres -d survey_platform -f supabase-schema.sql
   ```

3. **Update Environment**
   ```env
   VITE_SUPABASE_URL=http://your-server:8000
   VITE_SUPABASE_ANON_KEY=your-self-hosted-key
   ```

## Production Checklist

### Security
- [ ] Environment variables secured (not in version control)
- [ ] Supabase RLS policies reviewed and tested
- [ ] HTTPS enabled (automatic with most platforms)
- [ ] API keys rotated for production

### Performance
- [ ] Build optimized (`npm run build`)
- [ ] Static assets served from CDN
- [ ] Database indexes in place
- [ ] Supabase connection pooling configured

### Monitoring
- [ ] Error tracking configured (Sentry, LogRocket)
- [ ] Performance monitoring enabled
- [ ] Database query performance reviewed
- [ ] Backup strategy in place

### Testing
- [ ] All features tested in production environment
- [ ] Survey creation and sharing working
- [ ] Response collection functional
- [ ] Analytics dashboard rendering correctly
- [ ] Mobile responsiveness verified

## Environment-Specific Configuration

### Development
```env
VITE_SUPABASE_URL=https://your-dev-project.supabase.co
VITE_SUPABASE_ANON_KEY=dev-anon-key
VITE_DEBUG_MODE=true
```

### Staging
```env
VITE_SUPABASE_URL=https://your-staging-project.supabase.co
VITE_SUPABASE_ANON_KEY=staging-anon-key
VITE_DEBUG_MODE=false
```

### Production
```env
VITE_SUPABASE_URL=https://your-prod-project.supabase.co
VITE_SUPABASE_ANON_KEY=prod-anon-key
```

## Troubleshooting

### Common Issues

1. **Blank Page After Deploy**
   - Check browser console for errors
   - Verify environment variables are set
   - Ensure Supabase URL is accessible

2. **Survey Not Loading**
   - Check Supabase dashboard for database connection
   - Verify RLS policies allow public access
   - Test API endpoints directly

3. **Charts Not Rendering**
   - Ensure Chart.js is properly bundled
   - Check for JavaScript errors in console
   - Verify response data is correctly formatted

4. **CORS Errors**
   - Configure Supabase allowed origins
   - Check API URL format
   - Verify authentication settings

### Performance Issues

1. **Slow Loading**
   - Enable gzip compression
   - Optimize bundle size with tree shaking
   - Use lazy loading for routes
   - Implement caching headers

2. **Database Queries**
   - Add indexes for frequently queried columns
   - Optimize complex joins
   - Use Supabase query optimization features

## Scaling Considerations

### Traffic Growth
- Monitor Supabase usage limits
- Consider connection pooling
- Implement caching strategies
- Use CDN for static assets

### Feature Expansion
- Implement user authentication
- Add survey collaboration features
- Create advanced analytics
- Build mobile applications

### Cost Optimization
- Monitor Supabase billing
- Optimize database queries
- Use efficient hosting solutions
- Implement usage analytics

---

For more specific deployment questions, check the documentation of your chosen hosting platform or contact their support teams.
