import React, {useEffect} from "react"
import {Link, useNavigate} from "react-router-dom"
import {useAuth} from "./AuthContext"
import "./Home.css"

function Home() {
  const {user} = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (user) {
      navigate("/dashboard", {replace: true})
    }
  }, [user, navigate])

  if (user) return null

  return (
    <div className="home-page-wrapper">
      <section className="hero-section">
        <div className="hero-content">
          <h1 className="hero-title">
            Surveys that turn
            <br />
            responses into decisions.
          </h1>

          <p className="hero-subtitle">
            SurveyTip helps teams create surveys, deploy them across SMS, email, WhatsApp, and social
            platforms, and understand results through clear analytics and AI-generated insights.
          </p>

          <div className="hero-actions">
            <Link to="/login" className="btn btn-primary">
              Get Started
            </Link>
            <Link to="/pricing" className="btn btn-ghost">
              View Pricing
            </Link>
          </div>

          <p className="hero-footnote">AI-powered insights • Multi-channel deployment • Built for teams</p>
        </div>
      </section>
    </div>
  )
}

export default Home
