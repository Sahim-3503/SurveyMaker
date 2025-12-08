/**
 * Main Application Component
 *
 * Handles routing and navigation for the survey platform.
 * Provides routes for survey creation, response collection, and analytics.
 */

import React, {useState, useEffect} from "react"
import {BrowserRouter as Router, Routes, Route, Link, Navigate, useLocation} from "react-router-dom"
import Home from "./Home.jsx"
import Login from "./Login.jsx"
import SurveyBuilder from "./SurveyBuilder.jsx"
import Dashboard from "./Dashboard.jsx"
import RunSurvey from "./RunSurvey.jsx"
import OrganizationSettings from "./OrganizationSettings.jsx"

import Pricing from "./Pricing.jsx"
import {AuthProvider, useAuth} from "./AuthContext.jsx"
import "./App.css"

/**
 * Protected route wrapper for authenticated users only
 */
function ProtectedRoute({children}) {
  const {user, loading} = useAuth()

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner">
          <div className="spinner-ring"></div>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/" replace />
  }

  return children
}

/**
 * Organization selector dropdown
 */
function OrganizationSelector() {
  const {organizations, currentOrg, setCurrentOrg} = useAuth()
  const [isOpen, setIsOpen] = useState(false)

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return

    const handleClickOutside = (event) => {
      const selector = event.target.closest(".org-selector")
      if (!selector) {
        setIsOpen(false)
      }
    }

    document.addEventListener("click", handleClickOutside)
    return () => document.removeEventListener("click", handleClickOutside)
  }, [isOpen])

  if (organizations.length === 0) return null

  return (
    <div className="org-selector">
      <button className="org-selector-btn" onClick={() => setIsOpen(!isOpen)}>
        <span className="org-icon">🏢</span>
        <span className="org-name">
          {currentOrg
            ? `${currentOrg.organization_name || currentOrg.name} (${currentOrg.role})`
            : "Select Organization"}
        </span>
        <span className={`org-arrow ${isOpen ? "open" : ""}`}>▼</span>
      </button>

      {isOpen && (
        <div className="org-dropdown">
          {organizations.map((org) => (
            <button
              key={org.organization_id}
              className={`org-option ${currentOrg?.organization_id === org.organization_id ? "active" : ""}`}
              onClick={() => {
                setCurrentOrg(org)
                setIsOpen(false)
              }}>
              <div className="org-option-name">{org.organization_name}</div>
              <div className="org-option-role">{org.role}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Navigation bar with user status and organization selector
 */
function Navigation() {
  const {user, profile, currentOrg, hasPermission, signOut} = useAuth()
  const location = useLocation()
  
  // Minimal navigation for survey response pages
  if (location.pathname.startsWith('/run/')) {
    return (
      <nav className="navbar">
        <span className="logo">SurveyMaker</span>
        <div className="nav-links">
          {/* Minimal navigation - no user info shown */}
        </div>
      </nav>
    )
  }

  return (
    <nav className="navbar">
      <span className="logo">SurveyMaker</span>
      <div className="nav-links">
        {user ? (
          // Logged in users - professional B2B navigation
          <>
            <OrganizationSelector />
            {hasPermission("survey_create") && <Link to="/surveybuilder">Create</Link>}
            <Link to="/dashboard">Dashboard</Link>
            {(hasPermission("org_manage_members") || hasPermission("org_manage_settings")) && (
              <Link to="/organization">Organization</Link>
            )}
            <span className="user-badge">
              {profile?.username || profile?.first_name || user.email?.split("@")[0] || "User"}
              {currentOrg && <span className="user-role">({currentOrg.role})</span>}
            </span>
            <button onClick={signOut} className="logout-btn">
              Logout
            </button>
          </>
        ) : (
          // Public users - show pricing and login
          <>
            <Link to="/pricing">Pricing</Link>
            <Link to="/login" className="login-link">
              Login
            </Link>
          </>
        )}
      </div>
    </nav>
  )
}

/**
 * Main App component with routing and navigation
 * @returns {JSX.Element} Application with router and navigation
 */
function App() {
  return (
    <Router>
      <AuthProvider>
        <div className="app-bg">
          <header className="app-header">
            <Navigation />
          </header>
          <main>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route
                path="/surveybuilder"
                element={
                  <ProtectedRoute>
                    <SurveyBuilder />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/organization"
                element={
                  <ProtectedRoute>
                    <OrganizationSettings />
                  </ProtectedRoute>
                }
              />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/run/:id" element={<RunSurvey />} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </Router>
  )
}

export default App
