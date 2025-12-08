import React, {useState} from "react"
import {Link, useNavigate, useSearchParams} from "react-router-dom"
import {useAuth} from "./AuthContext"
import {createOrganization} from "./supabaseClient"
import "./App.css"
import "./Pricing.css"

function Pricing() {
  const {user, profile, loading, currentOrg, organizations, refreshOrganizations} = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isWelcome = searchParams.get("welcome") === "true"
  const [creatingOrg, setCreatingOrg] = useState(null)
  const [error, setError] = useState("")

  // Don't redirect logged in users - let them choose plans freely
  // Only redirect if they specifically came from a welcome flow and already have orgs
  React.useEffect(() => {
    if (!loading && user && isWelcome && organizations && organizations.length > 0) {
      navigate("/dashboard")
    }
  }, [user, loading, isWelcome, organizations, navigate])

  // Current plan - check from organization or default to 'free'
  const currentPlan = currentOrg?.plan_type || profile?.subscription_tier || "free"

  // Handle plan selection and organization creation
  const handlePlanSelection = async (planType) => {
    if (!user) {
      navigate("/login")
      return
    }

    if (planType === "free") {
      navigate("/dashboard")
      return
    }

    try {
      setCreatingOrg(planType)
      setError("")

      // Create organization with selected plan
      const orgName = `${profile?.username || user.email?.split("@")[0] || "User"}'s Organization`
      const orgSlug = `${(
        profile?.username ||
        user.email?.split("@")[0] ||
        "user"
      ).toLowerCase()}-org-${Date.now()}`

      await createOrganization({
        name: orgName,
        slug: orgSlug,
        planType: planType,
        description: `${planType.charAt(0).toUpperCase() + planType.slice(1)} organization for ${user.email}`,
      })

      // Refresh organizations and navigate to dashboard
      await refreshOrganizations()
      navigate("/dashboard?welcome=true")
    } catch (err) {
      console.error("[Pricing] Failed to create organization:", err)
      setError(err.message || `Failed to create ${planType} organization. Please try again.`)
    } finally {
      setCreatingOrg(null)
    }
  }

  const pricingTiers = [
    {
      id: "free",
      name: "Free",
      description: "Perfect for getting started",
      price: 0,
      period: "forever",
      features: [
        "Up to 3 surveys",
        "Up to 50 responses per survey",
        "Basic question types",
        "Email support",
        "Basic analytics",
      ],
      disabled: ["Advanced question types", "Custom branding", "Priority support", "Advanced analytics"],
      cta: "Get Started",
      onClick: () => handlePlanSelection("free"),
      popular: false,
    },
    {
      id: "pro",
      name: "Pro",
      description: "For growing teams",
      price: 29,
      period: "month",
      features: [
        "Up to 25 team members",
        "100 surveys",
        "1,000 responses per survey",
        "Advanced analytics",
        "CSV export",
        "Custom branding",
        "Priority email support",
        "Team collaboration",
      ],
      disabled: [],
      cta: "Start Pro Plan",
      onClick: () => handlePlanSelection("pro"),
      popular: true,
    },
    {
      id: "enterprise",
      name: "Enterprise",
      description: "For organizations at scale",
      price: null,
      period: "custom",
      features: [
        "Unlimited team members",
        "Unlimited surveys",
        "Unlimited responses",
        "Everything in Pro",
        "SSO & advanced security",
        "API access",
        "Audit logs",
        "Dedicated account manager",
        "24/7 priority support",
      ],
      disabled: [],
      cta: "Start Enterprise",
      onClick: () => handlePlanSelection("enterprise"),
      popular: false,
      enterprise: true,
    },
  ]

  return (
    <div className="pricing-page">
      <header className="pricing-header">
        {isWelcome && (
          <div
            style={{
              background: "rgba(99, 102, 241, 0.1)",
              border: "1px solid rgba(99, 102, 241, 0.3)",
              padding: "1rem 2rem",
              borderRadius: "12px",
              marginBottom: "2rem",
              color: "rgba(45, 55, 72, 100)",
            }}>
            <strong>🎉 welcome onboard!</strong> Choose the plan that's right for you.
          </div>
        )}
        <h1>Choose Your Plan</h1>
        <p>Scale your surveys with flexible pricing that grows with your needs</p>
      </header>

      {error && (
        <div
          style={{
            background: "rgba(239, 68, 68, 0.1)",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            padding: "1rem 2rem",
            borderRadius: "12px",
            marginBottom: "2rem",
            color: "rgb(239, 68, 68)",
          }}>
          {error}
        </div>
      )}

      <div className="pricing-grid">
        {pricingTiers.map((tier) => (
          <div
            key={tier.id}
            className={`pricing-card ${tier.popular ? "popular" : ""} ${
              tier.enterprise ? "enterprise" : ""
            }`}>
            {tier.popular && <div className="popular-badge">Most Popular</div>}

            <div className="pricing-card-header">
              <h2 className="pricing-tier">{tier.name}</h2>
              <p className="pricing-description">{tier.description}</p>
            </div>

            <div className="pricing-price">
              {tier.price !== null ? (
                <>
                  <div className="price-amount">
                    <span className="currency">$</span>
                    <span className="amount">{tier.price}</span>
                    <span className="period">/{tier.period}</span>
                  </div>
                  {tier.id === "free" && <p className="price-subtitle">No credit card required</p>}
                </>
              ) : (
                <>
                  <div className="price-amount">
                    <span className="amount" style={{fontSize: "2.5rem"}}>
                      Custom
                    </span>
                  </div>
                  <p className="price-subtitle">Tailored to your needs</p>
                </>
              )}
            </div>

            <ul className="pricing-features">
              {tier.features.map((feature, index) => (
                <li key={index}>{feature}</li>
              ))}
              {tier.disabled.map((feature, index) => (
                <li key={`disabled-${index}`} className="disabled">
                  {feature}
                </li>
              ))}
            </ul>

            {currentPlan === tier.id ? (
              <button className="pricing-cta current" onClick={() => navigate("/dashboard")}>
                ✓ Go to Dashboard
              </button>
            ) : (
              <button
                className={`pricing-cta ${tier.popular ? "primary" : "secondary"}`}
                onClick={tier.onClick}
                disabled={creatingOrg === tier.id}>
                {creatingOrg === tier.id ? "Creating..." : tier.cta}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default Pricing

