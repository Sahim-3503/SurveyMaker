
/**
 * Main Application Component
 * 
 * Handles routing and navigation for the survey platform.
 * Provides routes for survey creation, response collection, and analytics.
 */

import React from "react";
import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import Home from "./Home.jsx";
import SurveyBuilder from "./SurveyBuilder.jsx";
import Dashboard from "./Dashboard.jsx";
import RunSurvey from "./RunSurvey.jsx";
import "./App.css";

/**
 * Main App component with routing and navigation
 * @returns {JSX.Element} Application with router and navigation
 */
function App() {
  return (
    <Router>
      <div className="app-bg">
        <header className="app-header">
          <nav className="navbar">
            <Link to="/" className="logo">SurveyMaker</Link>
            <div className="nav-links">
              <Link to="/">Home</Link>
              <Link to="/surveybuilder">SurveyBuilder</Link>
              <span className="dashboard-link-wrapper">
                <Link to="/dashboard" className="dashboard-link">Dashboard</Link>
                <span className="dashboard-tooltip">Check responses to surveys</span>
              </span>
            </div>
          </nav>
        </header>
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/surveybuilder" element={<SurveyBuilder />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/run/:id" element={<RunSurvey />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
