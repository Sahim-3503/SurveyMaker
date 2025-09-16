import React from "react";
import { Link } from "react-router-dom";
import "./App.css";
import "./Home.css";

function Home() {
  return (
    <div className="home-page">
      <section className="home-hero card">
        <h1>Design. Share. Understand.</h1>
        <p className="sub">
          Build beautiful surveys in minutes, share a simple link, and turn responses into clear insights.
        </p>
        <div className="cta-row">
          <Link to="/surveybuilder" className="btn btn-primary">Start building</Link>
          <Link to="/dashboard" className="btn btn-ghost" title="Check responses to surveys">View dashboard</Link>
        </div>
      </section>

      <section className="home-features card">
        <h2 className="section-title">Why SurveyMaker</h2>
        <div className="features-grid">
          <div className="feature-item">
            <div className="icon">🧩</div>
            <div className="title">Powerful builder</div>
            <div className="desc">Drag-and-drop questions, logic, and themes—no code needed.</div>
          </div>
          <div className="feature-item">
            <div className="icon">🔗</div>
            <div className="title">Shareable links</div>
            <div className="desc">Publish instantly and collect responses anywhere.</div>
          </div>
          <div className="feature-item">
            <div className="icon">📊</div>
            <div className="title">Visual insights</div>
            <div className="desc">See results with clean charts and simple summaries.</div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
